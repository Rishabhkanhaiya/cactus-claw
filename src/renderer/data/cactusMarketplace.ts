import { McpAuthMode } from '../../shared/mcp/auth';
import { GOOGLE_WORKSPACE_MCP } from '../../shared/mcp/googleWorkspace';
import { type McpMarketplaceConnector } from '../../shared/mcp/marketplace';
import { convertMarketplaceToRegistry } from '../services/mcpMarketplaceInstall';
import type { McpCategory, McpMarketplaceServer } from '../types/mcp';

const brandArtwork: Record<string, string> = {
  notion: 'connector-icons/notion-oauth.png',
  'github-issues': 'connector-icons/connector-github.png',
  linear: 'connector-icons/marketplace/linear.png',
  atlassian: 'connector-icons/marketplace/atlassian.ico',
  exa: 'connector-icons/marketplace/exa.png',
  tavily: 'connector-icons/marketplace/tavily.png',
  'microsoft-learn': 'connector-icons/marketplace/microsoft-learn.ico',
  'aws-knowledge': 'connector-icons/marketplace/aws-knowledge.png',
  'openai-docs': 'connector-icons/marketplace/openai-docs.ico',
  'cloudflare-docs': 'connector-icons/marketplace/cloudflare-docs.png',
  context7: 'connector-icons/marketplace/context7.png',
  'astro-docs': 'connector-icons/marketplace/astro-docs.svg',
  'svelte-docs': 'connector-icons/marketplace/svelte-docs.png',
  'nuxt-docs': 'connector-icons/marketplace/nuxt-docs.png',
  'langchain-docs': 'connector-icons/marketplace/langchain-docs.png',
  'mintlify-docs': 'connector-icons/marketplace/mintlify-docs.ico',
  'google-drive': 'connector-icons/marketplace/google-drive.svg',
  'google-docs': 'connector-icons/marketplace/google-docs.svg',
  'google-sheets': 'connector-icons/marketplace/google-sheets.svg',
  'google-slides': 'connector-icons/marketplace/google-slides.svg',
  'google-calendar': 'connector-icons/marketplace/google-calendar.svg',
};

function connector(
  id: string,
  name: string,
  category: McpCategory,
  description: [english: string, chinese: string],
  url: string,
  allowedTools: string[],
  example: [english: string, chinese: string],
  auth?: Pick<McpMarketplaceConnector, 'auth' | 'tokenAuth' | 'tokenSchema'>,
): McpMarketplaceServer {
  return {
    id: 'cactus-' + id,
    name,
    icon: brandArtwork[id],
    category,
    description_en: description[0],
    description_zh: description[1],
    transportType: 'http',
    url,
    allowedTools,
    examples_en: [example[0]],
    examples_zh: [example[1]],
    ...auth,
  };
}

function bearerKey(docUrl: string, description_en: string, description: string): Pick<McpMarketplaceConnector, 'tokenSchema' | 'tokenAuth'> {
  return {
    tokenSchema: {
      docUrl,
      fields: [{ key: 'API_KEY', label: 'API 密钥', label_en: 'API key', type: 'password', required: true, description, description_en }],
    },
    tokenAuth: { headers: { Authorization: { field: 'API_KEY', prefix: 'Bearer ' } } },
  };
}

