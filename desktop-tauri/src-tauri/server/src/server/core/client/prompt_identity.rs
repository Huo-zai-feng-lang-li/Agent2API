//! 调用方身份自述识别（纯网关侧，不要求客户端声明头）。
//!
//! 背景：UA 会被客户端伪造成通用 Chrome（例如 cuckoo-code 为过上游反爬，
//! 把 UA 设成 `Mozilla/5.0 (Windows NT ...)`），此时请求头识别落到 `other`，
//! 前端兜底拆词会把 `Windows NT` 拆成 `NT` 显示。但 AI 编码客户端几乎都会在
//! system prompt 第一句写「你是 XXX」/「You are XXX」——这是产品自己写死的
//! 身份句，比 UA 可靠，且用户自定义指令通常追加在末尾、不覆盖它。
//!
//! 设计红线：
//!   · 只在头部识别**失败**（`other`）时调用，绝不覆盖已识别的客户端；
//!   · 结果只是**显示来源**（`client`），与 `behavior_client` 无关，
//!     不影响模型选择 / 协议兼容（见 `api::pipeline::request_source`）；
//!   · 只扫前几条 system message、限长、严格句式，且**必须像产品名**：
//!     自然语言里的「你是 / You are」十有八九是在描述角色（"You are a
//!     helpful assistant"），把它当客户端名会让来源统计塞满垃圾桶。

use serde_json::Value;

/// 名字长度上限：产品名再长也不该超过这个数，超了基本是半句话。
const MAX_CHARS: usize = 32;
const MIN_CHARS: usize = 2;
/// 拉丁文名字的词数上限（"Amazon Q Developer" 是 3 个词）。
const MAX_WORDS: usize = 4;
/// 只看前几条 message：system 几乎总在第一条，放宽到 3 只为兼容前置的
/// 短提示（有的客户端会先塞一条别的角色）。
const MAX_MESSAGES: usize = 3;

/// 开头的通用词：冠词 / 代词 / 泛化形容词 / 中文数量词。
/// 命中即判「这不是产品名，是在描述角色」。
const GENERIC_LEADS: &[&str] = &[
    "a",
    "an",
    "the",
    "your",
    "my",
    "our",
    "their",
    "his",
    "her",
    "helpful",
    "professional",
    "expert",
    "senior",
    "junior",
    "smart",
    "intelligent",
    "general",
    "general-purpose",
    "highly",
    "world-class",
    "advanced",
    "powerful",
    "best",
    "great",
    "一个",
    "一位",
    "一名",
    "这位",
    "那位",
    "这个",
    "那个",
    "我的",
    "你的",
    "您的",
    "我们的",
    "专业",
    "资深",
    "优秀",
    "顶级",
    "普通",
    "通用",
];

/// 整名就是泛称的情况（去掉标点、转小写后比对）。
const GENERIC_NAMES: &[&str] = &[
    "assistant",
    "aiassistant",
    "helpfulassistant",
    "codingassistant",
    "programmingassistant",
    "aideveloper",
    "助手",
    "ai助手",
    "编程助手",
    "智能助手",
    "工程师",
    "程序员",
    "开发助手",
];

/// 提取到的身份自述。
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PromptIdentity {
    /// 展示名（已去掉引号 / 星号等包裹符）。
    pub name: String,
    /// 命中的原文片段，供 `clientEvidence.matchedPattern` 记录。
    pub evidence: String,
}

/// 中文句式：「你是 Cuckoo Code，一个在用户本机运行的 AI 编程助手。」
/// 英文句式：「You are Claude Code, a coding assistant.」
/// 只认行首的身份句；名字在标点处截断，交给 [`looks_like_product`] 把关。
fn extract_from_line(line: &str) -> Option<PromptIdentity> {
    let line = line.trim().trim_start_matches('#').trim();
    if line.is_empty() {
        return None;
    }
    let (evidence_prefix, rest) = parse_prefix(line)?;
    let name_end = rest
        .find(|ch: char| {
            matches!(
                ch,
                '，' | ',' | '。' | '.' | '！' | '!' | '：' | ':' | '；' | ';' | '(' | '（' | '\n' | '\r'
            )
        })
        .unwrap_or(rest.len());
    let raw = &rest[..name_end];
    let name = clean_name(raw)?;
    if !looks_like_product(&name) {
        return None;
    }
    Some(PromptIdentity {
        name,
        // 证据保留原文的空格形态（「你是 X」与「你是X」都是常见写法）
        evidence: format!("{evidence_prefix}{raw}"),
    })
}

