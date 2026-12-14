import type { BrowserWindow, Input } from 'electron';

/**
 * Hidden env flag allowing DevTools in packaged/production builds for
 * maintainer debugging only.
 */
export const DEVTOOLS_OVERRIDE_ENV = 'CACTUS_ENABLE_DEVTOOLS';

export function isDevToolsAllowed(
  isDev: boolean,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (isDev) return true;
  const override = String(env[DEVTOOLS_OVERRIDE_ENV] ?? '').trim().toLowerCase();
  return override === '1' || override === 'true';
}

export function isDevToolsShortcut(
  input: Pick<Input, 'type' | 'key' | 'code' | 'control' | 'meta' | 'shift' | 'alt'>,
): boolean {
  if (input.type && input.type !== 'keyDown') return false;
  const key = (input.key ?? '').toLowerCase();
  const code = (input.code ?? '').toLowerCase();

  if (key === 'f12' || code === 'f12') {
    return true;
  }

  const isInspectKey = key === 'i' || key === 'j' || key === 'c' || code === 'keyi' || code === 'keyj' || code === 'keyc';
  if (!isInspectKey) return false;

  // Windows/Linux: Ctrl+Shift+I / J / C
  if (input.control && input.shift) return true;
  // macOS: Cmd+Option+I / J / C
  if (input.meta && input.alt) return true;

  return false;
}

export function hardenWindowDevTools(
  win: Pick<BrowserWindow, 'webContents'>,
  isDev: boolean,
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (isDevToolsAllowed(isDev, env)) return;

  win.webContents.on('before-input-event', (event, input) => {
    if (isDevToolsShortcut(input)) {
      event.preventDefault();
    }
  });

  win.webContents.on('devtools-opened', () => {
    win.webContents.closeDevTools();
  });
}
