import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { sanitizeErrorMessage } from '../../shared/privacy.js';
import { authenticateRequest } from '../auth/routes.js';
import { type ModelCatalogEntry, resolvePlanPolicy } from '../proxy/plans.js';
import type { ProxyStore, QuotaSnapshot } from '../proxy/store.js';
import { trackClientPresenceFromRequest } from '../tracking/routes.js';
import type { TrackingStore } from '../tracking/store.js';
import type { AccountStore } from './store.js';

const errorTelemetrySchema = z
  .object({
    optIn: z.literal(true),
    appVersion: z.string().trim().min(1).max(64),
    platform: z.string().trim().min(1).max(64),
    errorName: z.string().trim().min(1).max(128),
    errorMessage: z.string().trim().min(1).max(1000),
  })
  .strict();

export interface AccountRouteDeps {
  store: AccountStore;
  sessionSecret: string;
  checkRedis: () => Promise<void>;
  proxyStore?: ProxyStore;
  modelCatalog?: readonly ModelCatalogEntry[];
  trackingStore?: TrackingStore;
}

export async function registerAccountRoutes(
  app: FastifyInstance,
  deps: AccountRouteDeps,
): Promise<void> {
  const catalog = deps.modelCatalog ?? [];

  async function loadUserProfileAndQuota(userId: string) {
    const profile = deps.store.getUserProfile
      ? await deps.store.getUserProfile(userId)
      : await (async () => {
          const exported = await deps.store.exportUserData(userId);
          if (!exported) return null;
          return {
            id: exported.user.id,
            email: exported.user.email,
            nickname: exported.user.name || exported.user.email.split('@')[0] || exported.user.email,
            name: exported.user.name,
            role: exported.user.role,
            plan: exported.user.plan,
            monthlySpendCapMicros: null,
            maxRequestCostMicros: null,
            creditBalanceMicros: Math.round((exported.creditBalanceCents ?? 0) * 10_000),
          };
        })();
    if (!profile) return null;

    let snapshot: QuotaSnapshot;
    if (deps.proxyStore?.getQuotaSnapshot) {
      snapshot = await deps.proxyStore.getQuotaSnapshot(userId);
    } else if (deps.proxyStore) {
      const planInfo = await deps.proxyStore.getUserPlan(userId);
      snapshot = {
        planId: planInfo.planId,
        customCapMicros: planInfo.customCapMicros,
        maxRequestCostMicros: planInfo.maxRequestCostMicros ?? null,
        monthlyUsageMicros: 0,
        activeReservedMicros: 0,
        creditBalanceMicros: planInfo.creditBalanceMicros ?? profile.creditBalanceMicros,
      };
    } else {
      const planId = profile.plan === 'pro' || profile.plan === 'team' ? profile.plan : 'free';
      snapshot = {
        planId,
        customCapMicros: profile.monthlySpendCapMicros,
        maxRequestCostMicros: profile.maxRequestCostMicros,
        monthlyUsageMicros: 0,
        activeReservedMicros: 0,
        creditBalanceMicros: profile.creditBalanceMicros,
      };
    }

    const policy = resolvePlanPolicy(snapshot.planId, catalog);
    const monthlySpendCapMicros = snapshot.customCapMicros ?? policy.monthlySpendCapMicros;
    const maxRequestCostMicros = snapshot.maxRequestCostMicros ?? policy.maxRequestCostMicros;
    const effectiveBudgetMicros = Math.max(0, monthlySpendCapMicros + snapshot.creditBalanceMicros);
    const remainingMicros = Math.max(
      0,
      effectiveBudgetMicros - snapshot.monthlyUsageMicros - snapshot.activeReservedMicros,
    );
    const subscriptionStatus = snapshot.planId === 'pro' || snapshot.planId === 'team' ? 'active' : 'free';
    const hasPaidCredits = snapshot.planId !== 'free' || snapshot.creditBalanceMicros > 0;
    const planLabel = snapshot.planId === 'team' ? 'Team' : snapshot.planId === 'pro' ? 'Pro' : 'Free';
    const fiveHourLimitMicros = Math.max(0, policy.fiveHourCapMicros + Math.max(0, snapshot.creditBalanceMicros));
    const weeklyLimitMicros = Math.max(0, policy.weeklyCapMicros + Math.max(0, snapshot.creditBalanceMicros));
    const used5hMicros = snapshot.usage5hMicros ?? 0;
    const used7dMicros = snapshot.usage7dMicros ?? 0;
    const calcRemainingPct = (used: number, limit: number) =>
      limit <= 0 ? 0 : Math.max(0, Math.min(100, Math.round(((limit - used) / limit) * 100)));

    return {
      user: {
        id: profile.id,
        email: profile.email,
        nickname: profile.nickname,
        name: profile.name,
        role: profile.role,
        plan: snapshot.planId,
        subscriptionStatus,
        creditBalanceMicros: snapshot.creditBalanceMicros,
      },
      quota: {
        plan: snapshot.planId,
        planId: snapshot.planId,
        planName: planLabel,
        status: 'active',
        subscriptionStatus,
        monthlySpendCapMicros,
        maxRequestCostMicros,
        usedMicros: snapshot.monthlyUsageMicros,
        activeReservedMicros: snapshot.activeReservedMicros,
        creditBalanceMicros: snapshot.creditBalanceMicros,
        remainingMicros,
        creditsLimit: effectiveBudgetMicros,
        creditsUsed: snapshot.monthlyUsageMicros,
        creditsRemaining: remainingMicros,
        hasPaidCredits,
        mediaGenerationEntitled: hasPaidCredits,
        shareEntitled: snapshot.planId !== 'free',
        deploymentEntitled: snapshot.planId !== 'free',
        quotaWindows: {
          fiveHour: {
            usedMicros: used5hMicros,
            limitMicros: fiveHourLimitMicros,
            remainingPercent: calcRemainingPct(used5hMicros, fiveHourLimitMicros),
            resetsAt: snapshot.reset5hAt ?? null,
          },
          weekly: {
            usedMicros: used7dMicros,
            limitMicros: weeklyLimitMicros,
            remainingPercent: calcRemainingPct(used7dMicros, weeklyLimitMicros),
            resetsAt: snapshot.reset7dAt ?? null,
          },
        },
      },
    };
  }

  app.get('/api/user/profile', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;
    await trackClientPresenceFromRequest(deps.trackingStore, req, auth.sub);
    const summary = await loadUserProfileAndQuota(auth.sub);
    if (!summary) {
      return reply.status(404).send({ code: 40401, error: 'Account not found' });
    }
    return reply.send({ code: 0, data: summary.user });
  });

  app.get('/api/user/quota', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;
    const summary = await loadUserProfileAndQuota(auth.sub);
    if (!summary) {
      return reply.status(404).send({ code: 40401, error: 'Account not found' });
    }
    return reply.send({ code: 0, data: summary.quota });
  });

  app.get('/api/user/profile-summary', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;
    const summary = await loadUserProfileAndQuota(auth.sub);
    if (!summary) {
      return reply.status(404).send({ code: 40401, error: 'Account not found' });
    }
    return reply.send({ code: 0, data: summary });
  });

  app.get('/api/models/available', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;
    const summary = await loadUserProfileAndQuota(auth.sub);
    const planId = summary?.quota.planId ?? 'free';
    const policy = resolvePlanPolicy(planId, catalog);
    const models = catalog
      .filter((entry) => entry.enabled !== false)
      .map((entry) => {
        const accessible = policy.allowedModels.has(entry.id);
        return {
          modelId: entry.id,
          modelName: entry.displayName ?? entry.id,
          provider: entry.provider,
          apiFormat: entry.apiFormat ?? (entry.provider === 'anthropic' ? 'anthropic' : 'openai'),
          supportsToolCalling: true,
          agenticReady: true,
          ...(entry.contextWindow ? { contextWindow: entry.contextWindow } : {}),
          ...(entry.maxTokens ? { maxTokens: entry.maxTokens } : {}),
          inputMicrosPer1M: entry.inputMicrosPer1M,
          outputMicrosPer1M: entry.outputMicrosPer1M,
          accessible,
          ...(accessible ? {} : { restrictionHint: `Requires plan: ${entry.plans.join(', ')}` }),
        };
      });
    return reply.send({ code: 0, data: models });
  });

  app.get('/api/models/pricing-catalog', async (_req, reply) => {
    const textModels = catalog
      .filter((entry) => entry.enabled !== false)
      .map((entry) => ({
        id: entry.id,
        displayName: entry.displayName ?? entry.id,
        provider: entry.provider,
        inputMicrosPer1M: entry.inputMicrosPer1M,
        outputMicrosPer1M: entry.outputMicrosPer1M,
        plans: [...entry.plans],
      }));
    return reply.send({
      code: 0,
      data: {
        textModels,
        imageModels: [],
        videoModels: [],
      },
    });
  });
  const handleStatus = async (_req: FastifyRequest, reply: FastifyReply) => {
    let dbOk = false;
    let redisOk = false;

    try {
      dbOk = await deps.store.checkDatabase();
    } catch {
      dbOk = false;
    }

    try {
      await deps.checkRedis();
      redisOk = true;
    } catch {
      redisOk = false;
    }

    const healthy = dbOk && redisOk;
    return reply.status(healthy ? 200 : 503).send({
      status: healthy ? 'operational' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        database: dbOk ? 'ok' : 'down',
        redis: redisOk ? 'ok' : 'down',
      },
    });
  };
  app.get('/status', handleStatus);
  app.get('/v1/status', handleStatus);

  app.get('/v1/public/releases', async (_req, reply) => {
    const releases = deps.store.listPublicReleases ? await deps.store.listPublicReleases() : [];
    return reply.send({ releases });
  });

  app.get('/v1/public/updates/check', async (req, reply) => {
    const releases = deps.store.listPublicReleases ? await deps.store.listPublicReleases() : [];
    const query = req.query as { platform?: string; arch?: string } | undefined;
    const requestedPlatform = typeof query?.platform === 'string' ? query.platform.trim().toLowerCase() : '';
    const requestedArch = typeof query?.arch === 'string' ? query.arch.trim().toLowerCase() : '';

    const compareVersions = (left: string, right: string): number => {
      const parts = (v: string) =>
        v.split('.').map((p) => {
          const m = p.trim().match(/^\d+/);
          return m ? Number.parseInt(m[0], 10) : 0;
        });
      const a = parts(left);
      const b = parts(right);
      for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0) ? 1 : -1;
      }
      return 0;
    };

    const pickBest = (platforms: readonly string[]) => {
      const matching = releases.filter((r) => platforms.includes(r.platform.toLowerCase()) && r.downloadUrl);
      if (matching.length === 0) return undefined;
      return [...matching].sort((a, b) => compareVersions(b.version, a.version))[0];
    };

    const winRelease = pickBest(['win32', 'windows', 'all']);
    const macArmRelease = pickBest(['darwin-arm64', 'macos-arm64', 'darwin', 'macos', 'all']);
    const macIntelRelease = pickBest(['darwin-x64', 'macos-intel', 'darwin', 'macos', 'all']);

    let primary = winRelease || macArmRelease || macIntelRelease;
    if (requestedPlatform === 'darwin') {
      primary = (requestedArch === 'x64' ? macIntelRelease : macArmRelease) || primary;
    } else if (requestedPlatform === 'win32') {
      primary = winRelease || primary;
    }

    if (!primary) {
      return reply.send({ code: 0, data: { value: { version: '' } } });
    }

    const noteLines = (primary.releaseNotes || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    return reply.send({
      code: 0,
      data: {
        value: {
          version: primary.version,
          date: primary.createdAt,
          changeLog: {
            en: {
              title: `What's new in v${primary.version}`,
              content: noteLines.length > 0 ? noteLines : [`CactusClaw v${primary.version} is ready to install.`],
            },
          },
          ...(winRelease ? { windowsX64: { url: winRelease.downloadUrl } } : {}),
          ...(macArmRelease ? { macArm: { url: macArmRelease.downloadUrl } } : {}),
          ...(macIntelRelease ? { macIntel: { url: macIntelRelease.downloadUrl } } : {}),
        },
      },
    });
  });

  app.get('/api/client-updates/check', async (req, reply) => {
    const releases = deps.store.listPublicReleases ? await deps.store.listPublicReleases() : [];
    const query = req.query as { version?: string; platform?: string } | undefined;
    const currentVersion = typeof query?.version === 'string' ? query.version.trim() : '';
    const requestedPlatform = typeof query?.platform === 'string' ? query.platform.trim().toLowerCase() : 'win32';

    const compareVersions = (left: string, right: string): number => {
      const parts = (v: string) =>
        v.split('.').map((p) => {
          const m = p.trim().match(/^\d+/);
          return m ? Number.parseInt(m[0], 10) : 0;
        });
      const a = parts(left);
      const b = parts(right);
      for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0) ? 1 : -1;
      }
      return 0;
    };

    const allowedPlatforms = requestedPlatform === 'darwin'
      ? ['darwin', 'macos', 'macos-arm64', 'macos-intel', 'all']
      : ['win32', 'windows', 'all'];
    const requiredExt = requestedPlatform === 'darwin' ? '.dmg' : '.exe';

    const candidates = releases
      .filter((r) => {
        if (!allowedPlatforms.includes(r.platform.toLowerCase())) return false;
        if (!/^\d+(\.\d+)*$/.test(r.version)) return false;
        if (currentVersion && compareVersions(r.version, currentVersion) <= 0) return false;
        try {
          const u = new URL(r.downloadUrl);
          return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.hash
            && u.pathname.toLowerCase().endsWith(requiredExt);
        } catch {
          return false;
        }
      })
      .sort((a, b) => compareVersions(b.version, a.version));

    const best = candidates[0];
    if (!best) {
      return reply.send({ code: 0, data: { updateAvailable: false } });
    }

    const noteLines = (best.releaseNotes || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const entry = {
      title: `What's new in v${best.version}`,
      content: noteLines.length > 0 ? noteLines : [`CactusClaw v${best.version} is ready to install.`],
    };
    const rolloutId = `rel-${best.version.replace(/[^a-zA-Z0-9._-]/g, '-')}`.slice(0, 64);

    return reply.send({
      code: 0,
      data: {
        updateAvailable: true,
        channel: 'gray',
        rolloutId,
        policyRevision: 1,
        release: {
          version: best.version,
          date: best.createdAt,
          url: best.downloadUrl,
          changeLog: {
            en: entry,
            ch: entry,
          },
        },
      },
    });
  });

  app.get('/api/library/cloud-items', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;

    return reply.send({
      code: 0,
      data: {
        list: [],
        hasMore: false,
        nextCursor: null,
        serverNow: Date.now(),
        recoveryPending: false,
        counts: { sharedFile: 0, deployedSite: 0 },
        sharedStatusCounts: { all: 0, live: 0, disabled: 0 },
      },
    });
  });

  app.get('/v1/account/export', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;

    const exported = await deps.store.exportUserData(auth.sub);
    if (!exported) {
      return reply.status(404).send({ error: 'Account not found' });
    }

    return reply.send(exported);
  });

  app.delete('/v1/account', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;

    const deleted = await deps.store.deleteUserAccount(auth.sub);
    if (!deleted) {
      return reply.status(404).send({ error: 'Account not found' });
    }

    return reply.send({ deleted: true });
  });

  app.post('/v1/telemetry/error', async (req, reply) => {
    const parsed = errorTelemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Invalid telemetry payload',
        details: parsed.error.flatten(),
      });
    }

    let userId: string | null = null;
    if (req.headers.authorization) {
      const auth = await authenticateRequest(req, reply, deps.sessionSecret);
      if (!auth) return;
      userId = auth.sub;
    }

    await trackClientPresenceFromRequest(deps.trackingStore, req, userId);

    const sanitizedMessage = sanitizeErrorMessage(parsed.data.errorMessage, 1000);
    const result = await deps.store.recordErrorReport({
      userId,
      appVersion: parsed.data.appVersion,
      platform: parsed.data.platform,
      errorName: parsed.data.errorName,
      errorMessage: sanitizedMessage,
    });

    return reply.status(201).send({ recorded: true, id: result.id });
  });
}
