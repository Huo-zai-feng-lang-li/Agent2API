//! 请求 / 响应报文 → 可检索的对话轮次。
//!
//! 这一层只做「解析 + 裁剪 + 选段」，不调用模型，也不碰数据库：
//! - `stats_summarize` 用它生成更完整的摘要输入；
//! - `stats_ask` 用它按问题挑出相关轮次，避免每轮重发整包原文。
//!
//! ── 为什么不缓存解析结果 ─────────────────────────────────────
//! 报文里可能有完整对话、工具参数甚至凭证。把解析后的 `Transcript` 长时间留在
//! 进程内，会扩大敏感数据的驻留面；而单次解析是线性的，配合调用方的大小上限
//! 足够快。这里选择「每次现解析」，把隐私边界放在请求生命周期内。

mod images;
mod parse;

use std::collections::BTreeSet;

use serde::Serialize;

pub(crate) const SUMMARY_ACTION_INDEX_CHARS: usize = 1_500;
pub(crate) const SUMMARY_BODY_CHARS: usize = 10_500;
pub(crate) const ASK_ACTION_INDEX_CHARS: usize = 1_000;
pub(crate) const ASK_BODY_CHARS: usize = 5_000;

const TURN_TEXT_CHARS: usize = 2_000;
const TOOL_ARGS_CHARS: usize = 600;
const TOOL_RESULT_CHARS: usize = 600;

/// 「AI 总结」读多少原文。
///
/// 默认 `Auto`：把整段对话一次塞进去，不再头尾截断；只有上游报上下文超限时
/// 才逐级退档（Full → Extended → Standard → Lite）重试，用户不需要先选。
/// 档位同时决定单条消息与工具结果的裁剪上限 —— 只放大总预算、单条不放大，
/// 长会话里的关键长结果照样会被腰斩。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum SummaryScope {
    Auto,
    Lite,
    Standard,
    Extended,
    Full,
}

pub(crate) struct SummaryBudget {
    pub body_chars: usize,
    pub action_chars: usize,
    pub turn_text_chars: usize,
    pub tool_args_chars: usize,
    pub tool_result_chars: usize,
    pub timeout_secs: u64,
}

impl SummaryScope {
    /// 未知值按 `Auto`：用户装完默认就是「全文」，不需要先做选择。
    pub(crate) fn parse(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "lite" => Self::Lite,
            "standard" => Self::Standard,
            "extended" => Self::Extended,
            "full" => Self::Full,
            _ => Self::Auto,
        }
    }

    pub(crate) fn key(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Lite => "lite",
            Self::Standard => "standard",
            Self::Extended => "extended",
            Self::Full => "full",
        }
    }

    /// 上游报上下文超限时降一档重试，Lite 到底为止。
    pub(crate) fn smaller(self) -> Self {
        match self {
            Self::Auto => Self::Full,
            Self::Full => Self::Extended,
            Self::Extended => Self::Standard,
            Self::Standard | Self::Lite => Self::Lite,
        }
    }

    pub(crate) fn budget(self) -> SummaryBudget {
        match self {
            // 不设上限的「全文」：8M 字符远超 12 MiB 报文里能解析出的对话文本，
            // 等价于整段塞入；真的超窗口时靠 complete 的降档重试兜底。
            Self::Auto => SummaryBudget {
                body_chars: 8_000_000,
                action_chars: 24_000,
                turn_text_chars: 40_000,
                tool_args_chars: 10_000,
                tool_result_chars: 10_000,
                timeout_secs: 240,
            },
            Self::Lite => SummaryBudget {
                body_chars: SUMMARY_BODY_CHARS,
                action_chars: SUMMARY_ACTION_INDEX_CHARS,
                turn_text_chars: TURN_TEXT_CHARS,
                tool_args_chars: TOOL_ARGS_CHARS,
                tool_result_chars: TOOL_RESULT_CHARS,
                timeout_secs: 60,
            },
            Self::Standard => SummaryBudget {
                body_chars: 40_000,
                action_chars: 4_000,
                turn_text_chars: 6_000,
                tool_args_chars: 1_500,
                tool_result_chars: 2_000,
                timeout_secs: 90,
            },
            Self::Extended => SummaryBudget {
                body_chars: 120_000,
                action_chars: 8_000,
                turn_text_chars: 10_000,
                tool_args_chars: 3_000,
                tool_result_chars: 4_000,
                timeout_secs: 120,
            },
            Self::Full => SummaryBudget {
                body_chars: 300_000,
                action_chars: 12_000,
                turn_text_chars: 20_000,
                tool_args_chars: 6_000,
                tool_result_chars: 6_000,
                timeout_secs: 150,
            },
        }
    }
}

