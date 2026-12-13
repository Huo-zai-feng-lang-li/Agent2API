use serde_json::json;

use super::*;

fn openai_request(messages: serde_json::Value) -> String {
    json!({ "messages": messages }).to_string()
}

#[test]
fn parses_openai_tool_args_and_results() {
    let request = openai_request(json!([
        { "role": "user", "content": "看看目录" },
        {
            "role": "assistant",
            "content": null,
            "tool_calls": [{
                "id": "call_1",
                "type": "function",
                "function": { "name": "Bash", "arguments": "{\"command\":\"ls -la\"}" }
            }]
        },
        { "role": "tool", "content": "a.txt\nb.txt" }
    ]));
    let response = json!({
        "choices": [{ "message": { "content": "目录里有两个文件。" } }]
    })
    .to_string();

    let transcript = Transcript::build(&request, &response);
    assert_eq!(transcript.turns.len(), 4);
    assert_eq!(transcript.turns[1].tool_calls[0].name, "Bash");
    assert!(transcript.turns[1].tool_calls[0].args.contains("ls -la"));
    assert_eq!(transcript.turns[2].role, TurnRole::Tool);
    assert!(transcript.turns[2].tool_results[0].contains("a.txt"));
    assert_eq!(transcript.turns[3].role, TurnRole::Assistant);
    assert!(transcript.turns[3].text.contains("两个文件"));
}

#[test]
fn parses_anthropic_tool_blocks() {
    let request = json!({
        "system": "你是助手",
        "messages": [
            { "role": "user", "content": "改配置" },
            {
                "role": "assistant",
                "content": [
                    { "type": "text", "text": "我来改。" },
                    { "type": "tool_use", "name": "Edit", "input": { "path": "a.json" } }
                ]
            },
            {
                "role": "user",
                "content": [{ "type": "tool_result", "content": "ok" }]
            }
        ]
    })
    .to_string();

    let transcript = Transcript::build(&request, "");
    assert_eq!(transcript.turns.len(), 4);
    assert_eq!(transcript.turns[0].role, TurnRole::System);
    assert_eq!(transcript.turns[2].tool_calls[0].name, "Edit");
    assert!(transcript.turns[2].tool_calls[0].args.contains("a.json"));
    assert_eq!(transcript.turns[3].role, TurnRole::Tool);
    assert_eq!(transcript.turns[3].tool_results[0], "ok");
}

#[test]
fn parses_responses_function_calls() {
    let request = json!({
        "input": [
            { "type": "message", "role": "user", "content": [{ "type": "input_text", "text": "查天气" }] },
            { "type": "function_call", "name": "weather", "arguments": "{\"city\":\"SF\"}" },
            { "type": "function_call_output", "output": "sunny" }
        ]
    })
    .to_string();

    let transcript = Transcript::build(&request, "");
    assert_eq!(transcript.turns.len(), 3);
    assert_eq!(transcript.turns[1].tool_calls[0].name, "weather");
    assert!(transcript.turns[1].tool_calls[0].args.contains("SF"));
    assert_eq!(transcript.turns[2].role, TurnRole::Tool);
    assert_eq!(transcript.turns[2].tool_results[0], "sunny");
}

#[test]
fn parses_gemini_function_calls() {
    let request = json!({
        "contents": [
            { "role": "user", "parts": [{ "text": "算一下" }] },
            { "role": "model", "parts": [{ "functionCall": { "name": "calc", "args": { "x": 1 } } }] }
        ]
    })
    .to_string();

    let transcript = Transcript::build(&request, "");
    assert_eq!(transcript.turns.len(), 2);
    assert_eq!(transcript.turns[1].tool_calls[0].name, "calc");
    assert!(transcript.turns[1].tool_calls[0].args.contains("\"x\":1"));
}

#[test]
fn parses_openai_sse_text_and_tool_args() {
    let raw = concat!(
        "data: {\"choices\":[{\"delta\":{\"content\":\"你\"}}]}\n\n",
        "data: {\"choices\":[{\"delta\":{\"content\":\"好\"}}]}\n\n",
        "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"name\":\"Bash\",\"arguments\":\"{\\\"command\\\":\"}}]}}]}\n\n",
        "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"\\\"ls\\\"}\"}}]}}]}\n\n",
        "data: [DONE]\n\n"
    );
    let turn = super::parse::parse_response(raw).expect("SSE 应解析出响应轮次");
    assert_eq!(turn.text, "你好");
    assert_eq!(turn.tool_calls[0].name, "Bash");
    assert!(turn.tool_calls[0].args.contains("ls"));
}