/// 剥掉前缀，返回（证据前缀，去掉首尾空白的名字部分）。
///
/// 中文只认「你是 / 您是」；英文只认行首的「You are / You're」。
fn parse_prefix(line: &str) -> Option<(String, &str)> {
    for prefix in ["你是", "您是"] {
        if let Some(after) = line.strip_prefix(prefix) {
            let spaced = after.starts_with(char::is_whitespace);
            let rest = after.trim();
            if rest.is_empty() {
                continue;
            }
            let head = if spaced { format!("{prefix} ") } else { (*prefix).to_string() };
            return Some((head, rest));
        }
    }
    // 大小写不敏感匹配，但前缀按规范写法回填证据（"You are "）
    let lower = line.to_ascii_lowercase();
    for prefix in ["you are ", "you're "] {
        if lower.starts_with(prefix) {
            return Some(("You are ".to_string(), &line[prefix.len()..]));
        }
    }
    None
}

fn clean_name(raw: &str) -> Option<String> {
    let name = raw.trim_matches(|ch: char| {
        ch.is_whitespace() || matches!(ch, '`' | '"' | '\'' | '*' | '_' | '【' | '】' | '「' | '」')
    });
    if name.is_empty() {
        return None;
    }
    Some(name.to_string())
}

/// 这个名字「像不像一个产品名」——本模块唯一的防误判闸门。
fn looks_like_product(name: &str) -> bool {
    let chars = name.chars().count();
    if chars < MIN_CHARS || chars > MAX_CHARS {
        return false;
    }
    if name.chars().any(char::is_control) {
        return false;
    }
    // 名字会被写进请求日志、来源统计，并可能被导出成表格：不允许以公式
    // 起始符开头，避免 CSV/Excel 公式注入（产品名不会以 = + - @ 开头）。
    if name.starts_with(['=', '+', '-', '@']) {
        return false;
    }
    // 必须含字母或数字：纯标点 / 纯 emoji 不算身份
    if !name.chars().any(char::is_alphanumeric) {
        return false;
    }
    let lower = name.to_lowercase();
    let compact: String = lower.chars().filter(|ch| ch.is_alphanumeric()).collect();
    if GENERIC_NAMES.contains(&compact.as_str()) {
        return false;
    }
    if GENERIC_LEADS.iter().any(|lead| starts_with_word(&lower, lead)) {
        return false;
    }
    let words: Vec<&str> = name.split_whitespace().collect();
    if words.len() > MAX_WORDS {
        return false;
    }
    // 多词拉丁名至少有一个大写开头的词：产品名会大写，"responsible for
    // writing code" 这种半句话不会
    if words.len() > 1
        && !words
            .iter()
            .any(|word| word.chars().next().is_some_and(char::is_uppercase))
    {
        return false;
    }
    true
}

/// 英文按词边界比较（"a" 不能命中 "aider"），中文按前缀比较。
fn starts_with_word(lower: &str, lead: &str) -> bool {
    if lead.is_ascii() {
        lower == lead || lower.starts_with(&format!("{lead} ")) || lower.starts_with(&format!("{lead}-"))
    } else {
        lower.starts_with(lead)
    }
}

/// 从协议归一后的 system 文本里提取身份自述。
/// 只看前若干行（身份句通常第一行），限长防超长正文拖慢解析。
pub fn from_system_text(text: &str) -> Option<PromptIdentity> {
    let bounded: String = text.chars().take(4096).collect();
    for line in bounded.lines().take(8) {
        if let Some(found) = extract_from_line(line) {
            return Some(found);
        }
    }
    None
}

/// 从请求体里取第一条 system 文本。覆盖实际会遇到的几种形态：
///   · OpenAI Chat：`messages[0].role = system|developer`（content 为字符串或文本块数组）
///   · Anthropic Messages：顶层 `system` 为字符串或 `[{type:text,text}]`
///   · Responses：顶层 `system` 字符串、`system.content` 数组（历史形态）、`instructions` 字符串
///   · Gemini：`systemInstruction.parts[].text`
/// 只在传入的 JSON 对象里做浅层读取，不解析正文其余部分。
pub fn system_text_from_payload(payload: &Value) -> Option<&str> {
    if let Some(items) = payload.get("messages").and_then(Value::as_array) {
        for item in items.iter().take(MAX_MESSAGES) {
            let role = item.get("role").and_then(Value::as_str).unwrap_or("");
            if role == "system" || role == "developer" {
                if let Some(text) = message_text(item) {
                    return Some(text);
                }
            }
        }
    }
    if let Some(system) = payload.get("system") {
        if let Some(text) = system.as_str() {
            return Some(text);
        }
        if let Some(blocks) = system.as_array() {
            if let Some(text) = first_text_block(blocks) {
                return Some(text);
            }
        }
        if let Some(blocks) = system.get("content").and_then(Value::as_array) {
            if let Some(text) = first_text_block(blocks) {
                return Some(text);
            }
        }
    }
    if let Some(text) = payload.get("instructions").and_then(Value::as_str) {
        return Some(text);
    }
    payload
        .get("systemInstruction")
        .and_then(|item| item.get("parts"))
        .and_then(Value::as_array)
        .and_then(|parts| first_text_block(parts))
}