/// 渲染结果 + 覆盖度：界面要能说清「这次读了多少、漏了多少条」。
pub(crate) struct SummaryRender {
    pub text: String,
    pub total_turns: usize,
    pub kept_turns: usize,
    pub omitted_turns: usize,
    pub chars: usize,
}

const ASK_TURN_TEXT_CHARS: usize = 1_400;
const ASK_TOOL_ARGS_CHARS: usize = 500;
const ASK_TOOL_RESULT_CHARS: usize = 500;
const CITATION_EXCERPT_CHARS: usize = 120;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum TurnRole {
    System,
    User,
    Assistant,
    Tool,
    Other,
}

impl TurnRole {
    pub(crate) fn label(self) -> &'static str {
        match self {
            TurnRole::System => "系统",
            TurnRole::User => "用户",
            TurnRole::Assistant => "助手",
            TurnRole::Tool => "工具",
            TurnRole::Other => "记录",
        }
    }

    pub(crate) fn key(self) -> &'static str {
        match self {
            TurnRole::System => "system",
            TurnRole::User => "user",
            TurnRole::Assistant => "assistant",
            TurnRole::Tool => "tool",
            TurnRole::Other => "other",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Focus {
    All,
    User,
    Assistant,
}

impl Focus {
    pub(crate) fn parse(value: &str) -> Self {
        match value.trim() {
            "user" => Focus::User,
            "assistant" => Focus::Assistant,
            _ => Focus::All,
        }
    }

    fn includes(self, role: TurnRole) -> bool {
        match self {
            Focus::All => role != TurnRole::System,
            Focus::User => role == TurnRole::User,
            Focus::Assistant => matches!(role, TurnRole::Assistant | TurnRole::Tool),
        }
    }
}

#[derive(Clone, Debug, Default)]
pub(crate) struct ToolCall {
    pub name: String,
    pub args: String,
}

#[derive(Clone, Debug)]
pub(crate) struct Turn {
    pub index: usize,
    pub role: TurnRole,
    pub text: String,
    pub tool_calls: Vec<ToolCall>,
    pub tool_results: Vec<String>,
}

/// 一张可以随总结一起送出的图片。
///
/// 只存 data URI：外链在多数上游要二次抓取、容易过期，扫描阶段直接算「跳过」。
#[derive(Clone, Debug)]
pub(crate) struct TranscriptImage {
    /// `user` / `assistant`，用来提示模型这张图出自谁。
    pub role: &'static str,
    pub data_uri: String,
}

impl Turn {
    fn is_empty(&self) -> bool {
        self.text.trim().is_empty() && self.tool_calls.is_empty() && self.tool_results.is_empty()
    }

    fn search_text(&self) -> String {
        let mut out = String::with_capacity(self.text.len() + 64);
        out.push_str(&self.text);
        for call in &self.tool_calls {
            out.push(' ');
            out.push_str(&call.name);
            out.push(' ');
            out.push_str(&call.args);
        }
        for result in &self.tool_results {
            out.push(' ');
            out.push_str(result);
        }
        out
    }
}

#[derive(Clone, Debug, Serialize)]
pub(crate) struct Citation {
    pub index: usize,
    pub role: String,
    pub label: String,
    pub excerpt: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool: Option<String>,
}

#[derive(Clone, Debug)]
pub(crate) struct Transcript {
    pub turns: Vec<Turn>,
    pub request_chars: usize,
    pub response_chars: usize,
    /// 报文里的图片（按出现顺序，已按体积与数量裁剪）。
    pub images: Vec<TranscriptImage>,
    /// 因为外链 / 超大 / 超过张数而没带上的图片数量。
    pub images_skipped: usize,
}

impl Transcript {
    pub(crate) fn build(request_body: &str, response_body: &str) -> Self {
        let mut turns = Vec::new();
        let scanned = images::scan(request_body, response_body);
        if !request_body.trim().is_empty() {
            parse::parse_request(request_body, &mut turns);
        }
        if !response_body.trim().is_empty() {
            if let Some(turn) = parse::parse_response(response_body) {
                if !turn.is_empty() {
                    turns.push(turn);
                }
            }
        }
        turns.retain(|turn| !turn.is_empty());
        for (index, turn) in turns.iter_mut().enumerate() {
            turn.index = index + 1;
        }
        if turns.is_empty() {
            let combined = format!(
                "请求原文：\n{}\n\n响应原文：\n{}",
                clip_chars(request_body, 6_000),
                clip_chars(response_body, 6_000),
            );
            if !combined.trim().is_empty() {
                turns.push(Turn {
                    index: 1,
                    role: TurnRole::Other,
                    text: combined,
                    tool_calls: Vec::new(),
                    tool_results: Vec::new(),
                });
            }
        }
        Self {
            turns,
            request_chars: request_body.chars().count(),
            response_chars: response_body.chars().count(),
            images: scanned.images,
            images_skipped: scanned.skipped,
        }
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.turns.is_empty()
    }

    /// 给「AI 总结」用的输入：概况 + 动作索引 + 头尾对话。
    ///
    /// 动作索引单独成段，避免关键工具调用被中间的截断吃掉；头尾都按整轮拼接，
    /// 不会从半条消息中间切开。预算由用户选的档位决定。
    pub(crate) fn render_for_summary(&self, focus: Focus, scope: SummaryScope) -> SummaryRender {
        let budget = scope.budget();
        let included: Vec<&Turn> = self
            .turns
            .iter()
            .filter(|turn| focus.includes(turn.role))
            .collect();
        if included.is_empty() {
            return SummaryRender {
                text: String::new(),
                total_turns: 0,
                kept_turns: 0,
                omitted_turns: 0,
                chars: 0,
            };
        }
        let mut parts = Vec::with_capacity(3);
        let tool_count: usize = included.iter().map(|turn| turn.tool_calls.len()).sum();
        parts.push(format!(
            "【记录概况】共 {} 条消息，{} 次工具调用；请求 {} 字，响应 {} 字。",
            included.len(),
            tool_count,
            self.request_chars,
            self.response_chars,
        ));
        let actions = action_index(&included, budget.action_chars);
        if !actions.is_empty() {
            parts.push(actions);
        }
        let body = render_turns_head_tail(&included, &budget);
        parts.push(format!("【对话记录】\n{}", body.text));

        let text = parts.join("\n\n");
        SummaryRender {
            chars: text.chars().count(),
            total_turns: included.len(),
            kept_turns: body.kept,
            omitted_turns: body.omitted,
            text,
        }
    }

    /// 给「继续问」用的输入：动作索引 + 按问题挑出的相关轮次。
    ///
    /// 返回值里的索引用于前端展示引用；索引是本次解析内的稳定编号。
    pub(crate) fn render_for_question(&self, question: &str) -> (String, Vec<usize>) {
        let selected = self.select_turns(question, ASK_BODY_CHARS);
        let included: Vec<&Turn> = selected
            .iter()
            .filter_map(|index| self.turns.get(index.saturating_sub(1)))
            .collect();
        if included.is_empty() {
            return (String::new(), Vec::new());
        }
        let actions = action_index(
            &self.turns.iter().collect::<Vec<_>>(),
            ASK_ACTION_INDEX_CHARS,
        );
        let body = included
            .iter()
            .map(|turn| {
                render_turn(
                    turn,
                    ASK_TURN_TEXT_CHARS,
                    ASK_TOOL_ARGS_CHARS,
                    ASK_TOOL_RESULT_CHARS,
                )
            })
            .collect::<Vec<_>>()
            .join("\n\n");
        let mut parts = Vec::with_capacity(2);
        if !actions.is_empty() {
            parts.push(actions);
        }
        parts.push(format!("【相关记录】\n{body}"));
        (parts.join("\n\n"), selected)
    }

    pub(crate) fn citations(&self, indexes: &[usize]) -> Vec<Citation> {
        indexes
            .iter()
            .filter_map(|index| self.turns.get(index.saturating_sub(1)))
            .map(|turn| {
                let tool = turn
                    .tool_calls
                    .first()
                    .map(|call| call.name.clone())
                    .filter(|name| !name.trim().is_empty());
                let excerpt = if !turn.text.trim().is_empty() {
                    clip_chars(turn.text.trim(), CITATION_EXCERPT_CHARS)
                } else if let Some(call) = turn.tool_calls.first() {
                    clip_chars(
                        &format!("调用 {} {}", call.name, call.args),
                        CITATION_EXCERPT_CHARS,
                    )
                } else if let Some(result) = turn.tool_results.first() {
                    clip_chars(result, CITATION_EXCERPT_CHARS)
                } else {
                    String::new()
                };
                Citation {
                    index: turn.index,
                    role: turn.role.key().to_string(),
                    label: format!("第 {} 条 · {}", turn.index, turn.role.label()),
                    excerpt,
                    tool,
                }
            })
            .collect()
    }

    /// 按问题挑轮次。打分只用轻量关键词，不引入向量检索：
    /// 请求日志里的问题大多是「第几步 / 哪个工具 / 为什么报错」，精确词命中
    /// 比语义相似更稳，也更快。
    fn select_turns(&self, question: &str, max_chars: usize) -> Vec<usize> {
        let question_lower = question.to_lowercase();
        let terms = query_terms(question);
        let want_system = question_lower.contains("系统")
            || question_lower.contains("提示词")
            || question_lower.contains("prompt");
        let explicit = explicit_indexes(question, self.turns.len());

        let mut scored: Vec<(usize, i32)> = Vec::new();
        for turn in &self.turns {
            if turn.role == TurnRole::System && !want_system {
                continue;
            }
            let haystack = turn.search_text().to_lowercase();
            let mut score = 0i32;
            for term in &terms {
                if haystack.contains(term) {
                    score += (term.chars().count() as i32).min(6);
                }
            }
            for call in &turn.tool_calls {
                let name = call.name.to_lowercase();
                if !name.is_empty() && question_lower.contains(&name) {
                    score += 14;
                }
            }
            if explicit.contains(&turn.index) {
                score += 25;
            }
            if turn.text.contains("[错误]")
                && (question_lower.contains("错")
                    || question_lower.contains("失败")
                    || question_lower.contains("异常"))
            {
                score += 8;
            }
            if turn.role == TurnRole::Assistant {
                score += 1;
            }
            // 越靠近本次响应，默认权重略高：用户问「最后怎么了」时不用靠关键词。
            score += (turn.index as i32) / 4;
            if score > 0 {
                scored.push((turn.index, score));
            }
        }

        let mut selected = BTreeSet::new();
        // 首个用户轮次永远保留，问题通常需要它作为背景。
        if let Some(first_user) = self.turns.iter().find(|turn| turn.role == TurnRole::User) {
            selected.insert(first_user.index);
        }
        // 本次响应永远保留，避免回答「结果是什么」时没有最终回复。
        if let Some(last_response) = self
            .turns
            .iter()
            .rev()
            .find(|turn| matches!(turn.role, TurnRole::Assistant | TurnRole::Other))
        {
            selected.insert(last_response.index);
        }

        let mut budget = max_chars.saturating_sub(400);
        for index in &selected {
            if let Some(turn) = self.turns.get(index.saturating_sub(1)) {
                budget = budget.saturating_sub(estimate_turn_chars(turn));
            }
        }

        scored.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| b.0.cmp(&a.0)));
        if scored.is_empty() {
            // 没有命中：退回最近几轮，至少能回答「大概在聊什么」。
            for turn in self.turns.iter().rev() {
                if turn.role == TurnRole::System && !want_system {
                    continue;
                }
                let cost = estimate_turn_chars(turn);
                if cost > budget && !selected.is_empty() {
                    break;
                }
                selected.insert(turn.index);
                budget = budget.saturating_sub(cost);
                if selected.len() >= 6 {
                    break;
                }
            }
        } else {
            for (index, _) in scored {
                if selected.contains(&index) {
                    continue;
                }
                let Some(turn) = self.turns.get(index.saturating_sub(1)) else {
                    continue;
                };
                let cost = estimate_turn_chars(turn);
                if cost > budget && !selected.is_empty() {
                    continue;
                }
                selected.insert(index);
                budget = budget.saturating_sub(cost);
                if selected.len() >= 8 {
                    break;
                }
            }
        }

        // 命中轮次的前后各带一条，避免只看到工具调用、看不到它的上下文。
        let anchors: Vec<usize> = selected.iter().copied().collect();
        for index in anchors {
            for neighbor in [index.saturating_sub(1), index + 1] {
                if neighbor == 0 || neighbor > self.turns.len() || selected.contains(&neighbor) {
                    continue;
                }
                let Some(turn) = self.turns.get(neighbor - 1) else {
                    continue;
                };
                if turn.role == TurnRole::System && !want_system {
                    continue;
                }
                let cost = estimate_turn_chars(turn);
                if cost <= budget {
                    selected.insert(neighbor);
                    budget = budget.saturating_sub(cost);
                }
            }
        }

        selected.into_iter().collect()
    }
}

