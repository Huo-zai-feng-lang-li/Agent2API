//! 报文协议解析：把不同厂商的请求 / 响应形状统一成 `Turn`。
//!
//! 只保留「能说明发生了什么」的字段：文本、工具名、工具参数、工具结果。
//! 思考过程、图片二进制、签名等大字段不在这里展开，避免把摘要输入撑爆。

use std::collections::HashMap;

use serde_json::Value;

use super::{clip_chars, ToolCall, Turn, TurnRole};

pub(super) fn parse_request(raw: &str, out: &mut Vec<Turn>) {
    let Ok(value) = serde_json::from_str::<Value>(raw) else {
        return;
    };
    if value.get("messages").and_then(Value::as_array).is_some() {
        parse_messages(&value, out);
        return;
    }
    if value.get("input").is_some() {
        parse_input(&value, out);
        return;
    }
    if value.get("contents").and_then(Value::as_array).is_some() {
        parse_contents(&value, out);
    }
}

fn parse_messages(value: &Value, out: &mut Vec<Turn>) {
    if let Some(system) = value.get("system") {
        let mut text = String::new();
        let mut calls = Vec::new();
        let mut results = Vec::new();
        collect_content(Some(system), &mut text, &mut calls, &mut results);
        if !text.trim().is_empty() {
            out.push(Turn {
                index: 0,
                role: TurnRole::System,
                text,
                tool_calls: Vec::new(),
                tool_results: Vec::new(),
            });
        }
    }

    let Some(messages) = value.get("messages").and_then(Value::as_array) else {
        return;
    };
    for message in messages {
        let mut role = role_from(
            message
                .get("role")
                .and_then(Value::as_str)
                .unwrap_or("user"),
        );
        let mut text = String::new();
        let mut calls = Vec::new();
        let mut results = Vec::new();
        collect_content(message.get("content"), &mut text, &mut calls, &mut results);
        collect_tool_calls(message.get("tool_calls"), &mut calls);

        // OpenAI 的 role:"tool" 把结果放在 content 里；搬进 results，避免
        // 被当成「工具说了句话」。
        if role == TurnRole::Tool && !text.trim().is_empty() {
            results.push(std::mem::take(&mut text));
        }
        if text.trim().is_empty() && calls.is_empty() && !results.is_empty() {
            role = TurnRole::Tool;
        }
        if text.trim().is_empty() && calls.is_empty() && results.is_empty() {
            continue;
        }
        out.push(Turn {
            index: 0,
            role,
            text,
            tool_calls: calls,
            tool_results: results,
        });
    }
}

fn parse_input(value: &Value, out: &mut Vec<Turn>) {
    if let Some(instructions) = value.get("instructions") {
        let mut text = String::new();
        let mut calls = Vec::new();
        let mut results = Vec::new();
        collect_content(Some(instructions), &mut text, &mut calls, &mut results);
        if !text.trim().is_empty() {
            out.push(Turn {
                index: 0,
                role: TurnRole::System,
                text,
                tool_calls: Vec::new(),
                tool_results: Vec::new(),
            });
        }
    }

    let Some(input) = value.get("input") else {
        return;
    };
    if let Some(text) = input.as_str() {
        push_text_turn(out, TurnRole::User, text.to_string());
        return;
    }
    let Some(items) = input.as_array() else {
        return;
    };
    for item in items {
        let kind = item.get("type").and_then(Value::as_str).unwrap_or("");
        match kind {
            "message" => {
                let role = role_from(item.get("role").and_then(Value::as_str).unwrap_or("user"));
                let mut text = String::new();
                let mut calls = Vec::new();
                let mut results = Vec::new();
                collect_content(item.get("content"), &mut text, &mut calls, &mut results);
                if !text.trim().is_empty() || !calls.is_empty() || !results.is_empty() {
                    out.push(Turn {
                        index: 0,
                        role,
                        text,
                        tool_calls: calls,
                        tool_results: results,
                    });
                }
            }
            "function_call" => {
                let name = item
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or("tool")
                    .to_string();
                let args = json_arg(item.get("arguments"));
                out.push(Turn {
                    index: 0,
                    role: TurnRole::Assistant,
                    text: String::new(),
                    tool_calls: vec![ToolCall { name, args }],
                    tool_results: Vec::new(),
                });
            }
            "function_call_output" => {
                let result = stringify_value(item.get("output"));
                if !result.trim().is_empty() {
                    out.push(Turn {
                        index: 0,
                        role: TurnRole::Tool,
                        text: String::new(),
                        tool_calls: Vec::new(),
                        tool_results: vec![result],
                    });
                }
            }
            "computer_call_output" => {
                let result = stringify_value(item.get("output"));
                if !result.trim().is_empty() {
                    out.push(Turn {
                        index: 0,
                        role: TurnRole::Tool,
                        text: String::new(),
                        tool_calls: Vec::new(),
                        tool_results: vec![result],
                    });
                }
            }
            "reasoning" => {}
            _ => {
                let mut text = String::new();
                let mut calls = Vec::new();
                let mut results = Vec::new();
                collect_content(
                    item.get("content").or_else(|| item.get("text")),
                    &mut text,
                    &mut calls,
                    &mut results,
                );
                if !text.trim().is_empty() || !calls.is_empty() || !results.is_empty() {
                    out.push(Turn {
                        index: 0,
                        role: TurnRole::User,
                        text,
                        tool_calls: calls,
                        tool_results: results,
                    });
                }
            }
        }
    }
}

