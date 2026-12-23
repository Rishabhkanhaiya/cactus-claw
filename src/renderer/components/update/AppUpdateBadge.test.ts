import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test, vi } from 'vitest';

import { type AppUpdateRuntimeState, AppUpdateStatus } from '../../../shared/appUpdate/constants';
import AppUpdateBadge from './AppUpdateBadge';

const createState = (
  status: AppUpdateRuntimeState['status'],
  overrides: Partial<AppUpdateRuntimeState> = {},
): AppUpdateRuntimeState => ({
  status,
  source: null,
  info: {
    latestVersion: '2026.11.25',
    date: '2026-11-25',
    changeLog: {
      zh: { title: '', content: [] },
      en: { title: '', content: [] },
    },
    url: 'https://updates.example.com/lobsterai-2026.11.25.dmg',
  },
  progress: null,
  readyFilePath: status === AppUpdateStatus.Ready ? '/tmp/update.dmg' : null,
  readyFileHash: null,
  errorMessage: null,
  ...overrides,
});

describe('AppUpdateBadge', () => {
  test('renders an amber restart-to-update pill with arrow when ready', () => {
    const html = renderToStaticMarkup(
      React.createElement(AppUpdateBadge, {
        updateState: createState(AppUpdateStatus.Ready),
        onClick: vi.fn(),
      }),
    );

    expect(html).toContain('Restart to update');
    expect(html).toContain('v2026.11.25');
    expect(html).toContain('bg-amber-400');
    expect(html).toContain('→');
    expect(html).not.toContain('animate-ping');
  });

  test('omits version text on error while keeping destructive status tone', () => {
    const html = renderToStaticMarkup(
      React.createElement(AppUpdateBadge, {
        updateState: createState(AppUpdateStatus.Error, { errorMessage: 'boom' }),
        onClick: vi.fn(),
      }),
    );

    expect(html).toContain('Update failed');
    expect(html).toContain('bg-destructive');
    expect(html).not.toContain('>v2026.11.25<');
  });
});