fn estimate_turn_chars(turn: &Turn) -> usize {
    turn.text.chars().count().min(ASK_TURN_TEXT_CHARS)
        + turn
            .tool_calls
            .iter()
            .map(|call| call.args.chars().count().min(ASK_TOOL_ARGS_CHARS) + call.name.len() + 16)
            .sum::<usize>()
        + turn
            .tool_results
            .iter()
            .map(|result| result.chars().count().min(ASK_TOOL_RESULT_CHARS) + 16)
            .sum::<usize>()
        + 32
}

struct RenderedTurns {
    text: String,
    kept: usize,
    omitted: usize,
}

fn render_turns_head_tail(turns: &[&Turn], budget: &SummaryBudget) -> RenderedTurns {
    let max_chars = budget.body_chars;
    let rendered: Vec<String> = turns
        .iter()
        .map(|turn| {
            render_turn(
                turn,
                budget.turn_text_chars,
                budget.tool_args_chars,
                budget.tool_result_chars,
            )
        })
        .collect();
    let total: usize = rendered.iter().map(|text| text.chars().count()).sum();
    if total <= max_chars {
        return RenderedTurns {
            text: rendered.join("\n\n"),
            kept: rendered.len(),
            omitted: 0,
        };
    }

    let head_budget = max_chars * 55 / 100;
    let tail_budget = max_chars.saturating_sub(head_budget);
    let mut head = Vec::new();
    let mut head_used = 0usize;
    for text in &rendered {
        let size = text.chars().count();
        if head_used + size > head_budget {
            break;
        }
        head.push(text.clone());
        head_used += size;
    }
    let mut tail = Vec::new();
    let mut tail_used = 0usize;
    for text in rendered.iter().rev() {
        let size = text.chars().count();
        if tail_used + size > tail_budget {
            break;
        }
        tail.push(text.clone());
        tail_used += size;
    }
    tail.reverse();

    if head.is_empty() && tail.is_empty() {
        // 单条就超过总预算：退化成硬裁，至少保证不空。
        return RenderedTurns {
            text: clip_chars(&rendered.join("\n\n"), max_chars),
            kept: rendered.len(),
            omitted: 0,
        };
    }
    let omitted = rendered.len().saturating_sub(head.len() + tail.len());
    let mut out = head.join("\n\n");
    if omitted > 0 {
        out.push_str(&format!("\n\n…（中间 {omitted} 条记录已省略）…\n\n"));
    }
    out.push_str(&tail.join("\n\n"));
    RenderedTurns {
        text: out,
        kept: head.len() + tail.len(),
        omitted,
    }
}

