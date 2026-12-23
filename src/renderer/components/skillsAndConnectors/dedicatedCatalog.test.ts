import { existsSync } from 'node:fs';
import path from 'node:path';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Provider } from 'react-redux';
import { describe, expect, test } from 'vitest';

import { AgentBrowserMcpServerName } from '../../../shared/browserWebAccess/constants';
import { OFFICE_EDITORS } from '../../../shared/office/editors';
import { cactusMarketplaceRegistry, googleWorkspacePilotRegistry } from '../../data/cactusMarketplace';
import { i18nService } from '../../services/i18n';
import { buildOneClickRegistryInstallData, buildRegistryRemoteServerData, hasMarketplaceTools } from '../../services/mcpMarketplaceInstall';
import { store } from '../../store';
import KitsManager from '../kits/KitsManager';
import { STARTER_KITS } from '../kits/starterKits';
import { BUILT_IN_CONNECTORS } from '../mcp/builtInConnectors';
import McpManager from '../mcp/McpManager';
import SkillsManager from '../skills/SkillsManager';

describe('CactusClaw catalog', () => {
  test('ships local provider artwork for every marketplace card', () => {
    for (const entry of [...cactusMarketplaceRegistry, ...googleWorkspacePilotRegistry]) {
      expect(entry.icon).toMatch(/^connector-icons\//);
      expect(existsSync(path.join(process.cwd(), 'public', entry.icon!))).toBe(true);
    }
  });

  test('keeps the five Google test connectors out of the release catalog', () => {
    expect(googleWorkspacePilotRegistry).toHaveLength(5);
    for (const entry of googleWorkspacePilotRegistry) {
      expect(cactusMarketplaceRegistry.some(release => release.id === entry.id)).toBe(false);
      expect(entry.connector?.auth).toBe('oauth');
      expect(entry.connector?.allowedTools?.length).toBeGreaterThan(0);
    }
  });

  test('lists only the four connectors supplied by the desktop', () => {
    expect(BUILT_IN_CONNECTORS.map(connector => connector.id).sort()).toEqual(
      [...OFFICE_EDITORS.map(editor => editor.agent.serverName), AgentBrowserMcpServerName].sort(),
    );
  });

  test.each(STARTER_KITS)('$id uses a shipped skill', ({ skillId }) => {
    expect(existsSync(path.join(process.cwd(), 'SKILLs', skillId, 'SKILL.md'))).toBe(true);
  });

  test('ships 16 distinct HTTPS connectors with explicit read-only tool lists', () => {
    expect(cactusMarketplaceRegistry).toHaveLength(16);
    expect(new Set(cactusMarketplaceRegistry.map(entry => entry.id)).size).toBe(16);
    for (const entry of cactusMarketplaceRegistry) {
      expect(entry.transportType).toBe('http');
      expect(new URL(entry.connector!.url!).protocol).toBe('https:');
      expect(entry.connector?.allowedTools?.length).toBeGreaterThan(0);
      expect(entry.connector?.allowedTools?.every(tool => !tool.includes('*'))).toBe(true);
      expect(hasMarketplaceTools(entry, [{ name: 'unlisted_write_tool', estimatedTokens: 10 }])).toBe(false);
    }
  });

  test('keeps account credentials out of the catalog and applies the read-only defaults', () => {
    const github = cactusMarketplaceRegistry.find(entry => entry.name === 'GitHub Issues')!;
    expect(buildRegistryRemoteServerData(github, {}).ok).toBe(false);
    expect(buildRegistryRemoteServerData(github, { API_KEY: 'fixture-key' })).toMatchObject({
      ok: true,
      data: { headers: { Authorization: 'Bearer fixture-key' } },
    });
    const linear = cactusMarketplaceRegistry.find(entry => entry.name === 'Linear')!;
    const install = buildOneClickRegistryInstallData(linear, { name: 'Linear', description: 'Issues' });
    expect(install).toMatchObject({
      ok: true,
      data: {
        auth: 'oauth',
        headers: {},
        url: 'https://mcp.linear.app/mcp/readonly',
        toolFilter: { include: expect.arrayContaining(['get_issue']) },
      },
    });
  });

  test('renders the dedicated release tabs and starter kit controls', () => {
    const language = i18nService.getLanguage();
    i18nService.setLanguage('en', { persist: false });
    try {
      const render = (children: ReturnType<typeof createElement>) =>
        renderToStaticMarkup(createElement(Provider, { store, children }));
      const connectors = render(createElement(McpManager));
      for (const connector of cactusMarketplaceRegistry) expect(connectors).toContain(connector.name.replaceAll('&', '&amp;'));
      expect(connectors).toContain('Built into CactusClaw');
      expect(connectors).toContain('Add custom connector');
      expect(connectors).not.toContain('NetEase Mail');
      expect(connectors).toContain('Marketplace');

      const skills = render(createElement(SkillsManager));
      expect(skills).toContain('Built-in');
      expect(skills).not.toContain('Marketplace');

      const kits = render(createElement(KitsManager, { onUseStarterKit: () => undefined }));
      for (const kit of STARTER_KITS) expect(kits).toContain(i18nService.t(kit.nameKey));
      expect(kits).toContain('Open draft');
    } finally {
      i18nService.setLanguage(language, { persist: false });
    }
  });
});
