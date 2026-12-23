import { describe, expect, test } from 'vitest';

import { isStandaloneGreeting, normalizeCoworkSystemPrompt, requestsNoTodoUpdates } from './coworkSystemPrompt';

const LEGACY_SCHEDULED_TASK_BLOCK = [
  '## Scheduled Tasks',
  '- Use the native `automations` tool for any scheduled task creation or management request. The gateway RPC methods are still named `cron.*`.',
  '- Never substitute `sessions_spawn`, `subagents`, Bash, `sleep`, background jobs, the `openclaw`/`claw` CLI, or manual process management for `cron.add`.',
  '',
  '### Message delivery in scheduled-task sessions',
  '- When running inside a scheduled-task (cron) session, **do NOT** call the `message` tool directly to send results to IM channels.',
  '- If the prompt asks to "send" or "notify", still output the content in the session and append a note: "（此定时任务未配置 IM 通知通道，结果已保存在执行记录中。如需自动推送，请在定时任务设置中配置通知通道。）"',
].join('\n');

const LEGACY_ENGLISH_DEFAULT = [
  '# Style',
  '- Keep your response language consistent with the user\'s input language. Only switch languages when the user explicitly requests a different language.',
  '',
  '# File Paths',
  'Format: `[display name](file:///absolute/path)`',
  '',
  '# Working Directory',
  '- Treat the working directory as the source of truth for user files.',
  '',
  '# Collaboration',
  '- Treat the user as an equal co-builder.',
  '- If you change the plan, say so explicitly in the next update.',
].join('\n');

const NEW_EN_DEFAULT = '# Style\n- Always think, explain your process, describe tool calls, and write your final reply in the same language as the user\'s input; only switch languages when the user explicitly asks.';

const LEGACY_CHINESE_DEFAULT = [
  '# 回复风格',
  '- 始终使用与用户输入相同的语言进行思考、过程说明、工具调用描述与最终回复，仅在用户明确要求时切换语言。',
  '- 回答简洁直接，先给结论或方案，再按需补充说明；列表尽量扁平，代码块注明语言标识。',
  '',
  '# 文件路径与工作目录',
  '- 未经用户明确要求，严禁启动桌面 GUI 应用预览文件，交付直接给出文件链接即可。',
].join('\n');

test('short greetings match without swallowing a request or a file reference', () => {
  expect(isStandaloneGreeting(' Hi! ')).toBe(true);
  expect(isStandaloneGreeting('你好！')).toBe(true);
  expect(isStandaloneGreeting('Hi, analyze the workbook.')).toBe(false);
  expect(isStandaloneGreeting('Hi\n@report.xlsx')).toBe(false);
  expect(isStandaloneGreeting('High priority')).toBe(false);
});

describe('normalizeCoworkSystemPrompt', () => {
  test('falls back to current default prompt when undefined', () => {
    expect(normalizeCoworkSystemPrompt(undefined, NEW_EN_DEFAULT)).toBe(NEW_EN_DEFAULT);
    expect(normalizeCoworkSystemPrompt(undefined, '')).toBeUndefined();
  });

  test('strips legacy OpenClaw scheduled task prompt and upgrades legacy English and Chinese default prompts', () => {
    const legacy = `${LEGACY_SCHEDULED_TASK_BLOCK}\n\n${LEGACY_ENGLISH_DEFAULT}`;
    expect(normalizeCoworkSystemPrompt(legacy, NEW_EN_DEFAULT)).toBe(NEW_EN_DEFAULT);
    expect(normalizeCoworkSystemPrompt(LEGACY_CHINESE_DEFAULT, NEW_EN_DEFAULT)).toBe(NEW_EN_DEFAULT);
  });

  test('preserves custom user or plan-mode instructions alongside stripped legacy blocks', () => {
    const legacyWithSkill = `${LEGACY_SCHEDULED_TASK_BLOCK}\n\n## Selected Skills\n<selected_skills></selected_skills>\n\n${LEGACY_ENGLISH_DEFAULT}`;
    expect(normalizeCoworkSystemPrompt(legacyWithSkill, NEW_EN_DEFAULT)).toBe(
      `## Selected Skills\n<selected_skills></selected_skills>\n\n${NEW_EN_DEFAULT}`,
    );
  });

  test('keeps clean English prompts untouched', () => {
    expect(normalizeCoworkSystemPrompt(NEW_EN_DEFAULT, NEW_EN_DEFAULT)).toBe(NEW_EN_DEFAULT);
  });
});

describe('requestsNoTodoUpdates', () => {
  test('recognizes explicit instructions in the current submission', () => {
    expect(requestsNoTodoUpdates('直接改，跳过待办更新，保存后回复。')).toBe(true);
    expect(requestsNoTodoUpdates('本轮不要创建待办。')).toBe(true);
    expect(requestsNoTodoUpdates('Skip todo updates. Edit the deck.')).toBe(true);
  });

  test('leaves todos available for normal requests, mentions, questions and negation', () => {
    for (const text of [undefined, '请直接改 PPT', '不要跳过待办更新', '要跳过待办更新吗？', '说明“跳过待办更新”的含义']) {
      expect(requestsNoTodoUpdates(text)).toBe(false);
    }
  });
});
