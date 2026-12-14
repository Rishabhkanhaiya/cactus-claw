import { ExternalLink, Activity } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/siteConfig';

export default function StatusPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
        System Status
      </p>
      <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-[#F5F7FA]">
        Service Availability
      </h1>
      <p className="mt-4 text-base text-[#B4C0D0]">
        Live API, PostgreSQL, and Redis health checks are published at our status endpoint.
      </p>

      <div className="mt-8 rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
        <div className="flex items-center gap-3">
          <Activity className="h-5 w-5 text-[#22C55E]" />
          <span className="font-display text-lg font-bold">External Status Monitor</span>
        </div>
        <p className="mt-2 text-sm text-[#B4C0D0]">
          Dedicated status host: <code className="font-mono text-xs">{SITE_CONFIG.statusUrl}</code>
        </p>
        <a
          href={SITE_CONFIG.statusUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#22C55E] px-4 py-2 text-sm font-semibold text-[#052E16]"
        >
          View Live Status <ExternalLink className="h-4 w-4" />
        </a>
      </div>
    </div>
  );
}