fn action_index(turns: &[&Turn], max_chars: usize) -> String {
    let mut lines = Vec::new();
    for turn in turns {
        for call in &turn.tool_calls {
            let args = call.args.trim();
            let args = if args.is_empty() {
                String::new()
            } else {
                format!("：{}", clip_chars(args, 160))
            };
            lines.push(format!(
                "[#{}] {} 调用 {}{}",
                turn.index,
                turn.role.label(),
                call.name,
                args
            ));
        }
        for result in &turn.tool_results {
            let result = result.trim();
            if result.is_empty() {
                continue;
            }
            lines.push(format!(
                "[#{}] 工具返回：{}",
                turn.index,
                clip_chars(result, 120)
            ));
        }
    }
    if lines.is_empty() {
        return String::new();
    }
    let body = join_lines_with_budget(lines, max_chars);
    format!("【工具动作索引】\n{body}")
}

fn join_lines_with_budget(lines: Vec<String>, max_chars: usize) -> String {
    let total: usize = lines.iter().map(|line| line.chars().count() + 1).sum();
    if total <= max_chars {
        return lines.join("\n");
    }
    let mut head = Vec::new();
    let mut head_used = 0usize;
    let head_budget = max_chars * 55 / 100;
    for line in &lines {
        let size = line.chars().count() + 1;
        if head_used + size > head_budget {
            break;
        }
        head.push(line.clone());
        head_used += size;
    }
    let mut tail = Vec::new();
    let mut tail_used = 0usize;
    let tail_budget = max_chars.saturating_sub(head_budget);
    for line in lines.iter().rev() {
        let size = line.chars().count() + 1;
        if tail_used + size > tail_budget {
            break;
        }
        tail.push(line.clone());
        tail_used += size;
    }
    tail.reverse();
    if head.is_empty() && tail.is_empty() {
        return clip_chars(&lines.join("\n"), max_chars);
    }
    let omitted = lines.len().saturating_sub(head.len() + tail.len());
    let mut out = head.join("\n");
    if omitted > 0 {
        out.push_str(&format!("\n…（中间 {omitted} 条动作已省略）…\n"));
    }
    out.push_str(&tail.join("\n"));
    out
}

