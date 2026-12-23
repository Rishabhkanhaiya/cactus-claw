import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, test } from 'vitest';

import { LogReporterEndpoint } from '../src/shared/analytics/constants';
import { UninstallAnalytics } from '../src/shared/analytics/uninstall';

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8').replace(/\r\n/g, '\n');
const analytics = read('scripts/nsis-uninstall-analytics.nsh');
const installer = read('scripts/nsis-installer.nsh');
const uninstaller = read('node_modules/app-builder-lib/templates/nsis/uninstaller.nsh');
const macro = (source: string, name: string) => {
  const start = source.indexOf(`!macro ${name}\n`);
  expect(start).toBeGreaterThanOrEqual(0);
  return source.slice(start, source.indexOf('!macroend', start));
};

describe('Windows uninstall analytics integration contracts', () => {
  test('removes third-party Youdao/NetEase endpoints and makes zero outbound network calls on uninstall', () => {
    expect(LogReporterEndpoint.YoudaoAnalyzer).toBe('');
    expect(analytics).toContain(`!define LOBSTER_UNINSTALL_ANALYTICS_FILE "${UninstallAnalytics.Filename}"`);
    expect(analytics).not.toMatch(/youdao\.com|netease\.com|rlogs\./i);
    expect(analytics).not.toMatch(/inetc::/i);
    expect(installer).toContain('!include "${__FILEDIR__}\\nsis-uninstall-analytics.nsh"');
  });

  test('uses Windows path separators in custom NSIS includes', () => {
    for (const [file, source] of [
      ['scripts/nsis-installer.nsh', installer],
      ['scripts/nsis-uninstall-analytics.nsh', analytics],
    ]) {
      const forwardSlashIncludes = source
        .split('\n')
        .filter((line) => /^\s*!include\s/i.test(line) && line.includes('/'));
      expect(forwardSlashIncludes, file).toEqual([]);
    }
  });

  test('cleans any legacy uninstall snapshot safely without outbound network calls', () => {
    const check = macro(installer, 'customCheckAppRunning');
    expect(check.indexOf('!insertmacro LobsterPrepareUninstallAnalytics'))
      .toBeGreaterThan(check.lastIndexOf('!insertmacro stopLobsterAIProcesses'));
    const section = uninstaller.slice(uninstaller.indexOf('Section "un.install"'));
    expect(section.indexOf('call un.checkAppRunning')).toBeGreaterThanOrEqual(0);
    expect(section.indexOf('RMDir /r $INSTDIR')).toBeGreaterThanOrEqual(0);
    expect(section.indexOf('call un.checkAppRunning')).toBeLessThan(section.indexOf('RMDir /r $INSTDIR'));
    expect(section.indexOf('RMDir /r "$APPDATA\\${APP_FILENAME}"'))
      .toBeLessThan(section.indexOf('!insertmacro customUnInstall'));
    expect(macro(installer, 'customUnInstall')).toContain('!insertmacro LobsterReportUninstallAnalytics');
    const prepare = macro(analytics, 'LobsterPrepareUninstallAnalytics');
    expect(prepare).toContain('${IfNot} ${isUpdated}');
    expect(prepare).not.toContain('inetc::');
    const report = macro(analytics, 'LobsterReportUninstallAnalytics');
    expect(report).toContain('${If} ${isUpdated}');
    expect(report).not.toContain('inetc::');
  });

  test('includes uninstall contracts in the Windows packaging gate', () => {
    expect(read('scripts/verify-installer-patches.cjs')).toContain('windowsUninstallAnalytics.test.ts');
  });
});
