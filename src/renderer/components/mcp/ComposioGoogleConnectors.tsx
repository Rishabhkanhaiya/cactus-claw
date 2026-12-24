import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowPathIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

import {
  type ComposioConnection,
  type ComposioToolkit,
  fetchComposioConnections,
  fetchComposioToolkits,
  startComposioConnect,
} from '../../services/composioConnectors';

const SVG_SLUGS = new Set([
  'airtable', 'asana', 'dropbox', 'hubspot', 'jira', 'microsoft_teams',
  'outlook', 'quickbooks', 'salesforce', 'slack', 'stripe', 'zendesk', 'zoom',
]);

function GoogleToolkitIcon({ slug }: { slug: string }) {
  const ext = SVG_SLUGS.has(slug) ? 'svg' : 'png';
  return (
    <img
      src={`https://vibeguard.treliotech.com/marketplace-icons/${encodeURIComponent(slug)}.${ext}`}
      alt=""
      className="h-5 w-5 object-contain"
    />
  );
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
            Verified OAuth Connectors (Google &amp; US Business Tools)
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
