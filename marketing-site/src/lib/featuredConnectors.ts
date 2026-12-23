export const featuredConnectors = [
  { id: 'notion', name: 'Notion', access: 'Workspace sign-in', description: 'Find and read pages you can access in Notion.' },
  { id: 'github-issues', name: 'GitHub Issues', access: 'Read-only token', description: 'Search and read issues in repositories covered by your GitHub token.' },
  { id: 'linear', name: 'Linear', access: 'Workspace sign-in', description: 'Look up issues, comments, and project status in your Linear workspace.' },
  { id: 'exa', name: 'Exa Web Search', access: 'Public search', description: 'Find public pages and sources for research.' },
  { id: 'aws-knowledge', name: 'AWS Knowledge', access: 'Public documentation', description: 'Look up AWS documentation, regions, and service availability.' },
  { id: 'cloudflare-docs', name: 'Cloudflare Docs', access: 'Public documentation', description: 'Search Cloudflare guides for DNS, Workers, and other products.' },
  { id: 'context7', name: 'Context7', access: 'Public documentation', description: 'Find documentation for public software libraries.' },
  { id: 'langchain-docs', name: 'LangChain Docs', access: 'Public documentation', description: 'Look up LangChain and LangGraph documentation.' },
] as const;