fn parse_contents(value: &Value, out: &mut Vec<Turn>) {
    if let Some(system) = value.get("systemInstruction") {
        let mut text = String::new();
        let mut calls = Vec::new();
        let mut results = Vec::new();
        collect_gemini_parts(system.get("parts"), &mut text, &mut calls, &mut results);
        if !text.trim().is_empty() {
            out.push(Turn {
                index: 0,
                role: TurnRole::System,
                text,
                tool_calls: Vec::new(),
                tool_results: Vec::new(),
            });
        }
    }

    let Some(contents) = value.get("contents").and_then(Value::as_array) else {
        return;
    };
    for item in contents {
        let raw_role = item.get("role").and_then(Value::as_str).unwrap_or("user");
        let role = if raw_role == "model" {
            TurnRole::Assistant
        } else {
            role_from(raw_role)
        };
        let mut text = String::new();
        let mut calls = Vec::new();
        let mut results = Vec::new();
        collect_gemini_parts(item.get("parts"), &mut text, &mut calls, &mut results);
        if text.trim().is_empty() && calls.is_empty() && results.is_empty() {
            continue;
        }
        out.push(Turn {
            index: 0,
            role,
            text,
            tool_calls: calls,
            tool_results: results,
        });
    }
}

fn collect_gemini_parts(
    value: Option<&Value>,
    text: &mut String,
    calls: &mut Vec<ToolCall>,
    results: &mut Vec<String>,
) {
    let Some(parts) = value.and_then(Value::as_array) else {
        return;
    };
    for part in parts {
        if let Some(value) = part.get("text").and_then(Value::as_str) {
            push_text(text, value);
        } else if part.get("inlineData").is_some() || part.get("inline_data").is_some() {
            push_text(text, "[图片]");
        } else if let Some(call) = part.get("functionCall") {
            let name = call
                .get("name")
                .and_then(Value::as_str)
                .unwrap_or("tool")
                .to_string();
            calls.push(ToolCall {
                name,
                args: json_arg(call.get("args")),
            });
        } else if let Some(call) = part.get("functionResponse") {
            let name = call.get("name").and_then(Value::as_str).unwrap_or("tool");
            let response = stringify_value(call.get("response"));
            if !response.trim().is_empty() {
                results.push(format!("{name}: {response}"));
            }
        } else if let Some(code) = part.get("executableCode") {
            let language = code
                .get("language")
                .and_then(Value::as_str)
                .unwrap_or("code");
            let source = code.get("code").and_then(Value::as_str).unwrap_or("");
            if !source.trim().is_empty() {
                push_text(text, &format!("[{language}] {source}"));
            }
        }
    }
}

