'use strict';

const readline = require('node:readline');

const serverBaseUrl = (process.env.CACTUS_SERVER_BASE_URL || 'https://vibeguard.treliotech.com').trim().replace(/\/+$/, '');
const accessToken = (process.env.CACTUS_ACCESS_TOKEN || '').trim();

function writeResponse(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function apiGet(path) {
  const res = await fetch(`${serverBaseUrl}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.error || `HTTP ${res.status}`);
  }
  return json;
}

async function apiPost(path, body) {
  const res = await fetch(`${serverBaseUrl}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.error || `HTTP ${res.status}`);
  }
  return json;
}

const META_TOOLS = [
  {
    name: 'composio_list_connections',
    description: 'List the signed-in user\'s connected external workspace accounts (Gmail, Google Drive, Docs, Sheets, Slides, Calendar, Slack, Outlook, Teams, HubSpot, Salesforce, Jira, Asana, Dropbox, Zoom, Stripe, Airtable, Zendesk, QuickBooks).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'composio_execute_tool',
    description: 'Execute a Composio connector tool by its exact toolSlug (e.g. GMAIL_FETCH_EMAILS, SLACK_LIST_ALL_CHANNELS) with arguments.',
    inputSchema: {
      type: 'object',
      properties: {
        toolSlug: { type: 'string', description: 'Exact Composio tool slug in UPPER_SNAKE_CASE.' },
        arguments: { type: 'object', description: 'Tool arguments object.' },
      },
      required: ['toolSlug'],
    },
  },
];

async function listTools() {
  if (!accessToken) {
    return META_TOOLS;
  }
  try {
    const res = await apiGet('/api/connectors/composio/tools');
    const dynamicTools = Array.isArray(res?.data?.tools)
      ? res.data.tools.map((t) => ({
          name: String(t.slug),
          description: `[${t.toolkit}] ${t.description || t.name || t.slug}`,
          inputSchema: t.inputSchema && typeof t.inputSchema === 'object'
            ? t.inputSchema
            : { type: 'object', properties: {} },
        }))
      : [];
    return [...META_TOOLS, ...dynamicTools];
  } catch {
    return META_TOOLS;
  }
}

async function callTool(name, args) {
  if (!accessToken) {
    return {
      isError: true,
      content: [{ type: 'text', text: 'User is not signed in to CactusClaw. Please sign in and connect the workspace in Connectors.' }],
    };
  }
  try {
    if (name === 'composio_list_connections') {
      const res = await apiGet('/api/connectors/composio/connections');
      return {
        content: [{ type: 'text', text: JSON.stringify(res?.data ?? res, null, 2) }],
      };
    }
    const toolSlug = name === 'composio_execute_tool' ? String(args?.toolSlug || '').trim().toUpperCase() : name;
    const toolArgs = name === 'composio_execute_tool' ? (args?.arguments || {}) : (args || {});
    const res = await apiPost('/api/connectors/composio/execute', {
      toolSlug,
      arguments: toolArgs,
    });
    return {
      content: [{ type: 'text', text: JSON.stringify(res?.data ?? res, null, 2) }],
    };
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
    };
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (id === undefined || id === null) return;

  if (method === 'initialize') {
    writeResponse({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'cactus-composio-connectors', version: '1.0.0' },
      },
    });
    return;
  }

  if (method === 'tools/list') {
    const tools = await listTools();
    writeResponse({ jsonrpc: '2.0', id, result: { tools } });
    return;
  }

  if (method === 'tools/call') {
    const result = await callTool(params?.name, params?.arguments);
    writeResponse({ jsonrpc: '2.0', id, result });
    return;
  }

  writeResponse({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
});
