use std::sync::Arc;

use axum::{body::Bytes, extract::State, http::HeaderMap, response::{IntoResponse, Response}};
use serde_json::{json, Value};

use crate::server::{
    config,
    core::upstream::{usage::RequestTelemetry, ForwardOutcome, ForwardRequest},
    errors,
    http::{ok_json, parse_body},
    ServerState,
};

const MAX_EXCERPT_CHARS: usize = 12_000;
const HEAD_EXCERPT_CHARS: usize = 8_000;
const TAIL_EXCERPT_CHARS: usize = 4_000;
const MAX_TURN_CHARS: usize = 3_000;
const MAX_TOOL_CHARS: usize = 300;

const SUMMARIZE_PROMPT_ALL: &str = "\
请用简洁、客观的中文总结以下 API 请求中的对话内容。\
输出要求：\
1) 第一行用一句话概括本次对话的核心目的；\
2) 随后以 2~5 条短点列出用户核心诉求、助手关键结论或主要工具调用；\
3) 若出现异常、报错或中断，请明确指出。\
不要编造未出现的信息，总字数控制在 250 字以内。";

const SUMMARIZE_PROMPT_USER: &str = "\
请用简洁、客观的中文总结以下对话中「用户」提出的需求、问题与指令要点。\
输出 1 句核心概述 + 2~4 条要点，不要编造未出现的信息，总字数控制在 200 字以内。";

const SUMMARIZE_PROMPT_ASSISTANT: &str = "\
请用简洁、客观的中文总结以下对话中「助手」给出的结论、核心方案与执行结果。\
输出 1 句核心概述 + 2~4 条要点，若包含报错请明确指出，不要编造未出现的信息，总字数控制在 200 字以内。";

/// POST /api/stats/requests/summarize —— 按需对单条请求日志的对话报文进行 AI 总结。
///
/// 不落库、不写 `request_stats`（避免在请求日志列表产生"套娃"记录）。
pub async fn stats_request_summarize(
    State(state): State<ServerState>,
    body: Bytes,
) -> Response {
    let payload = match parse_body(&body) {
        Ok(value) => value,
        Err(error) => return errors::management_error(400, error.message),
    };
    let id = payload
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();
    if id.is_empty() {
        return errors::management_error(400, "缺少 id 参数");
    }
    let row_id = payload.get("rowId").and_then(Value::as_i64).filter(|v| *v > 0);
    let requested_model = payload
        .get("model")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();
    let focus = payload
        .get("focus")
        .and_then(Value::as_str)
        .unwrap_or("all")
        .trim()
        .to_string();

    match summarize_impl(&state, &id, row_id, &requested_model, &focus).await {
        Ok(value) => ok_json(value),
        Err(error) => error.into_response(),
    }
}