fn collect_content(
    value: Option<&Value>,
    text: &mut String,
    calls: &mut Vec<ToolCall>,
    results: &mut Vec<String>,
) {
    let Some(value) = value else {
        return;
    };
    match value {
        Value::String(value) => push_text(text, value),
        Value::Array(items) => {
            for item in items {
                collect_part(item, text, calls, results);
            }
        }
        Value::Object(_) => collect_part(value, text, calls, results),
        _ => {}
    }
}

fn collect_part(
    part: &Value,
    text: &mut String,
    calls: &mut Vec<ToolCall>,
    results: &mut Vec<String>,
) {
    let kind = part.get("type").and_then(Value::as_str).unwrap_or("");
    match kind {
        "text" | "input_text" | "output_text" => {
            if let Some(value) = part.get("text").and_then(Value::as_str) {
                push_text(text, value);
            }
        }
        "image" | "image_url" | "input_image" => push_text(text, "[图片]"),
        "tool_use" => {
            let name = part
                .get("name")
                .and_then(Value::as_str)
                .unwrap_or("tool")
                .to_string();
            calls.push(ToolCall {
                name,
                args: json_arg(part.get("input")),
            });
        }
        "tool_result" => {
            let mut inner_text = String::new();
            let mut inner_calls = Vec::new();
            let mut inner_results = Vec::new();
            collect_content(
                part.get("content"),
                &mut inner_text,
                &mut inner_calls,
                &mut inner_results,
            );
            if inner_text.trim().is_empty() && !inner_results.is_empty() {
                inner_text = inner_results.join("\n");
            }
            if !inner_text.trim().is_empty() {
                results.push(inner_text);
            }
        }
        "function_call" => {
            let name = part
                .get("name")
                .and_then(Value::as_str)
                .unwrap_or("tool")
                .to_string();
            calls.push(ToolCall {
                name,
                args: json_arg(part.get("arguments")),
            });
        }
        "function_call_output" => {
            let output = stringify_value(part.get("output").or_else(|| part.get("content")));
            if !output.trim().is_empty() {
                results.push(output);
            }
        }
        "thinking" | "reasoning" => {}
        _ => {
            if let Some(value) = part.get("text").and_then(Value::as_str) {
                push_text(text, value);
            }
            if let Some(call) = part.get("functionCall") {
                let name = call
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or("tool")
                    .to_string();
                calls.push(ToolCall {
                    name,
                    args: json_arg(call.get("args")),
                });
            }
        }
    }
}

fn collect_tool_calls(value: Option<&Value>, calls: &mut Vec<ToolCall>) {
    let Some(items) = value.and_then(Value::as_array) else {
        return;
    };
    for item in items {
        let name = item
            .pointer("/function/name")
            .or_else(|| item.get("name"))
            .and_then(Value::as_str)
            .unwrap_or("tool")
            .to_string();
        let args = json_arg(
            item.pointer("/function/arguments")
                .or_else(|| item.get("arguments")),
        );
        calls.push(ToolCall { name, args });
    }
}

pub(super) fn parse_response(raw: &str) -> Option<Turn> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.starts_with("data:") || trimmed.contains("\ndata:") || trimmed.contains("\r\ndata:")
    {
        return parse_sse_response(trimmed);
    }
    match serde_json::from_str::<Value>(trimmed) {
        Ok(value) => parse_json_response(&value).or_else(|| Some(raw_turn(trimmed))),
        Err(_) => Some(raw_turn(trimmed)),
    }
}

