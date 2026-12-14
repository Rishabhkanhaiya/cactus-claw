import { describe, expect, test, vi } from 'vitest';

import {
  DEVTOOLS_OVERRIDE_ENV,
  hardenWindowDevTools,
  isDevToolsAllowed,
  isDevToolsShortcut,
} from './devToolsGuard';

describe('Renderer DevTools hardening', () => {
  test('allows DevTools in dev, disables in prod unless hidden override flag is set', () => {
    expect(isDevToolsAllowed(true, {})).toBe(true);
    expect(isDevToolsAllowed(false, {})).toBe(false);
    expect(isDevToolsAllowed(false, { [DEVTOOLS_OVERRIDE_ENV]: '0' })).toBe(false);
    expect(isDevToolsAllowed(false, { [DEVTOOLS_OVERRIDE_ENV]: '1' })).toBe(true);
    expect(isDevToolsAllowed(false, { [DEVTOOLS_OVERRIDE_ENV]: 'true' })).toBe(true);
  });

  test('detects F12, Ctrl+Shift+I/J, and Cmd+Opt+I/J shortcuts', () => {
    expect(isDevToolsShortcut({ type: 'keyDown', key: 'F12', code: 'F12' })).toBe(true);
    expect(
      isDevToolsShortcut({ type: 'keyDown', key: 'I', code: 'KeyI', control: true, shift: true }),
    ).toBe(true);
    expect(
      isDevToolsShortcut({ type: 'keyDown', key: 'j', code: 'KeyJ', meta: true, alt: true }),
    ).toBe(true);
    expect(
      isDevToolsShortcut({ type: 'keyDown', key: 'i', code: 'KeyI', control: true, shift: false }),
    ).toBe(false);
  });

  test('hardenWindowDevTools blocks shortcuts and closes DevTools in production', () => {
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const closeDevTools = vi.fn();
    const fakeWin = {
      webContents: {
        on: (event: string, cb: (...args: unknown[]) => void) => {
          handlers.set(event, cb);
        },
        closeDevTools,
      },
    } as unknown as Parameters<typeof hardenWindowDevTools>[0];

    hardenWindowDevTools(fakeWin, false, {});

    const preventDefault = vi.fn();
    handlers.get('before-input-event')?.(
      { preventDefault },
      { type: 'keyDown', key: 'F12', code: 'F12' },
    );
    expect(preventDefault).toHaveBeenCalledTimes(1);

    handlers.get('devtools-opened')?.();
    expect(closeDevTools).toHaveBeenCalledTimes(1);
  });
});