async fn summarize_impl(
    state: &ServerState,
    id: &str,
    row_id: Option<i64>,
    requested_model: &str,
    focus: &str,
) -> Result<Value, errors::GatewayError> {
    let stats = state.request_stats();

    // 1. 读取原始请求/响应报文（优先 raw_body，兜底本机直连对话文件）
    let raw_value = if let Some(val) = stats.raw_body(id) {
        val
    } else if let Some(reference) = stats.local_direct_ref_by_request(row_id, Some(id)) {
        let preview = tokio::task::spawn_blocking(move || {
            crate::server::core::local_direct::preview::build_live_preview(&reference)
        })
        .await
        .map_err(|err| errors::GatewayError::new(format!("读取本机对话原文失败: {err}")))?
        .map_err(|err| errors::GatewayError::with_status(i32::from(err.status), err.message))?;
        preview
    } else {
        return Err(errors::GatewayError::with_status(
            404,
            "未找到该请求的原始报文（未开启调试模式或已被清理），无法总结",
        ));
    };

    let req_raw = raw_value.get("requestBody").and_then(Value::as_str).unwrap_or("");
    let res_raw = raw_value.get("responseBody").and_then(Value::as_str).unwrap_or("");

    let transcript = build_transcript(req_raw, res_raw, focus);
    if transcript.trim().is_empty() {
        return Err(errors::GatewayError::bad_request(
            "当前筛选视角下没有可总结的对话文本",
        ));
    }

    // 2. 解析总结模型：显式指定 > AI助手标题模型 > AI助手默认模型 > 原请求模型
    let assistant_cfg = config::assistant_config();
    let fallback_req_model = if requested_model.is_empty()
        && assistant_cfg.title_model.as_deref().unwrap_or("").trim().is_empty()
        && assistant_cfg.model.as_deref().unwrap_or("").trim().is_empty()
    {
        let stats_clone = stats.clone();
        let id_owned = id.to_string();
        tokio::task::spawn_blocking(move || stats_clone.request_detail(row_id, Some(&id_owned), None))
            .await
            .ok()
            .flatten()
            .and_then(|detail| {
                detail
                    .get("clientModel")
                    .or_else(|| detail.get("model"))
                    .or_else(|| detail.get("upstreamModel"))
                    .and_then(Value::as_str)
                    .map(|s| s.trim().to_string())
            })
            .unwrap_or_default()
    } else {
        String::new()
    };

    let model = [
        requested_model,
        assistant_cfg.title_model.as_deref().unwrap_or("").trim(),
        assistant_cfg.model.as_deref().unwrap_or("").trim(),
        fallback_req_model.as_str(),
    ]
    .into_iter()
    .find(|s| !s.is_empty())
    .ok_or_else(|| {
        errors::GatewayError::bad_request(
            "还没有可用的总结模型，请先在「AI 助手」设置默认模型或标题总结模型",
        )
    })?
    .to_string();

    let system_prompt = match focus {
        "user" => SUMMARIZE_PROMPT_USER,
        "assistant" => SUMMARIZE_PROMPT_ASSISTANT,
        _ => SUMMARIZE_PROMPT_ALL,
    };

    let mut body = json!({
        "model": model,
        "stream": false,
        "max_tokens": 600,
        "messages": [
            { "role": "system", "content": system_prompt },
            { "role": "user", "content": transcript }
        ]
    });

    let resolved_model = super::request_prepare::resolve_model(state, &mut body, None).await?;
    // 使用空 id 的 RequestTelemetry：不落库 / 不写请求日志 / 不触发调试抓包，彻底避免套娃。
    let telemetry = Arc::new(RequestTelemetry::new());

    let outcome = state
        .upstream()
        .forward_assistant(ForwardRequest {
            body,
            stream: false,
            dedupe_key: String::new(),
            client_headers: HeaderMap::new(),
            telemetry,
            allowed_providers: None,
            pinned_account: None,
            ignore_model_gate: false,
            proxy_override: None,
        })
        .await?;

    let response_json = match outcome {
        ForwardOutcome::Completion { body } => body,
        ForwardOutcome::Stream { .. } | ForwardOutcome::Native(_) => {
            return Err(errors::GatewayError::with_status(502, "AI 总结返回了意外的流式响应"));
        }
    };

    let summary = extract_completion_text(&response_json);
    if summary.is_empty() {
        return Err(errors::GatewayError::with_status(502, "模型没有返回有效的总结内容"));
    }

    Ok(json!({
        "success": true,
        "summary": summary,
        "model": model,
        "resolvedModel": resolved_model,
        "focus": focus,
    }))
}

fn extract_completion_text(body: &Value) -> String {
    if let Some(text) = body
        .pointer("/choices/0/message/content")
        .and_then(Value::as_str)
    {
        return text.trim().to_string();
    }
    if let Some(arr) = body
        .pointer("/choices/0/message/content")
        .and_then(Value::as_array)
    {
        let joined: Vec<&str> = arr
            .iter()
            .filter_map(|p| p.get("text").and_then(Value::as_str))
            .collect();
        if !joined.is_empty() {
            return joined.join("\n").trim().to_string();
        }
    }
    if let Some(arr) = body.get("content").and_then(Value::as_array) {
        let joined: Vec<&str> = arr
            .iter()
            .filter_map(|p| p.get("text").and_then(Value::as_str))
            .collect();
        if !joined.is_empty() {
            return joined.join("\n").trim().to_string();
        }
    }
    if let Some(text) = body.get("output_text").and_then(Value::as_str) {
        return text.trim().to_string();
    }
    String::new()
}