fn render_turn(turn: &Turn, text_chars: usize, args_chars: usize, result_chars: usize) -> String {
    let mut out = format!("[#{}] {}\n", turn.index, turn.role.label());
    let text = turn.text.trim();
    if !text.is_empty() {
        out.push_str(&clip_chars(text, text_chars));
        out.push('\n');
    }
    for call in &turn.tool_calls {
        let args = call.args.trim();
        if args.is_empty() {
            out.push_str(&format!("调用工具 {}\n", call.name));
        } else {
            out.push_str(&format!(
                "调用工具 {}：{}\n",
                call.name,
                clip_chars(args, args_chars)
            ));
        }
    }
    for result in &turn.tool_results {
        let result = result.trim();
        if !result.is_empty() {
            out.push_str(&format!("工具返回：{}\n", clip_chars(result, result_chars)));
        }
    }
    out
}

fn explicit_indexes(question: &str, max: usize) -> BTreeSet<usize> {
    let mut out = BTreeSet::new();
    let mut digits = String::new();
    for ch in question.chars() {
        if ch.is_ascii_digit() {
            digits.push(ch);
        } else if !digits.is_empty() {
            if let Ok(value) = digits.parse::<usize>() {
                if value >= 1 && value <= max {
                    out.insert(value);
                }
            }
            digits.clear();
        }
    }
    if !digits.is_empty() {
        if let Ok(value) = digits.parse::<usize>() {
            if value >= 1 && value <= max {
                out.insert(value);
            }
        }
    }
    out
}

