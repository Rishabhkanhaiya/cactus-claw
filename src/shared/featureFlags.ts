/**
 * Feature flags for controlling experimental or incomplete features.
 * Toggle these to enable/disable features globally.
 */

declare const __CACTUS_RELEASE_BUILD__: boolean | undefined;
declare const __CACTUS_ENABLE_IM_CHANNELS__: boolean | undefined;
declare const __CACTUS_ENABLE_DECISION_MODEL__: boolean | undefined;
declare const __CACTUS_ENABLE_PLUGIN_MARKET__: boolean | undefined;

/**
 * Whether to enable OpenClaw skill sync (auto-detect + manual sync entry).
 * Deleting a synced skill only removes CactusClaw's copy, so the next sync
 * imports it again; handle that before turning this back on.
 */
export const ENABLE_OPENCLAW_SKILL_SYNC = false;

/**
 * Whether to show Expert Plaza entry points in the renderer.
 */
export const ENABLE_EXPERT_PLAZA_UI = true;

/**
 * Whether to show online Kits / Skills / Connectors marketplace tabs.
 * Disabled in release until a dedicated CactusClaw store backend is live.
 */
export const ENABLE_ONLINE_MARKETPLACE = true;

/** Release switch for account cloud sync and phone access, including saved opt-ins. */
export const ENABLE_MOBILE_REMOTE_AND_CLOUD_SYNC = false;

/**
 * Build-time flag controlling IM channel bots (Telegram, Discord, Feishu, DingTalk,
 * WeCom, QQ, Weixin, POPO, etc.). Always false in release builds so IM code is
 * stripped by the bundler and never initialized at runtime.
 */
export const ENABLE_IM_CHANNELS: boolean =
  typeof __CACTUS_ENABLE_IM_CHANNELS__ !== 'undefined'
    ? __CACTUS_ENABLE_IM_CHANNELS__
    : (typeof process !== 'undefined'
      && process.env?.CACTUS_RELEASE_BUILD !== '1'
      && process.env?.CACTUS_RELEASE_BUILD !== 'true'
      && (process.env?.CACTUS_ENABLE_IM_CHANNELS === '1' || process.env?.CACTUS_ENABLE_IM_CHANNELS === 'true'));

/**
 * Build-time flag controlling the experimental System One Decision Model feature.
 * Always false in release builds so Decision Model UI, IPC handlers, and tool wiring
 * are stripped and no outbound decision-model requests can occur.
 */
export const ENABLE_DECISION_MODEL: boolean =
  typeof __CACTUS_ENABLE_DECISION_MODEL__ !== 'undefined'
    ? __CACTUS_ENABLE_DECISION_MODEL__
    : (typeof process !== 'undefined'
      && process.env?.CACTUS_RELEASE_BUILD !== '1'
      && process.env?.CACTUS_RELEASE_BUILD !== 'true'
      && (process.env?.CACTUS_ENABLE_DECISION_MODEL === '1' || process.env?.CACTUS_ENABLE_DECISION_MODEL === 'true'));

/**
 * Build-time flag controlling the public DSH plugin market and public registry installs.
 * Always false in release builds.
 */
export const ENABLE_PLUGIN_MARKET: boolean =
  typeof __CACTUS_ENABLE_PLUGIN_MARKET__ !== 'undefined'
    ? __CACTUS_ENABLE_PLUGIN_MARKET__
    : (typeof process !== 'undefined'
      && process.env?.CACTUS_RELEASE_BUILD !== '1'
      && process.env?.CACTUS_RELEASE_BUILD !== 'true'
      && (process.env?.CACTUS_ENABLE_PLUGIN_MARKET === '1' || process.env?.CACTUS_ENABLE_PLUGIN_MARKET === 'true'));

type GlobalFeatureOverrides = {
  __CACTUS_RELEASE_BUILD__?: boolean;
  __CACTUS_ENABLE_IM_CHANNELS__?: boolean;
  __CACTUS_ENABLE_DECISION_MODEL__?: boolean;
  __CACTUS_ENABLE_PLUGIN_MARKET__?: boolean;
};

function readGlobalOverrides(): GlobalFeatureOverrides {
  return globalThis as GlobalFeatureOverrides;
}

export function isReleaseBuildRuntime(): boolean {
  if (typeof __CACTUS_RELEASE_BUILD__ !== 'undefined') return __CACTUS_RELEASE_BUILD__;
  const g = readGlobalOverrides();
  if (typeof g.__CACTUS_RELEASE_BUILD__ === 'boolean') return g.__CACTUS_RELEASE_BUILD__;
  if (typeof process !== 'undefined' && process.env) {
    if (process.env.CACTUS_RELEASE_BUILD === '1' || process.env.CACTUS_RELEASE_BUILD === 'true') {
      return true;
    }
  }
  return false;
}

export function isDecisionModelRuntimeEnabled(): boolean {
  if (typeof __CACTUS_ENABLE_DECISION_MODEL__ !== 'undefined') {
    return __CACTUS_ENABLE_DECISION_MODEL__;
  }
  const g = readGlobalOverrides();
  if (typeof g.__CACTUS_ENABLE_DECISION_MODEL__ === 'boolean') {
    return g.__CACTUS_ENABLE_DECISION_MODEL__;
  }
  if (isReleaseBuildRuntime()) return false;
  if (typeof process !== 'undefined' && process.env) {
    if (process.env.CACTUS_ENABLE_DECISION_MODEL === '0' || process.env.CACTUS_ENABLE_DECISION_MODEL === 'false') {
      return false;
    }
    if (process.env.CACTUS_ENABLE_DECISION_MODEL === '1' || process.env.CACTUS_ENABLE_DECISION_MODEL === 'true') {
      return true;
    }
    // Preserve unit-test execution of decision-model internals unless explicitly simulating release.
    if (process.env.VITEST === 'true') return true;
  }
  return false;
}

export function isImChannelsRuntimeEnabled(): boolean {
  if (typeof __CACTUS_ENABLE_IM_CHANNELS__ !== 'undefined') {
    return __CACTUS_ENABLE_IM_CHANNELS__;
  }
  const g = readGlobalOverrides();
  if (typeof g.__CACTUS_ENABLE_IM_CHANNELS__ === 'boolean') {
    return g.__CACTUS_ENABLE_IM_CHANNELS__;
  }
  if (isReleaseBuildRuntime()) return false;
  if (typeof process !== 'undefined' && process.env) {
    if (process.env.CACTUS_ENABLE_IM_CHANNELS === '1' || process.env.CACTUS_ENABLE_IM_CHANNELS === 'true') {
      return true;
    }
  }
  return false;
}

export function isPluginMarketRuntimeEnabled(): boolean {
  if (typeof __CACTUS_ENABLE_PLUGIN_MARKET__ !== 'undefined') {
    return __CACTUS_ENABLE_PLUGIN_MARKET__;
  }
  const g = readGlobalOverrides();
  if (typeof g.__CACTUS_ENABLE_PLUGIN_MARKET__ === 'boolean') {
    return g.__CACTUS_ENABLE_PLUGIN_MARKET__;
  }
  if (isReleaseBuildRuntime()) return false;
  if (typeof process !== 'undefined' && process.env) {
    if (process.env.CACTUS_ENABLE_PLUGIN_MARKET === '0' || process.env.CACTUS_ENABLE_PLUGIN_MARKET === 'false') {
      return false;
    }
    if (process.env.CACTUS_ENABLE_PLUGIN_MARKET === '1' || process.env.CACTUS_ENABLE_PLUGIN_MARKET === 'true') {
      return true;
    }
    if (process.env.VITEST === 'true') return true;
  }
  return false;
}