fn build_transcript(req_raw: &str, res_raw: &str, focus: &str) -> String {
    let mut turns: Vec<(String, String)> = Vec::new();

    if let Ok(req_json) = serde_json::from_str::<Value>(req_raw) {
        if let Some(messages) = req_json.get("messages").and_then(Value::as_array) {
            for msg in messages {
                let role = msg.get("role").and_then(Value::as_str).unwrap_or("user");
                if !should_include_role(role, focus) {
                    continue;
                }
                let text = extract_content_text(msg.get("content"));
                let tool_calls = extract_tool_calls(msg.get("tool_calls"));
                let combined = join_non_empty(&[text, tool_calls]);
                if !combined.is_empty() {
                    turns.push((role_label(role).to_string(), clip_chars(&combined, MAX_TURN_CHARS)));
                }
            }
        } else if let Some(input) = req_json.get("input") {
            if let Some(s) = input.as_str() {
                if should_include_role("user", focus) && !s.trim().is_empty() {
                    turns.push(("用户".to_string(), clip_chars(s.trim(), MAX_TURN_CHARS)));
                }
            } else if let Some(arr) = input.as_array() {
                for item in arr {
                    let item_type = item.get("type").and_then(Value::as_str).unwrap_or("");
                    let role = item.get("role").and_then(Value::as_str).unwrap_or(
                        if item_type == "function_call_output" { "tool" } else { "user" },
                    );
                    if !should_include_role(role, focus) {
                        continue;
                    }
                    let text = if item_type == "function_call_output" {
                        clip_chars(
                            item.get("output").and_then(Value::as_str).unwrap_or(""),
                            MAX_TOOL_CHARS,
                        )
                    } else {
                        extract_content_text(item.get("content").or_else(|| item.get("text")))
                    };
                    if !text.is_empty() {
                        turns.push((role_label(role).to_string(), clip_chars(&text, MAX_TURN_CHARS)));
                    }
                }
            }
        } else if let Some(contents) = req_json.get("contents").and_then(Value::as_array) {
            for item in contents {
                let role_raw = item.get("role").and_then(Value::as_str).unwrap_or("user");
                let role = if role_raw == "model" { "assistant" } else { role_raw };
                if !should_include_role(role, focus) {
                    continue;
                }
                let text = extract_gemini_parts(item.get("parts"));
                if !text.is_empty() {
                    turns.push((role_label(role).to_string(), clip_chars(&text, MAX_TURN_CHARS)));
                }
            }
        }
    }

    if should_include_role("assistant", focus) && !res_raw.trim().is_empty() {
        let reply = extract_response_text(res_raw);
        if !reply.is_empty() {
            turns.push(("助手(本次响应)".to_string(), clip_chars(&reply, MAX_TURN_CHARS)));
        }
    }

    let formatted: Vec<String> = turns
        .into_iter()
        .map(|(role, text)| format!("[{role}]:\n{text}"))
        .collect();
    let full = formatted.join("\n\n");
    cap_excerpt(&full)
}

fn should_include_role(role: &str, focus: &str) -> bool {
    match focus {
        "user" => role == "user",
        "assistant" => role == "assistant",
        _ => role != "system" && role != "developer",
    }
}

fn role_label(role: &str) -> &'static str {
    match role {
        "user" => "用户",
        "assistant" => "助手",
        "tool" => "工具输出",
        "system" | "developer" => "系统",
        _ => "消息",
    }
}

fn extract_content_text(value: Option<&Value>) -> String {
    let Some(val) = value else {
        return String::new();
    };
    if let Some(s) = val.as_str() {
        return s.trim().to_string();
    }
    let Some(arr) = val.as_array() else {
        return String::new();
    };
    let mut parts = Vec::new();
    for item in arr {
        let kind = item.get("type").and_then(Value::as_str).unwrap_or("");
        match kind {
            "text" | "input_text" | "output_text" => {
                if let Some(t) = item.get("text").and_then(Value::as_str) {
                    if !t.trim().is_empty() {
                        parts.push(t.trim().to_string());
                    }
                }
            }
            "image" | "image_url" | "input_image" => {
                parts.push("[图片]".to_string());
            }
            "tool_use" => {
                let name = item.get("name").and_then(Value::as_str).unwrap_or("tool");
                parts.push(format!("[调用工具: {name}]"));
            }
            "tool_result" => {
                let inner = extract_content_text(item.get("content"));
                if !inner.is_empty() {
                    parts.push(format!("[工具返回: {}]", clip_chars(&inner, MAX_TOOL_CHARS)));
                }
            }
            _ => {
                if let Some(t) = item.get("text").and_then(Value::as_str) {
                    if !t.trim().is_empty() {
                        parts.push(t.trim().to_string());
                    }
                }
            }
        }
    }
    parts.join("\n")
}