fn query_terms(question: &str) -> Vec<String> {
    let lower = question.to_lowercase();
    let mut tokens: Vec<String> = Vec::new();
    let mut buffer = String::new();
    for ch in lower.chars() {
        if is_cjk(ch) || ch.is_ascii_alphanumeric() {
            buffer.push(ch);
        } else {
            push_token(&mut tokens, &mut buffer);
        }
    }
    push_token(&mut tokens, &mut buffer);

    let mut out = Vec::new();
    for token in tokens {
        if STOP_WORDS.contains(&token.as_str()) {
            continue;
        }
        if token.chars().all(is_cjk) && token.chars().count() > 4 {
            let chars: Vec<char> = token.chars().collect();
            for window in chars.windows(2) {
                let term: String = window.iter().collect();
                if !out.contains(&term) {
                    out.push(term);
                }
            }
        } else if !out.contains(&token) {
            out.push(token);
        }
        if out.len() >= 24 {
            break;
        }
    }
    out
}

fn push_token(out: &mut Vec<String>, buffer: &mut String) {
    let token = buffer.trim().to_string();
    buffer.clear();
    if token.chars().count() >= 2 && !out.contains(&token) {
        out.push(token);
    }
}

fn is_cjk(ch: char) -> bool {
    ('\u{4e00}'..='\u{9fff}').contains(&ch)
}

const STOP_WORDS: &[&str] = &[
    "的",
    "了",
    "是",
    "在",
    "有",
    "和",
    "与",
    "这",
    "那",
    "什么",
    "怎么",
    "为什么",
    "一下",
    "这条",
    "请求",
    "日志",
    "帮我",
    "看看",
    "请问",
    "可以",
    "是否",
    "以及",
    "这个",
    "那个",
];

pub(crate) fn clip_chars(text: &str, max: usize) -> String {
    let mut iter = text.chars();
    let head: String = iter.by_ref().take(max).collect();
    if iter.next().is_some() {
        format!("{head}…(已截断)")
    } else {
        head
    }
}

#[cfg(test)]
mod tests;
