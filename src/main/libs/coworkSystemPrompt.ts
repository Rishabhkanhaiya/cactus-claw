// Helpers for normalizing Cowork session system prompts after migrating from
// OpenClaw to DeepSeek Harness (DSH). Strips legacy OpenClaw scheduled-task
// instructions and upgrades verbatim legacy default prompts stored on
// historical sessions to the current concise English default.

const LEGACY_OPENCLAW_SCHEDULED_TASK_BLOCK_RE = /(?:^|\n)## Scheduled Tasks\n- Use the native `automations` tool[\s\S]*?(?:请在定时任务设置中配置通知通道。）"\n?|the cron system handles result delivery automatically[^\n]*\n?)/g;

const LEGACY_ENGLISH_DEFAULT_SYSTEM_PROMPT_RE = /(?:^|\n)# Style\n- Keep your response language consistent with the user's input language\.[\s\S]*?# Collaboration\n[\s\S]*?- If you change the plan, say so explicitly in the next update\./g;

const LEGACY_CHINESE_DEFAULT_SYSTEM_PROMPT_RE = /(?:^|\n)# 回复风格\n- 始终使用与用户输入相同的语言进行思考、过程说明、工具调用描述与最终回复，仅在用户明确要求时切换语言。[\s\S]*?# 文件路径与工作目录\n[\s\S]*?交付直接给出文件链接即可。/g;

/**
 * Strip legacy OpenClaw `## Scheduled Tasks` prompt blocks persisted in
 * historical session rows (`cowork_sessions.system_prompt`) and upgrade the
 * verbatim legacy English default prompt to the current default prompt.
 */
export function normalizeCoworkSystemPrompt(
  systemPrompt?: string,
  currentDefaultSystemPrompt?: string,
): string | undefined {
  if (typeof systemPrompt !== 'string') {
    const fallback = currentDefaultSystemPrompt?.trim() || '';
    return fallback || undefined;
  }

  let text = systemPrompt.replace(/\r\n/g, '\n');
  text = text.replace(LEGACY_OPENCLAW_SCHEDULED_TASK_BLOCK_RE, '\n');

  const replacementDefault = currentDefaultSystemPrompt?.trim() || '';
  for (const legacyRe of [LEGACY_ENGLISH_DEFAULT_SYSTEM_PROMPT_RE, LEGACY_CHINESE_DEFAULT_SYSTEM_PROMPT_RE]) {
    if (legacyRe.test(text)) {
      legacyRe.lastIndex = 0;
      text = text.replace(
        legacyRe,
        replacementDefault ? `\n${replacementDefault}` : '\n',
      );
    }
  }

  const normalized = text.replace(/\n{3,}/g, '\n\n').trim();
  return normalized.length > 0 ? normalized : undefined;
}

/** Match an explicit directive in the current submission, not a reference to an earlier instruction. */
export function requestsNoTodoUpdates(text?: string): boolean {
  if (!text) return false;
  const clauses = text.split(/[，,。.!！;；\n]/);
  return clauses.some(clause => /^(?:请\s*)?(?:本轮|这轮|本次)?\s*(?:跳过|不要|不用|无需)\s*(?:更新|创建|写)?\s*(?:待办(?:事项|清单|列表)?(?:更新)?|todo_write)$|^(?:please )?(?:skip (?:the )?to-?do(?: updates?| list)?|(?:do not|don't) (?:call|use) todo_write)$/i.test(clause.trim()));
}

/** Match only a greeting on its own, with no request, files, or commands appended. */
export function isStandaloneGreeting(text: string): boolean {
  return /^(?:hi|hello|hey|hiya|hi there|hello there|good morning|good afternoon|good evening|你好|您好|嗨)[.!。！]*$/iu.test(text.trim());
}
