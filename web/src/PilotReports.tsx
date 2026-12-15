import { useEffect, useRef, useState } from 'react';

interface PilotState {
  wallet: { paid: boolean; balanceMicros: number; reservedMicros: number; chargedMicros: number; estimateMicros: number };
  jobs: { id: string; status: 'queued' | 'completed' | 'failed'; failureCode: string | null; reportHash: string | null }[];
}

function credits(micros: number): string {
  return `${(micros / 10_000).toLocaleString('en-US')} test credits`;
}

export function PilotReports({ token }: { token: string }) {
  const [state, setState] = useState<PilotState | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const requestKey = useRef<string | null>(null);
  const queued = state?.jobs.some((job) => job.status === 'queued') ?? false;

  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const response = await fetch('/v1/pilot/reports', { headers: { authorization: `Bearer ${token}` }, signal: abort.signal });
        if (response.ok) setState(await response.json());
        else if (response.status === 404 || response.status === 401) setState(null);
      } catch {
        if (!abort.signal.aborted) setMessage('Could not refresh the test report status.');
      }
    }
    void load();
    const timer = queued ? window.setInterval(() => void load(), 2000) : undefined;
    return () => { abort.abort(); window.clearInterval(timer); };
  }, [token, refresh, queued]);

  async function run(maxMicros: number) {
    requestKey.current ??= crypto.randomUUID();
    setPending(true);
    setMessage('');
    try {
      const response = await fetch('/v1/pilot/reports', {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ requestKey: requestKey.current, maxMicros }),
      });
      const result = await response.json();
      if (response.ok) requestKey.current = null;
      else setMessage(String(result.error ?? 'Could not queue the report.').replaceAll('_', ' '));
    } catch {
      setMessage('Could not confirm the submission. Retry to check the same request.');
    } finally {
      setPending(false);
      setRefresh((value) => value + 1);
    }
  }

  async function jobAction(id: string, action: 'file' | 'cancel') {
    try {
      const response = await fetch(`/v1/pilot/reports/${encodeURIComponent(id)}/${action}`, {
        method: action === 'file' ? 'GET' : 'POST', headers: { authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Report unavailable. Refresh its status and try again.');
      if (action === 'file') {
        const href = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = href;
        link.download = 'verified-sample-report.csv';
        link.click();
        URL.revokeObjectURL(href);
      }
      setRefresh((value) => value + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Report unavailable.');
    }
  }

  if (!state) return null;
  const { wallet, jobs } = state;
  return (
    <section style={{ marginTop: 24 }}>
      <h3>Staging report pilot</h3>
      <p className="muted">Generate a CSV of orders by region from synthetic data. The report must reconcile to the source before test credits are charged.</p>
      <p>Available {credits(wallet.balanceMicros)} · Reserved {credits(wallet.reservedMicros)} · Used {credits(wallet.chargedMicros)}</p>
      <button className="btn" disabled={pending || !wallet.paid || wallet.balanceMicros < wallet.estimateMicros} onClick={() => void run(wallet.estimateMicros)}>
        Run sample report · Maximum {credits(wallet.estimateMicros)}
      </button>
      {!wallet.paid && <p className="muted">Requires a paid subscription in Stripe test mode.</p>}
      {message && <p role="status">{message}</p>}
      <ul>
        {jobs.map((job) => <li key={job.id}>
          {job.status}{job.failureCode ? ` · ${job.failureCode.replaceAll('_', ' ')}` : ''}{' '}
          {job.reportHash && <button className="btn" onClick={() => void jobAction(job.id, 'file')}>Download verified CSV</button>}
          {job.status === 'queued' && <button className="btn" onClick={() => void jobAction(job.id, 'cancel')}>Cancel</button>}
        </li>)}
      </ul>
    </section>
  );
}
