import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'vitest';
import Fastify from 'fastify';

import {
  type ClientIntegrityStore,
  type ClientReleaseStatus,
  PgClientIntegrityStore,
  registerClientIntegrityHook,
  type TamperAuditEntry,
} from '../api/integrity/middleware.js';
import { signAccessToken } from '../api/auth/crypto.js';

const SESSION_SECRET = 'test-session-secret-must-be-at-least-32-chars-long';

class MemoryIntegrityStore implements ClientIntegrityStore {
  public releases = new Map<string, ClientReleaseStatus>();
  public tamperLogs: TamperAuditEntry[] = [];

  addRelease(version: string, buildHash: string, asarHash: string, status: ClientReleaseStatus = 'active'): void {
    this.releases.set(`${version}:${buildHash}:${asarHash}`, status);
  }

  async findRelease(
    version: string,
    buildHash: string,
    asarHash: string,
  ): Promise<{ status: ClientReleaseStatus } | null> {
    const status = this.releases.get(`${version}:${buildHash}:${asarHash}`);
    return status ? { status } : null;
  }

  async recordTamperAttempt(entry: TamperAuditEntry): Promise<void> {
    this.tamperLogs.push(entry);
  }
}

describe('Client integrity & version enforcement', () => {
  it('rejects outdated versions with 426, logs tampered hashes with 403, and allows published releases', async () => {
    const app = Fastify();
    const store = new MemoryIntegrityStore();
    const validBuildHash = 'a'.repeat(64);
    const validAsarHash = 'b'.repeat(64);
    store.addRelease('2026.12.14', validBuildHash, validAsarHash, 'active');

    registerClientIntegrityHook(app, {
      store,
      enforce: true,
      minVersion: '2026.12.10',
      sessionSecret: SESSION_SECRET,
    });

    app.get('/v1/ping', async () => ({ ok: true }));
    app.post('/v1/billing/webhook', async () => ({ received: true }));

    // 1. Outdated client version -> 426 please update
    const oldRes = await app.inject({
      method: 'GET',
      url: '/v1/ping',
      headers: {
        'x-cactus-version': '2026.12.01',
        'x-cactus-build-hash': validBuildHash,
        'x-cactus-asar-hash': validAsarHash,
      },
    });
    assert.equal(oldRes.statusCode, 426);
    assert.equal(oldRes.json().error, 'please update');

    // 2. Tampered / unrecognized ASAR hash -> 403 + logged with account id, IP, device id
    const token = await signAccessToken(
      { sub: 'user-123', sid: 'sess-1', email: 'u@test.com', role: 'member' },
      SESSION_SECRET,
    );
    const tamperRes = await app.inject({
      method: 'GET',
      url: '/v1/ping',
      remoteAddress: '198.51.100.42',
      headers: {
        authorization: `Bearer ${token}`,
        'x-cactus-version': '2026.12.14',
        'x-cactus-build-hash': validBuildHash,
        'x-cactus-asar-hash': 'f'.repeat(64),
        'x-cactus-device-id': 'dev-abc-999',
      },
    });
    assert.equal(tamperRes.statusCode, 403);
    assert.equal(store.tamperLogs.length, 1);
    assert.equal(store.tamperLogs[0].userId, 'user-123');
    assert.equal(store.tamperLogs[0].ipAddress, '198.51.100.42');
    assert.equal(store.tamperLogs[0].deviceId, 'dev-abc-999');
    assert.equal(store.tamperLogs[0].reason, 'unrecognized_release_hash');

    // 3. Valid published release -> 200
    const okRes = await app.inject({
      method: 'GET',
      url: '/v1/ping',
      headers: {
        'x-cactus-version': '2026.12.14',
        'x-cactus-build-hash': validBuildHash,
        'x-cactus-asar-hash': validAsarHash,
        'x-cactus-device-id': 'dev-abc-999',
      },
    });
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.json().ok, true);

    // 4. Stripe webhook exempt from client headers
    const webhookRes = await app.inject({
      method: 'POST',
      url: '/v1/billing/webhook',
      payload: {},
    });
    assert.equal(webhookRes.statusCode, 200);

    // 5. PgClientIntegrityStore truncates raw IP addresses before persisting tamper logs
    const recordedParams: unknown[][] = [];
    const pgStore = new PgClientIntegrityStore({
      query: async (_sql: string, params: unknown[]) => {
        recordedParams.push(params);
        return { rows: [] };
      },
    } as unknown as import('pg').Pool);
    await pgStore.recordTamperAttempt({
      userId: 'user-123',
      ipAddress: '198.51.100.42',
      deviceId: 'dev-abc-999',
      clientVersion: '2026.12.14',
      buildHash: validBuildHash,
      asarHash: 'f'.repeat(64),
      reason: 'unrecognized_release_hash',
      path: '/v1/ping',
    });
    assert.equal(recordedParams[0][2], '198.51.100.0');

    await app.close();
  });
});
