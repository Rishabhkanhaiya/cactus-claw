import { ASK_USER_QUESTION_TIMEOUT_MS } from '../cowork/constants';
import type { LocalizedText } from '../kit/constants';

export const ComputerUseKitId = {
  BuiltIn: 'computer-use',
} as const;
export type ComputerUseKitId = typeof ComputerUseKitId[keyof typeof ComputerUseKitId];

export const ComputerUseSkillId = {
  BuiltIn: 'computer-use',
} as const;
export type ComputerUseSkillId = typeof ComputerUseSkillId[keyof typeof ComputerUseSkillId];

/** The MCP server name; OpenClaw names its tools `computer-use__<tool>`. */
export const ComputerUseMcpServerName = {
  BuiltIn: 'computer-use',
} as const;
export type ComputerUseMcpServerName =
  typeof ComputerUseMcpServerName[keyof typeof ComputerUseMcpServerName];

/**
 * Per-tool-call timeout for the built-in Computer Use MCP server.
 * Must exceed `/askuser` per-app approval wait (`ASK_USER_QUESTION_TIMEOUT_MS`)
 * plus post-approval action / `wait_for_text` (up to 45s) execution headroom so
 * DSH's `dsh-mcp-client` does not abort Computer Use calls at its 60s default.
 */
export const COMPUTER_USE_MCP_TOOL_CALL_TIMEOUT_MS = ASK_USER_QUESTION_TIMEOUT_MS + 60_000;

const resolveKitBundleUrl = (envVar: string, filename: string): string => {
  if (typeof process !== 'undefined' && process.env) {
    const direct = (process.env[envVar] || '').trim();
    if (direct) return direct;
    const base = (process.env.CACTUS_RUNTIME_CDN_BASE_URL || '').trim().replace(/\/+$/, '');
    if (base) return `${base}/${filename}`;
  }
  return '';
};

export const ComputerUseKitBundle = {
  MacOS: resolveKitBundleUrl('CACTUS_COMPUTER_USE_SKILL_MAC_URL', 'cactusclaw-computer-use-skill-mac-arm64-0.2.2.zip'),
  WindowsX64: resolveKitBundleUrl('CACTUS_COMPUTER_USE_SKILL_WIN_URL', 'cactusclaw-computer-use-skill-win-x64-0.2.2.zip'),
} as const;
export type ComputerUseKitBundle =
  typeof ComputerUseKitBundle[keyof typeof ComputerUseKitBundle];

export const ComputerUseKitBundleIntegrity = {
  MacOS: {
    Sha256: '2dc658dae293661e7459b9c386d3b300c4aa369fbaf2ad062e1102751404fc66',
    SizeBytes: 2729,
  },
  WindowsX64: {
    Sha256: '8e214e06aef9d764d13351d9739ff0049d324dedecf29fa82d8d3a39d1e9da03',
    SizeBytes: 3149,
  },
} as const;
export type ComputerUseKitBundleIntegrity =
  typeof ComputerUseKitBundleIntegrity[keyof typeof ComputerUseKitBundleIntegrity];

export const ComputerUseKitMetadata = {
  Name: {
    en: 'Computer Use',
    zh: '电脑操作',
  } satisfies LocalizedText,
  Description: {
    en: 'Control local desktop applications with screenshots, accessibility text, clicks, typing, scrolling, and app launching.',
    zh: '通过截图、可访问性文本、点击、输入、滚动和应用启动来操作本地桌面应用。',
  } satisfies LocalizedText,
  SkillName: {
    en: 'Computer Use',
    zh: '电脑操作',
  } satisfies LocalizedText,
  SkillDescription: {
    en: 'Use LobsterAI Computer Use tools to inspect and control local desktop applications.',
    zh: '使用 LobsterAI 电脑操作工具检查和操作本地桌面应用。',
  } satisfies LocalizedText,
} as const;