fn parse_json_response(value: &Value) -> Option<Turn> {
    if let Some(error) = value.get("error") {
        return Some(text_turn(format!("[错误] {}", error_message(error))));
    }

    let mut text = String::new();
    let mut calls = Vec::new();
    let mut results = Vec::new();

    if let Some(choice) = value.pointer("/choices/0") {
        if let Some(message) = choice.get("message") {
            collect_content(message.get("content"), &mut text, &mut calls, &mut results);
            collect_tool_calls(message.get("tool_calls"), &mut calls);
        }
        if let Some(part) = choice.get("text").and_then(Value::as_str) {
            push_text(&mut text, part);
        }
        if !text.trim().is_empty() || !calls.is_empty() || !results.is_empty() {
            return Some(Turn {
                index: 0,
                role: TurnRole::Assistant,
                text,
                tool_calls: calls,
                tool_results: results,
            });
        }
    }

    if value.get("content").is_some() {
        collect_content(value.get("content"), &mut text, &mut calls, &mut results);
        if !text.trim().is_empty() || !calls.is_empty() || !results.is_empty() {
            return Some(Turn {
                index: 0,
                role: TurnRole::Assistant,
                text,
                tool_calls: calls,
                tool_results: results,
            });
        }
    }

    if let Some(output) = value.get("output").and_then(Value::as_array) {
        for item in output {
            match item.get("type").and_then(Value::as_str).unwrap_or("") {
                "message" => {
                    collect_content(item.get("content"), &mut text, &mut calls, &mut results);
                }
                "function_call" => {
                    let name = item
                        .get("name")
                        .and_then(Value::as_str)
                        .unwrap_or("tool")
                        .to_string();
                    calls.push(ToolCall {
                        name,
                        args: json_arg(item.get("arguments")),
                    });
                }
                _ => {}
            }
        }
        if !text.trim().is_empty() || !calls.is_empty() || !results.is_empty() {
            return Some(Turn {
                index: 0,
                role: TurnRole::Assistant,
                text,
                tool_calls: calls,
                tool_results: results,
            });
        }
    }

    if let Some(parts) = value.pointer("/candidates/0/content/parts") {
        collect_gemini_parts(Some(parts), &mut text, &mut calls, &mut results);
        if !text.trim().is_empty() || !calls.is_empty() || !results.is_empty() {
            return Some(Turn {
                index: 0,
                role: TurnRole::Assistant,
                text,
                tool_calls: calls,
                tool_results: results,
            });
        }
    }

    if let Some(message) = value.get("message") {
        collect_content(Some(message), &mut text, &mut calls, &mut results);
        if !text.trim().is_empty() || !calls.is_empty() || !results.is_empty() {
            return Some(Turn {
                index: 0,
                role: TurnRole::Assistant,
                text,
                tool_calls: calls,
                tool_results: results,
            });
        }
    }

    None
}