export const cactusMarketplaceRegistry = convertMarketplaceToRegistry([
  connector('notion', 'Notion', 'productivity',
    ['Find and read pages you can access in your Notion workspace.', '查找并读取你有权限访问的 Notion 工作区页面。'],
    'https://mcp.notion.com/mcp', ['notion-search', 'notion-fetch'],
    ['Find the latest project brief and summarize its decisions with page links.', '查找最新项目简报，总结其中的决定并附上页面链接。'],
    { auth: McpAuthMode.OAuth }),
  connector('github-issues', 'GitHub Issues', 'developer',
    ['Read issues in repositories covered by your GitHub token.', '读取 GitHub 令牌授权仓库中的议题。'],
    'https://api.githubcopilot.com/mcp/x/issues/readonly', ['issue_read', 'list_issues', 'search_issues'],
    ['Summarize open issues in a repository I name and include links.', '总结我指定仓库中的未解决议题并附上链接。'],
    bearerKey('https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens',
      'Use a fine-grained GitHub token scoped to selected repositories with Issues read access.',
      '使用仅限所选仓库且具有议题读取权限的 GitHub 细粒度令牌。')),
  connector('linear', 'Linear', 'productivity',
    ['Search issues, comments, and project status in an authorized Linear workspace.', '在已授权的 Linear 工作区中搜索议题、评论和项目状态。'],
    'https://mcp.linear.app/mcp/readonly', ['list_issues', 'get_issue', 'list_comments', 'list_projects', 'get_project', 'list_teams', 'list_cycles', 'list_issue_statuses'],
    ['Summarize open issues for a Linear project I name and cite issue links.', '总结我指定的 Linear 项目中的未解决议题并附上链接。'],
    { auth: McpAuthMode.OAuth }),
  connector('atlassian', 'Atlassian Jira & Confluence', 'productivity',
    ['Search Jira issues and Confluence content with an approved Atlassian service account.', '使用已获批准的 Atlassian 服务账户搜索 Jira 议题和 Confluence 内容。'],
    'https://mcp.atlassian.com/v2/mcp?tools=all', ['getJiraIssue', 'searchJiraIssuesUsingJql', 'searchConfluence'],
    ['Find open issues in the Jira project I name or search a Confluence space for a project brief.', '查找我指定 Jira 项目中的未解决议题，或在 Confluence 空间中搜索项目简报。'],
    bearerKey('https://support.atlassian.com/atlassian-ai-gateway/docs/configure-authentication-via-api-token/',
      'Use an admin-approved Atlassian service-account API key with read:me, read:account, and only the Jira or Confluence read and search permissions you need.',
      '使用管理员批准的 Atlassian 服务账户 API 密钥，授予 read:me、read:account 和所需的 Jira 或 Confluence 读取与搜索权限。')),
  connector('exa', 'Exa Web Search', 'search',
    ['Find public pages and sources for web research.', '为网络研究查找公开网页和来源。'],
    'https://mcp.exa.ai/mcp?tools=web_search_exa', ['web_search_exa'],
    ['Find three reliable sources on remote work trends and cite each one.', '查找三个有关远程办公趋势的可靠来源并逐一引用。']),
  connector('tavily', 'Tavily Search', 'search',
    ['Search the public web with your own Tavily account.', '使用你自己的 Tavily 账户搜索公开网页。'],
    'https://mcp.tavily.com/mcp/', ['tavily_search', 'tavily-search'],
    ['Find recent public reports about battery recycling and link to the originals.', '查找近期有关电池回收的公开报告并链接到原文。'],
    bearerKey('https://docs.tavily.com/documentation/integrations/cursor',
      'Enter an API key from your Tavily account. Requests use your Tavily allowance.',
      '输入 Tavily 账户的 API 密钥。请求会使用该账户的额度。')),
  connector('microsoft-learn', 'Microsoft Learn', 'developer',
    ['Search official Microsoft guides and code samples.', '搜索微软官方指南和代码示例。'],
    'https://learn.microsoft.com/api/mcp', ['microsoft_docs_search', 'microsoft_docs_fetch', 'microsoft_code_sample_search'],
    ['Find the official explanation of Power Query merge types.', '查找 Power Query 合并类型的官方说明。']),
  connector('aws-knowledge', 'AWS Knowledge', 'developer',
    ['Look up AWS documentation, regions, and service availability.', '查阅 AWS 文档、区域和服务可用性。'],
    'https://knowledge-mcp.global.api.aws', ['aws___search_documentation', 'aws___read_documentation', 'aws___list_regions', 'aws___get_regional_availability'],
    ['Find the AWS guide to Amazon S3 lifecycle transitions.', '查找 Amazon S3 生命周期转换的 AWS 指南。']),
  connector('openai-docs', 'OpenAI Docs', 'developer',
    ['Search official OpenAI API guides and reference pages.', '搜索 OpenAI 官方 API 指南和参考页面。'],
    'https://developers.openai.com/mcp', ['search_openai_docs', 'fetch_openai_doc', 'list_openai_docs', 'list_api_endpoints'],
    ['Find the current guide to structured outputs and include the source link.', '查找当前的结构化输出指南并附上来源链接。']),
  connector('cloudflare-docs', 'Cloudflare Docs', 'developer',
    ['Search official Cloudflare documentation for DNS, Workers, and other products.', '搜索有关 DNS、Workers 等产品的 Cloudflare 官方文档。'],
    'https://docs.mcp.cloudflare.com/mcp', ['search_cloudflare_documentation'],
    ['Find the official guide to cache configuration on Cloudflare.', '查找 Cloudflare 缓存配置的官方指南。']),
  connector('context7', 'Context7', 'developer',
    ['Look up documentation for public software libraries.', '查阅公开软件库的文档。'],
    'https://mcp.context7.com/mcp', ['resolve-library-id', 'query-docs'],
    ['Look up the React documentation for useEffect and link to the relevant page.', '查阅 React 的 useEffect 文档并附上相关页面链接。']),
  connector('astro-docs', 'Astro Docs', 'developer',
    ['Search Astro’s official documentation and guides.', '搜索 Astro 官方文档和指南。'],
    'https://mcp.docs.astro.build/mcp', ['search_astro_docs'],
    ['Find the official Astro content collections guide.', '查找 Astro 内容集合的官方指南。']),
  connector('svelte-docs', 'Svelte Docs', 'developer',
    ['Read official Svelte and SvelteKit documentation.', '读取 Svelte 和 SvelteKit 官方文档。'],
    'https://mcp.svelte.dev/mcp', ['list-sections', 'get-documentation'],
    ['Find the official Svelte guide to reactive state.', '查找 Svelte 响应式状态的官方指南。']),
  connector('nuxt-docs', 'Nuxt Docs', 'developer',
    ['Search Nuxt guides and look up official module documentation.', '搜索 Nuxt 指南并查阅官方模块文档。'],
    'https://nuxt.com/mcp', ['search-documentation', 'get-documentation-page', 'list-documentation-pages', 'get-getting-started-guide', 'get-module', 'list-modules'],
    ['Find the Nuxt guide to runtime configuration and link to it.', '查找 Nuxt 运行时配置的指南并附上链接。']),
  connector('langchain-docs', 'LangChain Docs', 'developer',
    ['Search official LangChain and LangGraph documentation.', '搜索 LangChain 和 LangGraph 官方文档。'],
    'https://docs.langchain.com/mcp', ['search_docs_by_lang_chain'],
    ['Look up LangGraph checkpointing and cite the relevant docs.', '查阅 LangGraph 检查点功能并引用相关文档。']),
  connector('mintlify-docs', 'Mintlify Docs', 'developer',
    ['Search guidance on publishing and organizing documentation with Mintlify.', '搜索有关使用 Mintlify 发布和组织文档的指南。'],
    'https://www.mintlify.com/docs/mcp', ['search_mintlify'],
    ['Find Mintlify’s guide to structuring documentation navigation.', '查找 Mintlify 文档导航结构指南。']),
]);

export const googleWorkspacePilotRegistry = convertMarketplaceToRegistry(
  Object.entries(GOOGLE_WORKSPACE_MCP).map(([id, entry]) => {
    const product = id.replace('cactus-google-', '');
    const name = product[0].toUpperCase() + product.slice(1);
    return connector(id.slice('cactus-'.length), `Google ${name} (test)`, 'productivity',
      ['Read data using the CactusClaw Google Workspace test connection.', '通过 CactusClaw Google Workspace 测试连接读取数据。'],
      entry.url, [...entry.tools],
      [`Use Google ${name} to read the test data I identify.`, `使用 Google ${name} 读取我指定的测试数据。`],
      { auth: McpAuthMode.OAuth });
  }),
);

export const cactusMarketplaceIds = new Set([...cactusMarketplaceRegistry, ...googleWorkspacePilotRegistry].map(entry => entry.id));