fn extract_gemini_parts(value: Option<&Value>) -> String {
    let Some(arr) = value.and_then(Value::as_array) else {
        return String::new();
    };
    arr.iter()
        .filter_map(|p| {
            if let Some(t) = p.get("text").and_then(Value::as_str) {
                Some(t.trim().to_string())
            } else if p.get("inlineData").is_some() || p.get("inline_data").is_some() {
                Some("[图片]".to_string())
            } else {
                None
            }
        })
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

fn extract_tool_calls(value: Option<&Value>) -> String {
    let Some(arr) = value.and_then(Value::as_array) else {
        return String::new();
    };
    let names: Vec<&str> = arr
        .iter()
        .filter_map(|call| {
            call.pointer("/function/name")
                .or_else(|| call.get("name"))
                .and_then(Value::as_str)
        })
        .collect();
    if names.is_empty() {
        String::new()
    } else {
        format!("[调用工具: {}]", names.join(", "))
    }
}

fn extract_response_text(raw: &str) -> String {
    if let Ok(json_val) = serde_json::from_str::<Value>(raw) {
        if let Some(err) = json_val.get("error") {
            let msg = err
                .get("message")
                .and_then(Value::as_str)
                .or_else(|| err.as_str())
                .unwrap_or("上游返回错误");
            return format!("[错误] {msg}");
        }
        let text = extract_completion_text(&json_val);
        if !text.is_empty() {
            return text;
        }
        if let Some(output) = json_val.get("output").and_then(Value::as_array) {
            let mut buf = Vec::new();
            for item in output {
                if item.get("type").and_then(Value::as_str) == Some("message") {
                    let t = extract_content_text(item.get("content"));
                    if !t.is_empty() {
                        buf.push(t);
                    }
                } else if item.get("type").and_then(Value::as_str) == Some("function_call") {
                    let name = item.get("name").and_then(Value::as_str).unwrap_or("tool");
                    buf.push(format!("[调用工具: {name}]"));
                }
            }
            if !buf.is_empty() {
                return buf.join("\n");
            }
        }
        return String::new();
    }

    // SSE 流式报文：逐行解析 data: {...}
    let mut text_buf = String::new();
    let mut tool_names: Vec<String> = Vec::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        let Some(data) = trimmed.strip_prefix("data:") else {
            continue;
        };
        let payload = data.trim();
        if payload.is_empty() || payload == "[DONE]" {
            continue;
        }
        let Ok(chunk) = serde_json::from_str::<Value>(payload) else {
            continue;
        };
        if let Some(delta) = chunk.pointer("/choices/0/delta/content").and_then(Value::as_str) {
            text_buf.push_str(delta);
        } else if let Some(delta) = chunk.pointer("/delta/text").and_then(Value::as_str) {
            text_buf.push_str(delta);
        } else if chunk.get("type").and_then(Value::as_str) == Some("response.output_text.delta") {
            if let Some(delta) = chunk.get("delta").and_then(Value::as_str) {
                text_buf.push_str(delta);
            }
        } else if let Some(name) = chunk
            .pointer("/choices/0/delta/tool_calls/0/function/name")
            .and_then(Value::as_str)
        {
            tool_names.push(name.to_string());
        } else if let Some(err) = chunk.pointer("/error/message").and_then(Value::as_str) {
            text_buf.push_str(&format!("\n[错误] {err}"));
        }
    }
    if !tool_names.is_empty() {
        if !text_buf.is_empty() {
            text_buf.push('\n');
        }
        text_buf.push_str(&format!("[调用工具: {}]", tool_names.join(", ")));
    }
    text_buf.trim().to_string()
}

fn join_non_empty(parts: &[String]) -> String {
    parts
        .iter()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

fn clip_chars(text: &str, max: usize) -> String {
    let mut iter = text.chars();
    let head: String = iter.by_ref().take(max).collect();
    if iter.next().is_some() {
        format!("{head}…(已截断)")
    } else {
        head
    }
}

fn cap_excerpt(text: &str) -> String {
    let total = text.chars().count();
    if total <= MAX_EXCERPT_CHARS {
        return text.to_string();
    }
    let head: String = text.chars().take(HEAD_EXCERPT_CHARS).collect();
    let tail: String = text
        .chars()
        .skip(total.saturating_sub(TAIL_EXCERPT_CHARS))
        .collect();
    format!("{head}\n\n…(中间部分已省略，共 {total} 字)…\n\n{tail}")
}
