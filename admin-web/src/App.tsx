import React, { useCallback, useEffect, useState } from 'react';

import { PilotOperations } from './PilotOperations';

type Tab = 'overview' | 'users' | 'releases' | 'tamper' | 'errors' | 'audit';

interface OverviewStats {
  totalUsers: number;
  planBreakdown: Record<string, number>;
  totalRequests: number;
  totalTokens: number;
  totalCostCents: number;
  totalCreditsIssuedCents: number;
  errorReportsCount: number;
  tamperBlocksCount: number;
  activeReleasesCount: number;
}

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  plan: string;
  creditBalanceCents?: number;
  createdAt: string;
}

interface ClientRelease {
  id: string;
  version: string;
  platform: string;
  buildHash: string;
  asarHash: string;
  downloadUrl?: string;
  sha256?: string;
  releaseNotes?: string;
  status: 'active' | 'deprecated' | 'revoked';
  createdAt: string;
}

interface TamperLog {
  id: string;
  userId: string;
  ipAddress: string;
  deviceId: string;
  clientVersion: string;
  reason: string;
  path: string;
  createdAt: string;
}

interface ErrorReport {
  id: string;
  userId: string | null;
  appVersion: string;
  platform: string;
  errorName: string;
  errorMessage: string;
  createdAt: string;
}

interface AuditLog {
  id: string;
  adminEmail: string;
  action: string;
  targetUserId: string;
  ipAddress: string;
  createdAt: string;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.method && init.method !== 'GET') {
    headers['x-cactus-csrf'] = '1';
    if (init.body && !headers['content-type']) {
      headers['content-type'] = 'application/json';
    }
  }
  const resp = await fetch(url, { ...init, headers, credentials: 'same-origin' });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
  return data as T;
}

