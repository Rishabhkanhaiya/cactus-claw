import { useCallback, useEffect, useState } from 'react';

interface Operations {
  enabled: boolean;
  counts: { status: string; count: number }[];
  worker: { healthy: boolean; heartbeat: string | null };
  jobs: { id: string; userId: string; status: string; attempts: number; failureCode: string | null; history: { attempt: number; failure_code: string | null }[] | null }[];
  ledger: { userId: string; reason: string; deltaMicros: string; referenceId: string; createdAt: string }[];
}

export function PilotOperations() {
  const [state, setState] = useState<Operations | null>(null);
  const [message, setMessage] = useState('');
  const [retrying, setRetrying] = useState(false);
  const load = useCallback(async () => {
    try {
      const res = await fetch('/admin/pilot/reports', { credentials: 'same-origin' });
      if (!res.ok) throw new Error('Pilot operations are unavailable.');
      setState(await res.json());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Pilot operations are unavailable.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function retry(id: string) {
    setRetrying(true);
    setMessage('');
    try {
      const res = await fetch(`/admin/pilot/reports/${encodeURIComponent(id)}/retry`, {
        method: 'POST', headers: { 'x-cactus-csrf': '1' }, credentials: 'same-origin',
      });
      if (!res.ok) throw new Error('Report could not be requeued.');
      setMessage('Retry queued and recorded in the audit log.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Retry failed.');
    } finally {
      setRetrying(false);
    }
  }

  if (!state?.enabled) return message ? <p role="status">{message}</p> : null;
  return (
    <section className="card">
      <h2>Staging report operations</h2>
      <button onClick={() => void load()}>Refresh</button>
      <p>Worker {state.worker.healthy ? 'responding' : 'unavailable'}{state.worker.heartbeat && ` · Last heartbeat ${new Date(state.worker.heartbeat).toLocaleString()}`}</p>
      <p>{state.counts.length ? state.counts.map(({ status, count }) => `${status} ${count}`).join(' · ') : 'No report jobs yet.'}</p>
      {message && <p role="status">{message}</p>}
      <h3>Recent jobs</h3>
      <table>
        <thead><tr><th>Job</th><th>Owner</th><th>Status</th><th>Attempts</th><th>Action</th></tr></thead>
        <tbody>
          {state.jobs.map((job) => <tr key={job.id}>
            <td>{job.id}</td><td>{job.userId}</td><td>{job.failureCode ?? job.status}</td>
            <td>{job.history?.map((attempt) => `${attempt.attempt}: ${attempt.failure_code ?? 'verified'}`).join(' · ') ?? job.attempts}</td>
            <td>{job.status === 'failed' && job.failureCode !== 'canceled' && job.attempts < 3 && (
              <button disabled={retrying} onClick={() => void retry(job.id)}>Retry</button>
            )}</td>
          </tr>)}
        </tbody>
      </table>
      <h3>Recent test credit entries</h3>
      <table>
        <thead><tr><th>Owner</th><th>Reason</th><th>Test credits</th><th>Reference</th></tr></thead>
        <tbody>{state.ledger.map((entry, index) => <tr key={`${entry.referenceId}-${entry.createdAt}-${index}`}>
          <td>{entry.userId}</td><td>{entry.reason}</td><td>{Number(entry.deltaMicros) / 10_000}</td><td>{entry.referenceId}</td>
        </tr>)}</tbody>
      </table>
    </section>
  );
}
