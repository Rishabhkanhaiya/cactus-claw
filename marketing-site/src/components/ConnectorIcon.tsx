import Image from 'next/image';

function GmailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
      <path fill="#4285F4" d="M2 6.5V18a1.5 1.5 0 0 0 1.5 1.5H6V11.2L2 8.2V6.5Z" />
      <path fill="#34A853" d="M22 6.5V18a1.5 1.5 0 0 1-1.5 1.5H18v-8.3l4-3V6.5Z" />
      <path fill="#FBBC05" d="M18 11.2V6.2l3.1-2.3A1.5 1.5 0 0 1 23 5.1v1.7l-5 4.4Z" />
      <path fill="#EA4335" d="M6 11.2V6.2l6 4.5 6-4.5v5l-6 4.5-6-4.5Z" />
      <path fill="#C5221F" d="M1 5.1a1.5 1.5 0 0 1 1.9-1.2L6 6.2v5L1 6.8V5.1Z" />
    </svg>
  );
}

function GoogleDriveIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
      <path fill="#0066DA" d="M4.5 19.5 1.8 14.8l5.8-10 2.7 4.7-5.8 10Z" />
      <path fill="#00AC47" d="M19.5 19.5H4.5l2.7-4.7h15l-2.7 4.7Z" />
      <path fill="#EA4335" d="m14.8 4.8-5.4 0 5.8 10h5.4l-5.8-10Z" />
      <path fill="#00832D" d="M7.2 14.8 4.5 19.5l5.8-4.7H7.2Z" />
      <path fill="#2684FC" d="m1.8 14.8 2.7 4.7 2.7-4.7H1.8Z" />
      <path fill="#FFBA00" d="m9.4 4.8 2.7 4.7 2.7-4.7H9.4Z" />
    </svg>
  );
}

function GoogleDocsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
      <path fill="#4285F4" d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z" />
      <path fill="#A1C2FA" d="M14.5 2v5.5H20L14.5 2Z" />
      <path fill="#FFFFFF" d="M7.5 11.5h9v1.4h-9zm0 3h9v1.4h-9zm0 3h6v1.4h-6z" />
    </svg>
  );
}

function GoogleSheetsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
      <path fill="#0F9D58" d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z" />
      <path fill="#87CEAC" d="M14.5 2v5.5H20L14.5 2Z" />
      <path fill="#FFFFFF" d="M7 11v7.5h10V11H7Zm4.3 6.2H8.3v-1.6h3v1.6Zm0-2.6H8.3V13h3v1.6Zm4.4 2.6h-3v-1.6h3v1.6Zm0-2.6h-3V13h3v1.6Z" />
    </svg>
  );
}

function GoogleSlidesIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
      <path fill="#F4B400" d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z" />
      <path fill="#FCE29C" d="M14.5 2v5.5H20L14.5 2Z" />
      <path fill="#FFFFFF" d="M7 11.5h10v6.5H7v-6.5Zm1.4 1.4v3.7h7.2v-3.7H8.4Z" />
    </svg>
  );
}

function GoogleCalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3" fill="#FFFFFF" stroke="#4285F4" strokeWidth="2.2" />
      <path fill="#4285F4" d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2.5H3V6Z" />
      <path fill="#EA4335" d="M16 17h5v1a3 3 0 0 1-3 3h-2v-4Z" />
      <path fill="#FBBC05" d="M16 8.5h5V17h-5V8.5Z" />
      <path fill="#34A853" d="M7 17h9v4H7v-4Z" />
      <text x="11.5" y="15.8" textAnchor="middle" fill="#1A73E8" fontSize="7.5" fontWeight="700" fontFamily="sans-serif">31</text>
    </svg>
  );
}

const OFFICIAL_GOOGLE_ICONS: Record<string, () => React.JSX.Element> = {
  gmail: GmailIcon,
  googledrive: GoogleDriveIcon,
  googledocs: GoogleDocsIcon,
  googlesheets: GoogleSheetsIcon,
  googleslides: GoogleSlidesIcon,
  googlecalendar: GoogleCalendarIcon,
};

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
  const GoogleIcon = OFFICIAL_GOOGLE_ICONS[id];
  if (GoogleIcon) {
    return <GoogleIcon />;
  }
  return <Image src={`/marketplace-icons/${id}.png`} alt="" width={28} height={28} className="size-7 object-contain" />;
}