fn parse_sse_response(raw: &str) -> Option<Turn> {
    #[derive(Default)]
    struct Acc {
        text: String,
        calls: Vec<ToolCall>,
        call_index: HashMap<String, usize>,
        error: String,
    }

    impl Acc {
        fn call_mut(&mut self, key: &str, name: &str) -> &mut ToolCall {
            let index = match self.call_index.get(key) {
                Some(index) => *index,
                None => {
                    let index = self.calls.len();
                    self.calls.push(ToolCall {
                        name: name.to_string(),
                        args: String::new(),
                    });
                    self.call_index.insert(key.to_string(), index);
                    index
                }
            };
            let call = &mut self.calls[index];
            if (call.name.is_empty() || call.name == "tool") && !name.is_empty() && name != "tool" {
                call.name = name.to_string();
            }
            call
        }
    }

    let mut acc = Acc::default();
    for line in raw.lines() {
        let Some(data) = line.trim_start().strip_prefix("data:") else {
            continue;
        };
        let data = data.trim();
        if data.is_empty() || data == "[DONE]" {
            continue;
        }
        let Ok(chunk) = serde_json::from_str::<Value>(data) else {
            continue;
        };

        if let Some(error) = chunk.get("error") {
            acc.error = error_message(error);
            continue;
        }
        if chunk.get("type").and_then(Value::as_str) == Some("error") {
            if let Some(error) = chunk.get("error") {
                acc.error = error_message(error);
            }
            continue;
        }

        // OpenAI Chat / legacy completions
        if let Some(delta) = chunk.pointer("/choices/0/delta") {
            if let Some(content) = delta.get("content") {
                collect_text_value(content, &mut acc.text);
            }
            if let Some(items) = delta.get("tool_calls").and_then(Value::as_array) {
                for piece in items {
                    let index = piece.get("index").and_then(Value::as_u64).unwrap_or(0);
                    let name = piece
                        .pointer("/function/name")
                        .and_then(Value::as_str)
                        .unwrap_or("");
                    let key = format!("oai-{index}");
                    let call = acc.call_mut(&key, name);
                    if let Some(args) = piece.pointer("/function/arguments").and_then(Value::as_str)
                    {
                        call.args.push_str(args);
                    }
                }
            }
        }
        if let Some(text) = chunk.pointer("/choices/0/text").and_then(Value::as_str) {
            acc.text.push_str(text);
        }

        // Anthropic Messages
        match chunk.get("type").and_then(Value::as_str).unwrap_or("") {
            "content_block_start" => {
                if let Some(block) = chunk.get("content_block") {
                    if block.get("type").and_then(Value::as_str) == Some("tool_use") {
                        let index = chunk.get("index").and_then(Value::as_u64).unwrap_or(0);
                        let name = block.get("name").and_then(Value::as_str).unwrap_or("tool");
                        let key = format!("anth-{index}");
                        let call = acc.call_mut(&key, name);
                        if call.args.trim().is_empty() {
                            if let Some(input) = block.get("input") {
                                // Anthropic SSE 的 tool_use 起点通常给空对象，真正的
                                // 参数在后续 input_json_delta 里；把 "{}" 写进去会让
                                // 后续片段拼成非法 JSON。
                                let has_input = match input {
                                    Value::Null => false,
                                    Value::Object(map) => !map.is_empty(),
                                    Value::Array(items) => !items.is_empty(),
                                    Value::String(text) => !text.trim().is_empty(),
                                    _ => true,
                                };
                                if has_input {
                                    call.args = json_arg(Some(input));
                                }
                            }
                        }
                    }
                }
            }
            "content_block_delta" => {
                if let Some(delta) = chunk.get("delta") {
                    match delta.get("type").and_then(Value::as_str).unwrap_or("") {
                        "text_delta" => {
                            if let Some(text) = delta.get("text").and_then(Value::as_str) {
                                acc.text.push_str(text);
                            }
                        }
                        "input_json_delta" => {
                            let index = chunk.get("index").and_then(Value::as_u64).unwrap_or(0);
                            let key = format!("anth-{index}");
                            let call = acc.call_mut(&key, "");
                            if let Some(text) = delta.get("partial_json").and_then(Value::as_str) {
                                call.args.push_str(text);
                            }
                        }
                        _ => {}
                    }
                }
            }
            _ => {}
        }

        // OpenAI Responses
        match chunk.get("type").and_then(Value::as_str).unwrap_or("") {
            "response.output_text.delta" => {
                if let Some(text) = chunk.get("delta").and_then(Value::as_str) {
                    acc.text.push_str(text);
                }
            }
            "response.output_item.added" => {
                if let Some(item) = chunk.get("item") {
                    if item.get("type").and_then(Value::as_str) == Some("function_call") {
                        let key = item
                            .get("id")
                            .or_else(|| item.get("call_id"))
                            .and_then(Value::as_str)
                            .unwrap_or("resp");
                        let name = item.get("name").and_then(Value::as_str).unwrap_or("tool");
                        let call = acc.call_mut(key, name);
                        if let Some(args) = item.get("arguments").and_then(Value::as_str) {
                            call.args.push_str(args);
                        }
                    }
                }
            }
            "response.function_call_arguments.delta" => {
                let key = chunk
                    .get("item_id")
                    .or_else(|| chunk.get("call_id"))
                    .and_then(Value::as_str)
                    .unwrap_or("resp");
                let call = acc.call_mut(key, "");
                if let Some(text) = chunk.get("delta").and_then(Value::as_str) {
                    call.args.push_str(text);
                }
            }
            "response.output_item.done" => {
                if let Some(item) = chunk.get("item") {
                    if item.get("type").and_then(Value::as_str) == Some("function_call") {
                        let key = item
                            .get("id")
                            .or_else(|| item.get("call_id"))
                            .and_then(Value::as_str)
                            .unwrap_or("resp");
                        let name = item.get("name").and_then(Value::as_str).unwrap_or("tool");
                        let call = acc.call_mut(key, name);
                        if call.args.trim().is_empty() {
                            if let Some(args) = item.get("arguments").and_then(Value::as_str) {
                                call.args.push_str(args);
                            }
                        }
                    }
                }
            }
            _ => {}
        }

        // Gemini
        if let Some(parts) = chunk
            .pointer("/candidates/0/content/parts")
            .and_then(Value::as_array)
        {
            for part in parts {
                if let Some(text) = part.get("text").and_then(Value::as_str) {
                    acc.text.push_str(text);
                }
                if let Some(call) = part.get("functionCall") {
                    let name = call
                        .get("name")
                        .and_then(Value::as_str)
                        .unwrap_or("tool")
                        .to_string();
                    acc.calls.push(ToolCall {
                        name,
                        args: json_arg(call.get("args")),
                    });
                }
            }
        }
    }

    if !acc.error.is_empty() {
        if !acc.text.trim().is_empty() {
            acc.text.push('\n');
        }
        acc.text.push_str(&format!("[错误] {}", acc.error));
    }
    if acc.text.trim().is_empty() && acc.calls.is_empty() {
        return None;
    }
    Some(Turn {
        index: 0,
        role: TurnRole::Assistant,
        text: acc.text,
        tool_calls: acc.calls,
        tool_results: Vec::new(),
    })
}

