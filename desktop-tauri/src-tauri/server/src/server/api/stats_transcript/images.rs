//! 从请求 / 响应报文里摘出能随总结一起送出的图片。
//!
//! 只收 `data:` URI：外链在多数上游需要二次抓取，容易 400 或过期，统一算「跳过」
//! 并在界面说明，而不是发出去赌运气。数量与体积都有上限 —— 一张 1.5 MB 的截图
//! 展开成 base64 就是 2 MB 文本，按报文字节数想当然会直接把请求撑爆。
//!
//! 长会话里图片可能很多，这里按「最近的优先」挑：越靠近当前的消息越可能决定
//! 这轮在聊什么，早期的图多半已经翻篇。挑完再按原顺序排，正文里的占位顺序不乱。
//!
//! 这里独立于 `parse`：解析层已经把图片折成 `[图片]` 占位，没必要为了带图去改
//! 那条每天都要跑的热路径。

use std::collections::HashMap;

use serde_json::Value;

use super::TranscriptImage;

/// 一次总结最多随附几张图：再多模型也看不过来，成本却按张数线性涨。
pub(super) const MAX_IMAGES: usize = 8;
/// 单张 data URI 的长度上限（约 1.5 MiB 原图），超过就只留占位。
const MAX_IMAGE_CHARS: usize = 2_000_000;
/// 所有图片加起来的长度上限，避免 8 张大图叠成十几 MB 的请求体。
const MAX_TOTAL_CHARS: usize = 6_000_000;

pub(super) struct Scanned {
    pub images: Vec<TranscriptImage>,
    pub skipped: usize,
}

struct Candidate {
    role: &'static str,
    data_uri: String,
}

pub(super) fn scan(request_body: &str, response_body: &str) -> Scanned {
    let mut candidates = Vec::new();
    let mut skipped = 0usize;
    scan_request(request_body, &mut candidates, &mut skipped);
    scan_response(response_body, &mut candidates, &mut skipped);
    finalize(candidates, skipped)
}

/// 去重 → 从最近往前挑 → 按原顺序输出。
fn finalize(candidates: Vec<Candidate>, mut skipped: usize) -> Scanned {
    // 同一张图可能在历史里被重发多次：只留最后一次出现，既省额度，也让它落在
    // 「最近」这一侧。
    let mut last_seen: HashMap<&str, usize> = HashMap::new();
    for (index, candidate) in candidates.iter().enumerate() {
        last_seen.insert(candidate.data_uri.as_str(), index);
    }
    let unique: Vec<&Candidate> = candidates
        .iter()
        .enumerate()
        .filter(|(index, candidate)| last_seen.get(candidate.data_uri.as_str()) == Some(index))
        .map(|(_, candidate)| candidate)
        .collect();

    let mut chosen = Vec::new();
    let mut total = 0usize;
    for (index, candidate) in unique.iter().enumerate().rev() {
        let size = candidate.data_uri.len();
        if size > MAX_IMAGE_CHARS || chosen.len() >= MAX_IMAGES || total + size > MAX_TOTAL_CHARS {
            skipped += 1;
            continue;
        }
        total += size;
        chosen.push(index);
    }
    chosen.reverse();
    Scanned {
        images: chosen
            .into_iter()
            .map(|index| TranscriptImage {
                role: unique[index].role,
                data_uri: unique[index].data_uri.clone(),
            })
            .collect(),
        skipped,
    }
}

fn scan_request(body: &str, out: &mut Vec<Candidate>, skipped: &mut usize) {
    let Some(value) = parse(body) else { return };
    // Chat / Responses：messages[].content
    if let Some(messages) = value.get("messages").and_then(Value::as_array) {
        for message in messages {
            let role = role_of(message.get("role").and_then(Value::as_str));
            scan_content(message.get("content"), role, out, skipped);
        }
        return;
    }
    // Gemini：contents[].parts
    if let Some(contents) = value.get("contents").and_then(Value::as_array) {
        for item in contents {
            let role = role_of(item.get("role").and_then(Value::as_str));
            scan_parts(item.get("parts"), role, out, skipped);
        }
        return;
    }
    // Responses：input[] 里的消息条目。真实报文（浏览器 / Codex 客户端）常常只给
    // role + content、不写 type=message，只认 type 会把整段图片全漏掉。
    if let Some(items) = value.get("input").and_then(Value::as_array) {
        for item in items {
            let kind = item.get("type").and_then(Value::as_str);
            let is_message = kind == Some("message")
                || (kind.is_none() && item.get("role").is_some() && item.get("content").is_some());
            if !is_message {
                continue;
            }
            let role = role_of(item.get("role").and_then(Value::as_str));
            scan_content(item.get("content"), role, out, skipped);
        }
    }
}