fn message_text(item: &Value) -> Option<&str> {
    if let Some(text) = item.get("content").and_then(Value::as_str) {
        return Some(text);
    }
    if let Some(text) = item.get("text").and_then(Value::as_str) {
        return Some(text);
    }
    item.get("content").and_then(Value::as_array).and_then(|blocks| first_text_block(blocks))
}

fn first_text_block(blocks: &[Value]) -> Option<&str> {
    for block in blocks {
        // Responses / Gemini 的文本块没有 type，只有 text
        if block.get("type").and_then(Value::as_str).is_some_and(|kind| kind != "text") {
            continue;
        }
        if let Some(text) = block.get("text").and_then(Value::as_str) {
            return Some(text);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn name_of(text: &str) -> Option<String> {
        from_system_text(text).map(|found| found.name)
    }

    #[test]
    fn extracts_chinese_identity() {
        let text = "你是 Cuckoo Code，一个在用户本机运行的 AI 编程助手。你能读写文件、搜索代码。";
        assert_eq!(
            from_system_text(text),
            Some(PromptIdentity { name: "Cuckoo Code".into(), evidence: "你是 Cuckoo Code".into() })
        );
    }

    #[test]
    fn extracts_english_identity() {
        let text = "You are Claude Code, a coding assistant.";
        assert_eq!(
            from_system_text(text),
            Some(PromptIdentity { name: "Claude Code".into(), evidence: "You are Claude Code".into() })
        );
    }

    #[test]
    fn skips_markdown_heading_and_whitespace() {
        let text = "# 你是 ZCode\n你是一个编码助手。";
        assert_eq!(name_of(text), Some("ZCode".into()));
    }

    #[test]
    fn ignores_non_identity_lines() {
        assert_eq!(name_of("请帮我写一个函数，你是我的好帮手。"), None);
        assert_eq!(name_of("You should be careful with files."), None);
    }

    /// 角色描述不能当客户端名 —— 这是接进请求日志后最先会踩的误判。
    #[test]
    fn rejects_generic_role_descriptions() {
        assert_eq!(name_of("You are a helpful assistant."), None);
        assert_eq!(name_of("You are an AI coding assistant that writes code."), None);
        assert_eq!(name_of("你是一个专业的编程助手。"), None);
        assert_eq!(name_of("你是一位经验丰富的工程师，负责……"), None);
        assert_eq!(name_of("You are responsible for writing code."), None);
    }

    /// 单词小写产品名（aider / cline 这类自称）仍然认。
    #[test]
    fn accepts_lowercase_single_word_product() {
        assert_eq!(name_of("You are aider, a CLI coding tool."), Some("aider".into()));
        assert_eq!(name_of("You are cline, an AI assistant."), Some("cline".into()));
    }

    /// 名字会被导出到表格：公式起始符必须在入口就被挡掉。
    #[test]
    fn rejects_formula_like_names() {
        assert_eq!(name_of("You are =HYPERLINK(\"http://x\")"), None);
        assert_eq!(name_of("你是 +cmd"), None);
        assert_eq!(name_of("You are @evil"), None);
    }

    #[test]
    fn openai_chat_payload() {
        let p = json!({
            "messages": [
                { "role": "system", "content": "你是 Cuckoo Code，一个在用户本机运行的 AI 编程助手。" },
                { "role": "user", "content": "hi" }
            ]
        });
        let text = system_text_from_payload(&p).unwrap();
        assert_eq!(name_of(text), Some("Cuckoo Code".into()));
    }

    /// OpenAI 新协议把系统提示放在 developer 角色里。
    #[test]
    fn developer_role_payload() {
        let p = json!({
            "messages": [
                { "role": "developer", "content": [{ "type": "text", "text": "You are Codex, based on GPT-5." }] },
                { "role": "user", "content": "hi" }
            ]
        });
        assert_eq!(system_text_from_payload(&p).and_then(name_of), Some("Codex".into()));
    }

    /// Anthropic 真实的 system 是数组，不是 `{content: [...]}` 对象。
    #[test]
    fn anthropic_array_system_payload() {
        let p = json!({
            "system": [{ "type": "text", "text": "You are CodeBuddy, a coding agent." }],
            "messages": [{ "role": "user", "content": "hi" }]
        });
        assert_eq!(system_text_from_payload(&p).and_then(name_of), Some("CodeBuddy".into()));
    }

    /// 早期写法的 `system.content` 数组仍然兼容。
    #[test]
    fn anthropic_wrapped_system_payload() {
        let p = json!({
            "system": { "content": [{ "type": "text", "text": "You are CodeBuddy, a coding agent." }] },
            "messages": []
        });
        assert_eq!(system_text_from_payload(&p).and_then(name_of), Some("CodeBuddy".into()));
    }

    #[test]
    fn raw_system_string_payload() {
        let p = json!({ "system": "你是 Antigravity，一个编程助手。", "messages": [] });
        assert_eq!(system_text_from_payload(&p).and_then(name_of), Some("Antigravity".into()));
    }
}