fn collect_text_value(value: &Value, out: &mut String) {
    match value {
        Value::String(text) => out.push_str(text),
        Value::Array(items) => {
            for item in items {
                if let Some(text) = item.get("text").and_then(Value::as_str) {
                    out.push_str(text);
                }
            }
        }
        Value::Object(_) => {
            if let Some(text) = value.get("text").and_then(Value::as_str) {
                out.push_str(text);
            }
        }
        _ => {}
    }
}

fn role_from(value: &str) -> TurnRole {
    match value.trim().to_lowercase().as_str() {
        "system" | "developer" => TurnRole::System,
        "user" => TurnRole::User,
        "assistant" | "model" => TurnRole::Assistant,
        "tool" | "function" => TurnRole::Tool,
        _ => TurnRole::Other,
    }
}

fn push_text_turn(out: &mut Vec<Turn>, role: TurnRole, text: String) {
    if text.trim().is_empty() {
        return;
    }
    out.push(Turn {
        index: 0,
        role,
        text,
        tool_calls: Vec::new(),
        tool_results: Vec::new(),
    });
}

fn push_text(out: &mut String, value: &str) {
    let value = value.trim();
    if value.is_empty() {
        return;
    }
    if !out.is_empty() && !out.ends_with('\n') {
        out.push('\n');
    }
    out.push_str(value);
}

fn text_turn(text: String) -> Turn {
    Turn {
        index: 0,
        role: TurnRole::Assistant,
        text,
        tool_calls: Vec::new(),
        tool_results: Vec::new(),
    }
}

fn raw_turn(raw: &str) -> Turn {
    text_turn(format!("[原始响应]\n{}", clip_chars(raw, 6_000)))
}

fn json_arg(value: Option<&Value>) -> String {
    match value {
        Some(Value::String(text)) => text.clone(),
        Some(Value::Null) | None => String::new(),
        Some(value) => serde_json::to_string(value).unwrap_or_default(),
    }
}

fn stringify_value(value: Option<&Value>) -> String {
    match value {
        Some(Value::String(text)) => text.clone(),
        Some(Value::Null) | None => String::new(),
        Some(value) => serde_json::to_string(value).unwrap_or_default(),
    }
}

fn error_message(error: &Value) -> String {
    if let Some(text) = error.as_str() {
        return text.to_string();
    }
    if let Some(message) = error.get("message").and_then(Value::as_str) {
        return message.to_string();
    }
    serde_json::to_string(error).unwrap_or_else(|_| "未知错误".to_string())
}