fn scan_response(body: &str, out: &mut Vec<Candidate>, skipped: &mut usize) {
    let Some(value) = parse(body) else { return };
    if let Some(choices) = value.get("choices").and_then(Value::as_array) {
        for choice in choices {
            if let Some(message) = choice.get("message") {
                scan_content(message.get("content"), "assistant", out, skipped);
            }
        }
    }
    if let Some(content) = value.get("content") {
        scan_content(Some(content), "assistant", out, skipped);
    }
    if let Some(items) = value.get("output").and_then(Value::as_array) {
        for item in items {
            scan_content(item.get("content"), "assistant", out, skipped);
        }
    }
    if let Some(candidates) = value.get("candidates").and_then(Value::as_array) {
        for candidate in candidates {
            scan_parts(candidate.pointer("/content/parts"), "assistant", out, skipped);
        }
    }
}

fn scan_content(
    content: Option<&Value>,
    role: &'static str,
    out: &mut Vec<Candidate>,
    skipped: &mut usize,
) {
    match content {
        Some(Value::Array(parts)) => {
            for part in parts {
                scan_part(part, role, out, skipped);
            }
        }
        Some(part @ Value::Object(_)) => scan_part(part, role, out, skipped),
        _ => {}
    }
}

fn scan_parts(
    parts: Option<&Value>,
    role: &'static str,
    out: &mut Vec<Candidate>,
    skipped: &mut usize,
) {
    let Some(Value::Array(parts)) = parts else { return };
    for part in parts {
        scan_part(part, role, out, skipped);
    }
}

fn scan_part(part: &Value, role: &'static str, out: &mut Vec<Candidate>, skipped: &mut usize) {
    if let Some(data_uri) = data_uri_of(part) {
        out.push(Candidate { role, data_uri });
    } else if is_remote_image(part) {
        *skipped += 1;
    }
}

/// 取出可内联的 data URI；外链、非法形态都返回 `None`。
fn data_uri_of(part: &Value) -> Option<String> {
    if is_image_part(part) {
        if let Some(url) = image_url(part) {
            return url.starts_with("data:").then(|| url.to_string());
        }
        if part.pointer("/source/type").and_then(Value::as_str) == Some("base64") {
            let media = part
                .pointer("/source/media_type")
                .and_then(Value::as_str)
                .unwrap_or("image/png");
            let data = part.pointer("/source/data").and_then(Value::as_str)?;
            if data.is_empty() {
                return None;
            }
            return Some(format!("data:{media};base64,{data}"));
        }
    }
    let inline = part.get("inlineData").or_else(|| part.get("inline_data"))?;
    let media = inline
        .get("mimeType")
        .or_else(|| inline.get("mime_type"))
        .and_then(Value::as_str)
        .unwrap_or("image/png");
    let data = inline.get("data").and_then(Value::as_str)?;
    if data.is_empty() {
        return None;
    }
    Some(format!("data:{media};base64,{data}"))
}

fn is_remote_image(part: &Value) -> bool {
    if part.pointer("/source/type").and_then(Value::as_str) == Some("url") {
        return true;
    }
    is_image_part(part) && image_url(part).is_some_and(|url| url.starts_with("http"))
}

fn is_image_part(part: &Value) -> bool {
    matches!(
        part.get("type").and_then(Value::as_str).unwrap_or(""),
        "image" | "image_url" | "input_image"
    )
}

fn image_url(part: &Value) -> Option<&str> {
    part.pointer("/image_url/url")
        .and_then(Value::as_str)
        .or_else(|| part.get("image_url").and_then(Value::as_str))
        .or_else(|| part.pointer("/source/url").and_then(Value::as_str))
}

fn role_of(role: Option<&str>) -> &'static str {
    match role.unwrap_or("user").to_ascii_lowercase().as_str() {
        "assistant" | "model" => "assistant",
        _ => "user",
    }
}

fn parse(body: &str) -> Option<Value> {
    if body.trim().is_empty() {
        return None;
    }
    serde_json::from_str::<Value>(body).ok()
}