#[test]
fn parses_anthropic_sse_tool_input_from_block_start() {
    let raw = concat!(
        "event: message_start\n",
        "data: {\"type\":\"message_start\",\"message\":{\"content\":[]}}\n\n",
        "event: content_block_start\n",
        "data: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"tool_use\",\"id\":\"toolu_1\",\"name\":\"Bash\",\"input\":{}}}\n\n",
        "event: content_block_delta\n",
        "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"input_json_delta\",\"partial_json\":\"{\\\"command\\\":\\\"pwd\\\"}\"}}\n\n",
        "event: content_block_stop\n",
        "data: {\"type\":\"content_block_stop\",\"index\":0}\n\n"
    );
    let turn = super::parse::parse_response(raw).expect("应解析出 Anthropic SSE 工具调用");
    assert_eq!(turn.tool_calls[0].name, "Bash");
    assert_eq!(turn.tool_calls[0].args, "{\"command\":\"pwd\"}");
}

#[test]
fn parses_responses_sse_tool_name_from_done_item() {
    let raw = concat!(
        "data: {\"type\":\"response.output_item.added\",\"item\":{\"id\":\"fc_1\",\"type\":\"function_call\"}}\n\n",
        "data: {\"type\":\"response.function_call_arguments.delta\",\"item_id\":\"fc_1\",\"delta\":\"{\\\"city\\\":\"}\n\n",
        "data: {\"type\":\"response.function_call_arguments.delta\",\"item_id\":\"fc_1\",\"delta\":\"\\\"SF\\\"}\"}\n\n",
        "data: {\"type\":\"response.output_item.done\",\"item\":{\"id\":\"fc_1\",\"type\":\"function_call\",\"name\":\"weather\",\"arguments\":\"{\\\"city\\\":\\\"SF\\\"}\"}}\n\n"
    );
    let turn = super::parse::parse_response(raw).expect("应解析出 Responses SSE 工具调用");
    assert_eq!(turn.tool_calls[0].name, "weather");
    assert!(turn.tool_calls[0].args.contains("SF"));
}

#[test]
fn summary_keeps_action_index_when_body_is_truncated() {
    let mut messages = Vec::new();
    messages.push(json!({ "role": "user", "content": "开始" }));
    for index in 0..80 {
        let content = format!("第 {index} 轮：{}", "很长的内容".repeat(200));
        messages.push(json!({ "role": "assistant", "content": content }));
    }
    messages.push(json!({
        "role": "assistant",
        "content": null,
        "tool_calls": [{
            "id": "call_9",
            "type": "function",
            "function": { "name": "Bash", "arguments": "{\"command\":\"git status\"}" }
        }]
    }));
    let request = openai_request(json!(messages));

    let transcript = Transcript::build(&request, "");
    let rendered = transcript.render_for_summary(Focus::All, SummaryScope::Lite);
    assert!(rendered.text.contains("【工具动作索引】"));
    assert!(rendered.text.contains("Bash"));
    assert!(rendered.text.contains("git status"));
    assert!(rendered.text.contains("中间"));
    assert!(rendered.chars <= SUMMARY_ACTION_INDEX_CHARS + SUMMARY_BODY_CHARS + 256);
}

#[test]
fn question_selects_matching_tool_turn() {
    let request = openai_request(json!([
        { "role": "user", "content": "先看状态" },
        {
            "role": "assistant",
            "content": null,
            "tool_calls": [{
                "id": "call_1",
                "type": "function",
                "function": { "name": "Bash", "arguments": "{\"command\":\"git status\"}" }
            }]
        },
        { "role": "tool", "content": "clean" },
        { "role": "assistant", "content": "工作区是干净的。" }
    ]));

    let transcript = Transcript::build(&request, "");
    let (evidence, indexes) = transcript.render_for_question("Bash 那一步到底执行了什么？");
    assert!(indexes.contains(&2));
    assert!(evidence.contains("git status"));
}

#[test]
fn question_honors_explicit_step_number() {
    let mut messages = Vec::new();
    for index in 0..8 {
        messages.push(json!({ "role": "user", "content": format!("问题 {index}") }));
        messages.push(json!({ "role": "assistant", "content": format!("回答 {index}") }));
    }
    let request = openai_request(json!(messages));

    let transcript = Transcript::build(&request, "");
    let (_, indexes) = transcript.render_for_question("第 3 步做了什么？");
    assert!(indexes.contains(&3));
}

