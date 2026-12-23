const scope = 'https://www.googleapis.com/auth/';

export const GOOGLE_WORKSPACE_MCP = {
  'cactus-google-drive': {
    url: 'https://drivemcp.googleapis.com/mcp/v1',
    scopes: [scope + 'drive.readonly'],
    tools: ['search_files', 'read_file_content'],
  },
  'cactus-google-docs': {
    url: 'https://docsmcp.googleapis.com/mcp/v1',
    scopes: [scope + 'documents.readonly'],
    tools: ['read_doc'],
  },
  'cactus-google-sheets': {
    url: 'https://sheetsmcp.googleapis.com/mcp/v1',
    scopes: [scope + 'spreadsheets.readonly'],
    tools: ['get_values'],
  },
  'cactus-google-slides': {
    url: 'https://slidesmcp.googleapis.com/mcp/v1',
    scopes: [scope + 'presentations.readonly'],
    tools: ['read_presentation'],
  },
  'cactus-google-calendar': {
    url: 'https://calendarmcp.googleapis.com/mcp/v1',
    scopes: [scope + 'calendar.calendarlist.readonly', scope + 'calendar.events.readonly'],
    tools: ['list_events'],
  },
} as const;

export function lookupGoogleWorkspaceMcp(id: string | undefined) {
  return id && Object.hasOwn(GOOGLE_WORKSPACE_MCP, id)
    ? GOOGLE_WORKSPACE_MCP[id as keyof typeof GOOGLE_WORKSPACE_MCP]
    : undefined;
}
