import { ExternalLink, Activity } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/siteConfig';

export default function StatusPage() {
  return (
    <div className="bg-[#FAFAF8] py-16">
      <div className="mx-auto max-w-4xl px-5 sm:px-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
          System Status
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[#14171A]">
          Service Availability
        </h1>
        <p className="mt-4 text-base text-[#5B6168]">
          Live API, PostgreSQL, and Redis health checks are published at our status endpoint.
        </p>

        <div className="mt-8 rounded-xl border border-[#E7E9E4] bg-white p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)]">
          <div className="flex items-center gap-3">
            <Activity className="h-5 w-5 text-[#1E8E4F]" />
            <span className="text-lg font-semibold text-[#14171A]">External Status Monitor</span>
          </div>
          <p className="mt-2 text-sm text-[#5B6168]">
            Dedicated status host: <code className="font-mono text-xs text-[#14171A]">{SITE_CONFIG.statusUrl}</code>
          </p>
          <a
            href={SITE_CONFIG.statusUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E8E4F] px-4 text-sm font-semibold text-white hover:bg-[#17723F]"
          >
            View Live Status <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>
    </div>
  );
}