#[test]
fn question_budget_stays_bounded() {
    let mut messages = Vec::new();
    for index in 0..60 {
        messages.push(
            json!({ "role": "user", "content": format!("问题 {index} {}", "细节".repeat(300)) }),
        );
        messages.push(json!({ "role": "assistant", "content": format!("回答 {index} {}", "内容".repeat(300)) }));
    }
    let request = openai_request(json!(messages));

    let transcript = Transcript::build(&request, "");
    let (evidence, _) = transcript.render_for_question("第 41 步是什么？");
    assert!(evidence.chars().count() <= ASK_ACTION_INDEX_CHARS + ASK_BODY_CHARS + 256);
}

#[test]
fn focus_filters_summary_roles() {
    let request = openai_request(json!([
        { "role": "user", "content": "用户说的话" },
        { "role": "assistant", "content": "助手说的话" }
    ]));

    let transcript = Transcript::build(&request, "");
    let user_only = transcript.render_for_summary(Focus::User, SummaryScope::Lite);
    let assistant_only = transcript.render_for_summary(Focus::Assistant, SummaryScope::Lite);
    assert!(user_only.text.contains("用户说的话"));
    assert!(!user_only.text.contains("助手说的话"));
    assert!(assistant_only.text.contains("助手说的话"));
    assert!(!assistant_only.text.contains("用户说的话"));
}

#[test]
fn summary_scope_budget_scales_with_selected_scope() {
    let mut messages = Vec::new();
    for index in 0..120 {
        messages.push(json!({ "role": "user", "content": format!("第 {index} 轮：{}", "很长的内容".repeat(120)) }));
        messages.push(json!({ "role": "assistant", "content": format!("回答 {index}：{}", "细节".repeat(120)) }));
    }
    let request = openai_request(json!(messages));
    let transcript = Transcript::build(&request, "");

    let lite = transcript.render_for_summary(Focus::All, SummaryScope::Lite);
    let standard = transcript.render_for_summary(Focus::All, SummaryScope::Standard);
    let full = transcript.render_for_summary(Focus::All, SummaryScope::Full);

    // 档位越大，读进去的字数越多、省略的条目越少。
    assert!(standard.chars > lite.chars);
    assert!(full.chars >= standard.chars);
    assert!(standard.omitted_turns <= lite.omitted_turns);
    assert!(full.omitted_turns <= standard.omitted_turns);
    assert!(lite.chars <= SummaryScope::Lite.budget().body_chars + SUMMARY_ACTION_INDEX_CHARS + 512);
    assert!(full.chars <= SummaryScope::Full.budget().body_chars + SummaryScope::Full.budget().action_chars + 512);
}

#[test]
fn auto_scope_reads_everything_without_truncation() {
    let mut messages = Vec::new();
    for index in 0..30 {
        messages.push(json!({ "role": "user", "content": format!("第 {index} 轮：{}", "内容".repeat(400)) }));
        messages.push(json!({ "role": "assistant", "content": format!("回答 {index}：{}", "细节".repeat(400)) }));
    }
    let request = openai_request(json!(messages));
    let transcript = Transcript::build(&request, "");

    let auto = transcript.render_for_summary(Focus::All, SummaryScope::Auto);
    let standard = transcript.render_for_summary(Focus::All, SummaryScope::Standard);

    // 自动档就是全文：一条不漏，也不出现「已省略」占位。
    assert_eq!(auto.omitted_turns, 0);
    assert_eq!(auto.kept_turns, auto.total_turns);
    assert!(!auto.text.contains("已省略"));
    assert!(auto.chars > standard.chars);
}

#[test]
fn collects_inline_images_in_order() {
    let request = openai_request(json!([
        {
            "role": "user",
            "content": [
                { "type": "text", "text": "看看这张图" },
                { "type": "image_url", "image_url": { "url": "data:image/png;base64,AAAA" } }
            ]
        },
        {
            "role": "assistant",
            "content": [
                { "type": "text", "text": "收到" },
                { "type": "image_url", "image_url": { "url": "https://example.com/a.png" } }
            ]
        }
    ]));

    let transcript = Transcript::build(&request, "");
    assert_eq!(transcript.images.len(), 1);
    assert_eq!(transcript.images[0].role, "user");
    assert_eq!(transcript.images[0].data_uri, "data:image/png;base64,AAAA");
    // 外链不内联，算「跳过」而不是悄悄丢掉。
    assert_eq!(transcript.images_skipped, 1);
}

