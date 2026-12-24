import { authService } from './auth';

export interface ComposioToolkit {
  slug: string;
  name: string;
  description: string;
}

export interface ComposioConnection {
  id: string;
  toolkit: string;
  status: string;
  createdAt: string | null;
}

const DEFAULT_API_BASE = 'https://vibeguard.treliotech.com';

function getApiBase(): string {
  const fromWin = (window as unknown as { __CACTUS_SERVER_BASE_URL__?: string }).__CACTUS_SERVER_BASE_URL__;
  return (fromWin || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
}

async function getBearer(): Promise<string> {
  const token = await authService.getAccessToken();
  if (!token) {
    throw new Error('Please sign in to your CactusClaw account to connect Google Workspace.');
  }
  return token;
}

export async function fetchComposioToolkits(): Promise<{ enabled: boolean; toolkits: ComposioToolkit[] }> {
  const res = await fetch(`${getApiBase()}/api/connectors/composio/toolkits`);
  const json = (await res.json()) as { code?: number; data?: { enabled: boolean; toolkits: ComposioToolkit[] } };
  if (!res.ok || json.code !== 0 || !json.data) {
    throw new Error('Failed to load Google Workspace connectors');
  }
  return json.data;
}

export async function fetchComposioConnections(): Promise<ComposioConnection[]> {
  const token = await authService.getAccessToken();
  if (!token) return [];
  const res = await fetch(`${getApiBase()}/api/connectors/composio/connections`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { code?: number; data?: { connections: ComposioConnection[] } };
  return json.data?.connections ?? [];
}

export async function startComposioConnect(toolkit: string): Promise<{ redirectUrl: string; connectedAccountId: string | null }> {
  const token = await getBearer();
  const res = await fetch(`${getApiBase()}/api/connectors/composio/connect`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ toolkit }),
  });
  const json = (await res.json()) as {
    code?: number;
    error?: string;
    data?: { redirectUrl?: string; connectedAccountId?: string | null };
  };
  if (!res.ok || json.code !== 0 || !json.data?.redirectUrl) {
    throw new Error(json.error || `Failed to start Google connection (${res.status})`);
  }
  return {
    redirectUrl: json.data.redirectUrl,
    connectedAccountId: json.data.connectedAccountId ?? null,
  };
}
