import type { FastifyInstance } from 'fastify';
import { authenticateRequest } from '../auth/routes.js';

export interface ComposioConnectorRoutesOptions {
  sessionSecret: string;
  composioApiKey?: string;
}

const COMPOSIO_BASE_URL = 'https://backend.composio.dev/api/v3';

export const COMPOSIO_GOOGLE_TOOLKITS = [
  { slug: 'gmail', name: 'Gmail', description: 'Read, search, draft, and send Gmail messages.' },
  { slug: 'googledrive', name: 'Google Drive', description: 'Browse, search, and read files in Google Drive.' },
  { slug: 'googledocs', name: 'Google Docs', description: 'Read and create Google Docs documents.' },
  { slug: 'googlesheets', name: 'Google Sheets', description: 'Read and update Google Sheets spreadsheets.' },
  { slug: 'googleslides', name: 'Google Slides', description: 'Read and create Google Slides decks.' },
  { slug: 'googlecalendar', name: 'Google Calendar', description: 'View and manage Google Calendar events.' },
] as const;

type GoogleToolkitSlug = (typeof COMPOSIO_GOOGLE_TOOLKITS)[number]['slug'];

function isSupportedToolkit(slug: string): slug is GoogleToolkitSlug {
  return COMPOSIO_GOOGLE_TOOLKITS.some((t) => t.slug === slug);
}

async function composioFetch<T>(apiKey: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${COMPOSIO_BASE_URL}${path}`, {
    ...init,
    headers: {
      'x-api-key': apiKey,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { raw: text };
  }
  if (!res.ok) {
    const errMsg = typeof (parsed as { message?: unknown })?.message === 'string'
      ? (parsed as { message: string }).message
      : `Composio HTTP ${res.status}`;
    const err = new Error(errMsg) as Error & { statusCode?: number };
    err.statusCode = res.status;
    throw err;
  }
  return parsed as T;
}

async function ensureManagedAuthConfigId(apiKey: string, toolkit: GoogleToolkitSlug): Promise<string> {
  const listRes = await composioFetch<{ items?: Array<{ id: string; toolkit?: { slug?: string }; is_composio_managed?: boolean }> }>(
    apiKey,
    `/auth_configs?toolkit_slug=${encodeURIComponent(toolkit)}`,
  );
  const existing = listRes.items?.find((c) => c.toolkit?.slug === toolkit && c.is_composio_managed !== false)
    ?? listRes.items?.[0];
  if (existing?.id) return existing.id;

  const created = await composioFetch<{ id?: string; auth_config?: { id?: string } }>(apiKey, '/auth_configs', {
    method: 'POST',
    body: JSON.stringify({
      toolkit: { slug: toolkit },
      auth_config: {
        name: `CactusClaw ${toolkit}`,
        type: 'use_composio_managed_auth',
      },
    }),
  });
  const id = created.id ?? created.auth_config?.id;
  if (!id) throw new Error(`Failed to provision Composio auth config for ${toolkit}`);
  return id;
}

export async function registerComposioConnectorRoutes(
  app: FastifyInstance,
  opts: ComposioConnectorRoutesOptions,
): Promise<void> {
  app.get('/api/connectors/composio/toolkits', async () => {
    return {
      code: 0,
      data: {
        enabled: Boolean(opts.composioApiKey),
        toolkits: COMPOSIO_GOOGLE_TOOLKITS,
      },
    };
  });

  app.get('/api/connectors/composio/connections', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!auth) return;
    if (!opts.composioApiKey) {
      return reply.status(503).send({ code: 50301, error: 'Composio connectors not configured on server' });
    }

    const res = await composioFetch<{
      items?: Array<{
        id: string;
        status?: string;
        toolkit?: { slug?: string };
        created_at?: string;
      }>;
    }>(opts.composioApiKey, `/connected_accounts?user_ids=${encodeURIComponent(auth.sub)}`);

    return reply.send({
      code: 0,
      data: {
        connections: (res.items ?? []).map((item) => ({
          id: item.id,
          toolkit: item.toolkit?.slug ?? '',
          status: item.status ?? 'UNKNOWN',
          createdAt: item.created_at ?? null,
        })),
      },
    });
  });

  app.post('/api/connectors/composio/connect', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!auth) return;
    if (!opts.composioApiKey) {
      return reply.status(503).send({ code: 50301, error: 'Composio connectors not configured on server' });
    }

    const body = (req.body ?? {}) as { toolkit?: string; callbackUrl?: string };
    const toolkit = typeof body.toolkit === 'string' ? body.toolkit.trim().toLowerCase() : '';
    if (!isSupportedToolkit(toolkit)) {
      return reply.status(400).send({ code: 40001, error: 'Unsupported Google toolkit' });
    }

    const authConfigId = await ensureManagedAuthConfigId(opts.composioApiKey, toolkit);
    const linkRes = await composioFetch<{ redirect_url?: string; connected_account_id?: string }>(
      opts.composioApiKey,
      '/connected_accounts/link',
      {
        method: 'POST',
        body: JSON.stringify({
          auth_config_id: authConfigId,
          user_id: auth.sub,
          ...(body.callbackUrl ? { callback_url: body.callbackUrl } : {}),
        }),
      },
    );

    if (!linkRes.redirect_url) {
      return reply.status(502).send({ code: 50201, error: 'Composio did not return an OAuth redirect URL' });
    }

    return reply.send({
      code: 0,
      data: {
        toolkit,
        redirectUrl: linkRes.redirect_url,
        connectedAccountId: linkRes.connected_account_id ?? null,
      },
    });
  });

  app.post('/api/connectors/composio/execute', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!auth) return;
    if (!opts.composioApiKey) {
      return reply.status(503).send({ code: 50301, error: 'Composio connectors not configured on server' });
    }

    const body = (req.body ?? {}) as { toolSlug?: string; arguments?: Record<string, unknown> };
    const toolSlug = typeof body.toolSlug === 'string' ? body.toolSlug.trim().toUpperCase() : '';
    if (!toolSlug || !/^[A-Z0-9_]+$/.test(toolSlug)) {
      return reply.status(400).send({ code: 40002, error: 'Invalid toolSlug' });
    }

    const result = await composioFetch<unknown>(
      opts.composioApiKey,
      `/tools/execute/${encodeURIComponent(toolSlug)}`,
      {
        method: 'POST',
        body: JSON.stringify({
          user_id: auth.sub,
          arguments: body.arguments ?? {},
        }),
      },
    );

    return reply.send({ code: 0, data: result });
  });
}