#[test]
fn collects_gemini_and_anthropic_images() {
    let gemini = json!({
        "contents": [{
            "role": "user",
            "parts": [
                { "text": "描述这张图" },
                { "inlineData": { "mimeType": "image/jpeg", "data": "BBBB" } }
            ]
        }]
    })
    .to_string();
    let transcript = Transcript::build(&gemini, "");
    assert_eq!(transcript.images.len(), 1);
    assert_eq!(transcript.images[0].data_uri, "data:image/jpeg;base64,BBBB");

    let anthropic = json!({
        "messages": [{
            "role": "user",
            "content": [
                { "type": "image", "source": { "type": "base64", "media_type": "image/webp", "data": "CCCC" } }
            ]
        }]
    })
    .to_string();
    let transcript = Transcript::build(&anthropic, "");
    assert_eq!(transcript.images.len(), 1);
    assert_eq!(transcript.images[0].data_uri, "data:image/webp;base64,CCCC");
}

#[test]
fn collects_responses_message_without_type() {
    // 浏览器 / Codex 客户端走的 Responses 报文：input[] 里的消息条目不带 type，
    // 只有 role + content，图片也藏在 input_image 里。
    let request = json!({
        "model": "gpt-5",
        "input": [
            { "role": "user", "content": [ { "type": "input_text", "text": "看图" } ] },
            {
                "role": "user",
                "content": [
                    { "type": "input_text", "text": "[Image returned by read_image]" },
                    { "type": "input_image", "image_url": "data:image/jpeg;base64,DDDD" }
                ]
            },
            { "type": "function_call", "call_id": "call_1", "name": "read_image", "arguments": "{}" },
            { "type": "function_call_output", "call_id": "call_1", "output": "ok" }
        ]
    })
    .to_string();

    let transcript = Transcript::build(&request, "");
    assert_eq!(transcript.images.len(), 1);
    assert_eq!(transcript.images[0].role, "user");
    assert_eq!(transcript.images[0].data_uri, "data:image/jpeg;base64,DDDD");
}

#[test]
fn oversized_image_is_skipped() {
    let big = "A".repeat(2_000_001);
    let request = openai_request(json!([{
        "role": "user",
        "content": [
            { "type": "image_url", "image_url": { "url": format!("data:image/png;base64,{big}") } }
        ]
    }]));

    let transcript = Transcript::build(&request, "");
    assert!(transcript.images.is_empty());
    assert_eq!(transcript.images_skipped, 1);
}

#[test]
fn keeps_most_recent_images_in_order() {
    let messages: Vec<serde_json::Value> = (0..10)
        .map(|index| {
            json!({
                "role": "user",
                "content": [{
                    "type": "image_url",
                    "image_url": { "url": format!("data:image/png;base64,I{index}") }
                }]
            })
        })
        .collect();

    let transcript = Transcript::build(&openai_request(json!(messages)), "");
    // 只留最近 8 张（第 3 张到第 10 张），并且恢复成原顺序。
    assert_eq!(transcript.images.len(), 8);
    assert!(transcript.images[0].data_uri.ends_with("I2"));
    assert!(transcript.images[7].data_uri.ends_with("I9"));
    assert_eq!(transcript.images_skipped, 2);
}

#[test]
fn duplicate_images_are_kept_once() {
    let same = "data:image/png;base64,SAME";
    let request = openai_request(json!([
        { "role": "user", "content": [{ "type": "image_url", "image_url": { "url": same } }] },
        { "role": "assistant", "content": "收到" },
        {
            "role": "user",
            "content": [
                { "type": "image_url", "image_url": { "url": "data:image/png;base64,OTHER" } },
                { "type": "image_url", "image_url": { "url": same } }
            ]
        }
    ]));

    let transcript = Transcript::build(&request, "");
    assert_eq!(transcript.images.len(), 2);
    // 去重保留最后一次出现，输出仍按原顺序。
    assert!(transcript.images[0].data_uri.ends_with("OTHER"));
    assert!(transcript.images[1].data_uri.ends_with("SAME"));
    assert_eq!(transcript.images_skipped, 0);
}
