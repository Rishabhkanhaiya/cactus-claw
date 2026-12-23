/**
 * MCP management tabs.
 *
 * Custom servers are not a separate place: a hand-configured server is
 * installed just like one from the marketplace, so it lives in Installed and
 * "add" is a toolbar action rather than a tab.
 */
export const McpTab = {
  BuiltIn: 'built-in',
  Installed: 'installed',
  Marketplace: 'marketplace',
} as const;
export type McpTab = typeof McpTab[keyof typeof McpTab];

/** Marketplace leads, as on the Skills and Kits pages: browsing comes first. */
export const MCP_TAB_ORDER: readonly McpTab[] = [McpTab.Marketplace, McpTab.BuiltIn, McpTab.Installed];

export const MCP_TAB_LABEL_KEYS: Record<McpTab, string> = {
  [McpTab.BuiltIn]: 'mcpCactusCatalog',
  [McpTab.Installed]: 'mcpInstalled',
  [McpTab.Marketplace]: 'mcpMarketplace',
};
