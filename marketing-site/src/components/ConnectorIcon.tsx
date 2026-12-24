const SVG_IDS = new Set([
  'airtable',
  'asana',
  'dropbox',
  'hubspot',
  'jira',
  'microsoft_teams',
  'outlook',
  'quickbooks',
  'salesforce',
  'slack',
  'stripe',
  'zendesk',
  'zoom',
]);

export function ConnectorIcon({ id }: { id: string }) {
  if (id === 'github-issues') {
    return (
      <span className="grid size-7 place-items-center rounded-[7px] bg-[#181c24] text-white">
        <svg viewBox="0 0 24 24" className="size-4.5 fill-current" aria-hidden="true">
          <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.65 3.01 8.59 7.19 9.98.53.1.72-.23.72-.51 0-.25-.01-.92-.01-1.8-2.92.63-3.54-1.41-3.54-1.41-.48-1.22-1.17-1.54-1.17-1.54-.96-.65.07-.64.07-.64 1.06.07 1.62 1.09 1.62 1.09.94 1.61 2.47 1.15 3.07.88.09-.68.37-1.15.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.1 10.1 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.51.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.72.97.72 1.96 0 1.41-.01 2.55-.01 2.9 0 .28.19.61.73.51A10.5 10.5 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z" />
        </svg>
      </span>
    );
  }
  const ext = SVG_IDS.has(id) ? 'svg' : 'png';
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/marketplace-icons/${id}.${ext}`} alt="" width={28} height={28} className="size-7 object-contain" />
  );
}
