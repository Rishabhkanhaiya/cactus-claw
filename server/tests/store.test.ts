import { createHash } from 'node:crypto';

import Fastify from 'fastify';
import { describe, expect, test } from 'vitest';

import { registerStoreRoutes } from '../api/store/routes.js';
import { parseExpertCatalog, parseExpertStoreManifest } from '../../src/shared/agent/expertCatalogValidation.js';
import { parseImageCreationCatalog } from '../../src/shared/imageCreation/constants.js';
import { parsePptCatalog } from '../../src/shared/pptCreation/constants.js';

describe('CactusClaw Store & Examples routes', () => {
  test('serves valid Expert Plaza, Skills, Kits, MCP, Image Examples, and PPT Examples', async () => {
    const app = Fastify();
    await registerStoreRoutes(app, { publicWebOrigin: 'https://vibeguard.treliotech.com' });

    const manifestRes = await app.inject({ method: 'GET', url: '/v1/store/experts/manifest.json' });
    expect(manifestRes.statusCode).toBe(200);
    expect(manifestRes.json().code).toBe(0);
    const manifest = parseExpertStoreManifest(manifestRes.json().data.value);

    const catalogRes = await app.inject({ method: 'GET', url: '/v1/store/experts/catalog.json' });
    expect(catalogRes.statusCode).toBe(200);
    const actualSha256 = createHash('sha256').update(catalogRes.body, 'utf8').digest('hex');
    expect(actualSha256).toBe(manifest.sha256);
    const catalog = parseExpertCatalog(catalogRes.json());
    expect(catalog.experts.length).toBeGreaterThanOrEqual(5);

    const skillsRes = await app.inject({ method: 'GET', url: '/v1/store/skills/catalog.json' });
    expect(skillsRes.statusCode).toBe(200);
    expect(skillsRes.json().data.value.marketplace.length).toBeGreaterThanOrEqual(5);

    const kitsRes = await app.inject({ method: 'GET', url: '/v1/store/kits/catalog.json' });
    expect(kitsRes.statusCode).toBe(200);
    expect(kitsRes.json().data.value.kits.length).toBeGreaterThanOrEqual(2);

    const kitZipRes = await app.inject({ method: 'GET', url: '/v1/store/kits/office-productivity-kit.zip' });
    expect(kitZipRes.statusCode).toBe(200);
    expect(kitZipRes.rawPayload.subarray(0, 2).toString('utf8')).toBe('PK');

    const mcpRes = await app.inject({ method: 'GET', url: '/v1/store/mcp/catalog.json' });
    expect(mcpRes.statusCode).toBe(200);
    expect(mcpRes.json().data.value.servers.length).toBeGreaterThanOrEqual(4);

    const imgRes = await app.inject({ method: 'GET', url: '/v1/store/examples/image.json' });
    expect(imgRes.statusCode).toBe(200);
    expect(imgRes.json().code).toBe(0);
    const imgCatalog = parseImageCreationCatalog(imgRes.json().data.value);
    expect(imgCatalog.enabled).toBe(true);
    expect(imgCatalog.examples.length).toBeGreaterThanOrEqual(1);

    const pptRes = await app.inject({ method: 'GET', url: '/v1/store/examples/ppt.json' });
    expect(pptRes.statusCode).toBe(200);
    expect(pptRes.json().code).toBe(0);
    const pptCatalog = parsePptCatalog(pptRes.json().data.value);
    expect(pptCatalog.enabled).toBe(true);
    expect(pptCatalog.examples.length).toBeGreaterThanOrEqual(1);

    await app.close();
  });
});