export default function App() {
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [tab, setTab] = useState<Tab>('overview');
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [releases, setReleases] = useState<ClientRelease[]>([]);
  const [tamperLogs, setTamperLogs] = useState<TamperLog[]>([]);
  const [errors, setErrors] = useState<ErrorReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [banner, setBanner] = useState('');

  const [creditTargetId, setCreditTargetId] = useState('');
  const [creditCents, setCreditCents] = useState('500');
  const [creditReason, setCreditReason] = useState('Promotional grant');

  const [relVersion, setRelVersion] = useState('2026.12.14');
  const [relPlatform, setRelPlatform] = useState<'win32' | 'darwin' | 'all'>('win32');
  const [relBuildHash, setRelBuildHash] = useState('');
  const [relAsarHash, setRelAsarHash] = useState('');
  const [relDownloadUrl, setRelDownloadUrl] = useState('');
  const [relNotes, setRelNotes] = useState('');

  const loadAll = useCallback(async (q = '') => {
    try {
      const [ov, us, rels, tamps, errs, auds] = await Promise.all([
        apiJson<{ overview: OverviewStats }>('/admin/overview'),
        apiJson<{ users: AdminUser[] }>(`/admin/users?limit=100&q=${encodeURIComponent(q)}`),
        apiJson<{ releases: ClientRelease[] }>('/admin/releases?limit=50'),
        apiJson<{ logs: TamperLog[] }>('/admin/tamper-logs?limit=50'),
        apiJson<{ reports: ErrorReport[] }>('/admin/error-reports?limit=50'),
        apiJson<{ logs: AuditLog[] }>('/admin/audit-logs?limit=50'),
      ]);
      setOverview(ov.overview);
      setUsers(us.users);
      setReleases(rels.releases);
      setTamperLogs(tamps.logs);
      setErrors(errs.reports);
      setAuditLogs(auds.logs);
    } catch (e) {
      setBanner(String(e));
    }
  }, []);

  useEffect(() => {
    apiJson<{ email: string }>('/admin/auth/me')
      .then((me) => {
        setAdminEmail(me.email);
        return loadAll();
      })
      .catch(() => setAdminEmail(null))
      .finally(() => setCheckingAuth(false));
  }, [loadAll]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiJson<{ admin: { email: string } }>('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setAdminEmail(res.admin.email);
      setLoginPassword('');
      await loadAll();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    }
  }

  async function handleLogout() {
    await apiJson('/admin/auth/logout', { method: 'POST' });
    setAdminEmail(null);
  }

  async function changePlan(userId: string, plan: 'free' | 'pro' | 'team') {
    await apiJson(`/admin/users/${encodeURIComponent(userId)}/plan`, {
      method: 'POST',
      body: JSON.stringify({ plan }),
    });
    setBanner(`Updated plan to ${plan}`);
    await loadAll(search);
  }

  async function submitCredits(e: React.FormEvent) {
    e.preventDefault();
    if (!creditTargetId) return;
    await apiJson(`/admin/users/${encodeURIComponent(creditTargetId)}/credits`, {
      method: 'POST',
      body: JSON.stringify({ amountCents: Number(creditCents), reason: creditReason }),
    });
    setBanner('Credit adjustment recorded in ledger.');
    setCreditTargetId('');
    await loadAll(search);
  }

  async function publishRelease(e: React.FormEvent) {
    e.preventDefault();
    await apiJson('/admin/releases', {
      method: 'POST',
      body: JSON.stringify({
        version: relVersion,
        platform: relPlatform,
        buildHash: relBuildHash,
        asarHash: relAsarHash,
        downloadUrl: relDownloadUrl,
        releaseNotes: relNotes,
        status: 'active',
      }),
    });
    setBanner(`Published release ${relVersion} (${relPlatform})`);
    await loadAll(search);
  }

  async function toggleReleaseStatus(id: string, status: 'active' | 'deprecated' | 'revoked') {
    await apiJson(`/admin/releases/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll(search);
  }

  if (checkingAuth) {
    return <div className="login-wrap"><div className="muted">Checking admin session...</div></div>;
  }

  if (!adminEmail) {
    return (
      <div className="login-wrap">
        <div className="card login-card">
          <div className="brand" style={{ paddingLeft: 0 }}>
            <span className="brand-dot" />
            <span>CactusClaw Operations</span>
          </div>
          <p className="muted">Sign in with your administrator account (IP-allowlisted).</p>
          <form onSubmit={handleLogin}>
            <input type="email" placeholder="Admin email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required />
            <input type="password" placeholder="Password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required />
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Sign In</button>
          </form>
          {loginError && <p style={{ color: 'var(--danger)', fontSize: 13 }}>{loginError}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="layout">
      <aside>
        <div className="brand">
          <span className="brand-dot" />
          <span>CactusClaw Ops</span>
        </div>
        <button className={`nav ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>Overview</button>
        <button className={`nav ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>Customers &amp; Credits</button>
        <button className={`nav ${tab === 'releases' ? 'active' : ''}`} onClick={() => setTab('releases')}>Releases &amp; Downloads</button>
        <button className={`nav ${tab === 'tamper' ? 'active' : ''}`} onClick={() => setTab('tamper')}>Security &amp; Tamper</button>
        <button className={`nav ${tab === 'errors' ? 'active' : ''}`} onClick={() => setTab('errors')}>Error Reports</button>
        <button className={`nav ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>Audit Logs</button>
        <div style={{ marginTop: 'auto', padding: '12px 8px' }}>
          <div className="muted" style={{ marginBottom: 8 }}>{adminEmail}</div>
          <button className="btn" style={{ width: '100%' }} onClick={handleLogout}>Sign Out</button>
        </div>
      </aside>

      <main>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>Company Operations Console</h1>
          <div className="row">
            {banner && <span className="pill active">{banner}</span>}
            <button className="btn" onClick={() => loadAll(search)}>Refresh</button>
          </div>
        </div>

        {tab === 'overview' && <PilotOperations />}
        {tab === 'overview' && overview && (
          <>
            <div className="kpis">
              <div className="card"><div className="muted">Total Customers</div><div className="kpi-val">{overview.totalUsers}</div></div>
              <div className="card"><div className="muted">AI Requests</div><div className="kpi-val">{overview.totalRequests}</div></div>
              <div className="card"><div className="muted">AI Tokens Metered</div><div className="kpi-val">{overview.totalTokens.toLocaleString()}</div></div>
              <div className="card"><div className="muted">AI Spend (USD)</div><div className="kpi-val">${(overview.totalCostCents / 100).toFixed(2)}</div></div>
              <div className="card"><div className="muted">Credits Issued</div><div className="kpi-val">${(overview.totalCreditsIssuedCents / 100).toFixed(2)}</div></div>
              <div className="card"><div className="muted">Active Releases</div><div className="kpi-val">{overview.activeReleasesCount}</div></div>
              <div className="card"><div className="muted">Tamper Blocks</div><div className="kpi-val">{overview.tamperBlocksCount}</div></div>
              <div className="card"><div className="muted">Error Reports</div><div className="kpi-val">{overview.errorReportsCount}</div></div>
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Plan Distribution</h3>
              <div className="row">
                {Object.entries(overview.planBreakdown).map(([k, v]) => (
                  <span className="pill" key={k}>{k}: {v}</span>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'users' && (
          <>
            <div className="card">
              <div className="row">
                <input placeholder="Search email or name..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ minWidth: 260 }} />
                <button className="btn btn-blue" onClick={() => loadAll(search)}>Search</button>
              </div>
              <table>
                <thead><tr><th>Email</th><th>Name</th><th>Plan</th><th>Credits</th><th>Actions</th></tr></thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.email}</td>
                      <td>{u.name || '—'}</td>
                      <td><span className="pill">{u.plan}</span></td>
                      <td>${((u.creditBalanceCents ?? 0) / 100).toFixed(2)}</td>
                      <td className="row">
                        <button className="btn" onClick={() => changePlan(u.id, 'free')}>Free</button>
                        <button className="btn btn-blue" onClick={() => changePlan(u.id, 'pro')}>Pro</button>
                        <button className="btn btn-primary" onClick={() => changePlan(u.id, 'team')}>Team</button>
                        <button className="btn" onClick={() => setCreditTargetId(u.id)}>± Credits</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {creditTargetId && (
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Adjust Credits for {creditTargetId}</h3>
                <form className="row" onSubmit={submitCredits}>
                  <input type="number" value={creditCents} onChange={(e) => setCreditCents(e.target.value)} placeholder="Amount in cents (e.g. 500)" required />
                  <input value={creditReason} onChange={(e) => setCreditReason(e.target.value)} placeholder="Reason" style={{ minWidth: 260 }} required />
                  <button type="submit" className="btn btn-primary">Apply Adjustment</button>
                  <button type="button" className="btn" onClick={() => setCreditTargetId('')}>Cancel</button>
                </form>
              </div>
            )}
          </>
        )}

        {tab === 'releases' && (
          <>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Publish Signed Release</h3>
              <form className="row" onSubmit={publishRelease}>
                <input placeholder="Version (e.g. 2026.12.14)" value={relVersion} onChange={(e) => setRelVersion(e.target.value)} required />
                <select value={relPlatform} onChange={(e) => setRelPlatform(e.target.value as 'win32' | 'darwin' | 'all')}>
                  <option value="win32">win32</option>
                  <option value="darwin">darwin</option>
                  <option value="all">all</option>
                </select>
                <input placeholder="Build SHA-256 (64 hex)" value={relBuildHash} onChange={(e) => setRelBuildHash(e.target.value)} style={{ minWidth: 260 }} required />
                <input placeholder="ASAR SHA-256 (64 hex)" value={relAsarHash} onChange={(e) => setRelAsarHash(e.target.value)} style={{ minWidth: 260 }} required />
                <input placeholder="Installer Download URL (https://...)" value={relDownloadUrl} onChange={(e) => setRelDownloadUrl(e.target.value)} style={{ minWidth: 280 }} />
                <input placeholder="Release notes" value={relNotes} onChange={(e) => setRelNotes(e.target.value)} style={{ minWidth: 260 }} />
                <button type="submit" className="btn btn-primary">Publish Release</button>
              </form>
            </div>
            <div className="card">
              <table>
                <thead><tr><th>Version</th><th>Platform</th><th>Status</th><th>Download URL</th><th>Actions</th></tr></thead>
                <tbody>
                  {releases.map((r) => (
                    <tr key={r.id}>
                      <td>{r.version}</td>
                      <td>{r.platform}</td>
                      <td><span className={`pill ${r.status}`}>{r.status}</span></td>
                      <td className="muted">{r.downloadUrl || '—'}</td>
                      <td className="row">
                        <button className="btn btn-primary" onClick={() => toggleReleaseStatus(r.id, 'active')}>Activate</button>
                        <button className="btn" onClick={() => toggleReleaseStatus(r.id, 'deprecated')}>Deprecate</button>
                        <button className="btn btn-danger" onClick={() => toggleReleaseStatus(r.id, 'revoked')}>Revoke</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'tamper' && (
          <div className="card">
            <table>
              <thead><tr><th>Time</th><th>User</th><th>IP</th><th>Device</th><th>Version</th><th>Reason</th><th>Path</th></tr></thead>
              <tbody>
                {tamperLogs.map((l) => (
                  <tr key={l.id}><td>{l.createdAt}</td><td>{l.userId || 'anon'}</td><td>{l.ipAddress}</td><td>{l.deviceId}</td><td>{l.clientVersion}</td><td>{l.reason}</td><td>{l.path}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'errors' && (
          <div className="card">
            <table>
              <thead><tr><th>Time</th><th>Version</th><th>Platform</th><th>Error</th><th>Message</th></tr></thead>
              <tbody>
                {errors.map((e) => (
                  <tr key={e.id}><td>{e.createdAt}</td><td>{e.appVersion}</td><td>{e.platform}</td><td>{e.errorName}</td><td>{e.errorMessage}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'audit' && (
          <div className="card">
            <table>
              <thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th><th>IP</th></tr></thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id}><td>{l.createdAt}</td><td>{l.adminEmail}</td><td>{l.action}</td><td>{l.targetUserId || '—'}</td><td>{l.ipAddress}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
