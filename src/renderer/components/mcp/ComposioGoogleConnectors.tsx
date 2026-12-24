import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowPathIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

import {
  type ComposioConnection,
  type ComposioToolkit,
  fetchComposioConnections,
  fetchComposioToolkits,
  startComposioConnect,
} from '../../services/composioConnectors';

function GoogleToolkitIcon({ slug }: { slug: string }) {
  switch (slug) {
    case 'gmail':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#4285F4" d="M2 6.5V18a1.5 1.5 0 0 0 1.5 1.5H6V11.2L2 8.2V6.5Z" />
          <path fill="#34A853" d="M22 6.5V18a1.5 1.5 0 0 1-1.5 1.5H18v-8.3l4-3V6.5Z" />
          <path fill="#FBBC05" d="M18 11.2V6.2l3.1-2.3A1.5 1.5 0 0 1 23 5.1v1.7l-5 4.4Z" />
          <path fill="#EA4335" d="M6 11.2V6.2l6 4.5 6-4.5v5l-6 4.5-6-4.5Z" />
          <path fill="#C5221F" d="M1 5.1a1.5 1.5 0 0 1 1.9-1.2L6 6.2v5L1 6.8V5.1Z" />
        </svg>
      );
    case 'googledrive':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#0066DA" d="M4.5 19.5 1.8 14.8l5.8-10 2.7 4.7-5.8 10Z" />
          <path fill="#00AC47" d="M19.5 19.5H4.5l2.7-4.7h15l-2.7 4.7Z" />
          <path fill="#EA4335" d="m14.8 4.8-5.4 0 5.8 10h5.4l-5.8-10Z" />
          <path fill="#00832D" d="M7.2 14.8 4.5 19.5l5.8-4.7H7.2Z" />
          <path fill="#2684FC" d="m1.8 14.8 2.7 4.7 2.7-4.7H1.8Z" />
          <path fill="#FFBA00" d="m9.4 4.8 2.7 4.7 2.7-4.7H9.4Z" />
        </svg>
      );
    case 'googledocs':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#4285F4" d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z" />
          <path fill="#A1C2FA" d="M14.5 2v5.5H20L14.5 2Z" />
          <path fill="#FFFFFF" d="M7.5 11.5h9v1.4h-9zm0 3h9v1.4h-9zm0 3h6v1.4h-6z" />
        </svg>
      );
    case 'googlesheets':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#0F9D58" d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z" />
          <path fill="#87CEAC" d="M14.5 2v5.5H20L14.5 2Z" />
          <path fill="#FFFFFF" d="M7 11v7.5h10V11H7Zm4.3 6.2H8.3v-1.6h3v1.6Zm0-2.6H8.3V13h3v1.6Zm4.4 2.6h-3v-1.6h3v1.6Zm0-2.6h-3V13h3v1.6Z" />
        </svg>
      );
    case 'googleslides':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#F4B400" d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z" />
          <path fill="#FCE29C" d="M14.5 2v5.5H20L14.5 2Z" />
          <path fill="#FFFFFF" d="M7 11.5h10v6.5H7v-6.5Zm1.4 1.4v3.7h7.2v-3.7H8.4Z" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" fill="#FFFFFF" stroke="#4285F4" strokeWidth="2.2" />
          <path fill="#4285F4" d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2.5H3V6Z" />
          <path fill="#EA4335" d="M16 17h5v1a3 3 0 0 1-3 3h-2v-4Z" />
          <path fill="#FBBC05" d="M16 8.5h5V17h-5V8.5Z" />
          <path fill="#34A853" d="M7 17h9v4H7v-4Z" />
        </svg>
      );
  }
}

interface ComposioGoogleConnectorsProps {
  searchQuery: string;
}

export const ComposioGoogleConnectors: React.FC<ComposioGoogleConnectorsProps> = ({ searchQuery }) => {
  const [toolkits, setToolkits] = useState<ComposioToolkit[]>([]);
  const [connections, setConnections] = useState<ComposioConnection[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [connectingSlug, setConnectingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [tk, conns] = await Promise.all([
        fetchComposioToolkits(),
        fetchComposioConnections(),
      ]);
      setEnabled(tk.enabled);
      setToolkits(tk.toolkits);
      setConnections(conns);
    } catch {
      // Leave empty if offline
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => {
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    };
  }, [refresh]);

  const activeBySlug = useMemo(() => {
    const map = new Map<string, ComposioConnection>();
    for (const c of connections) {
      if (c.status === 'ACTIVE') {
        map.set(c.toolkit.toLowerCase(), c);
      }
    }
    return map;
  }, [connections]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return toolkits;
    return toolkits.filter(
      (t) =>
        t.name.toLowerCase().includes(q)
        || t.description.toLowerCase().includes(q)
        || t.slug.toLowerCase().includes(q),
    );
  }, [searchQuery, toolkits]);

  const handleConnect = async (slug: string) => {
    setError(null);
    setConnectingSlug(slug);
    try {
      const { redirectUrl } = await startComposioConnect(slug);
      await window.electron.shell.openExternal(redirectUrl);
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
      let attempts = 0;
      pollTimerRef.current = window.setInterval(async () => {
        attempts += 1;
        const conns = await fetchComposioConnections();
        setConnections(conns);
        const done = conns.some((c) => c.toolkit.toLowerCase() === slug && c.status === 'ACTIVE');
        if (done || attempts >= 40) {
          if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          setConnectingSlug(null);
        }
      }, 3000);
    } catch (err) {
      setConnectingSlug(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  if (!enabled || filtered.length === 0) {
    return null;
  }

  return (
    <section className="mb-5">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary">
            Google Workspace (Verified OAuth)
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-secondary hover:bg-surface-raised hover:text-foreground"
        >
          <ArrowPathIcon className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>
      {error && (
        <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((tk) => {
          const isActive = activeBySlug.has(tk.slug);
          const isConnecting = connectingSlug === tk.slug;
          return (
            <article
              key={tk.slug}
              className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface p-3.5 transition-colors hover:border-border-strong"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="rounded-lg bg-surface-raised p-2">
                  <GoogleToolkitIcon slug={tk.slug} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="truncate text-sm font-semibold text-foreground">{tk.name}</h4>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-secondary">{tk.description}</p>
                </div>
              </div>
              {isActive ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-600 dark:text-green-400">
                  <CheckCircleIcon className="h-3.5 w-3.5" />
                  Connected
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={() => void handleConnect(tk.slug)}
                  className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  {isConnecting ? 'Waiting…' : 'Connect'}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
};
