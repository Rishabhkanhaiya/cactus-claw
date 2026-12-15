import React, { useEffect, useState } from 'react';

import { PilotReports } from './PilotReports';

type Page = 'home' | 'download' | 'pricing' | 'portal' | 'status' | 'terms' | 'privacy' | 'dpa';

interface ReleaseItem {
  version: string;
  platform: string;
  downloadUrl: string;
  sha256: string;
  releaseNotes: string;
  createdAt: string;
}

interface StatusInfo {
  status: string;
  timestamp: string;
  services: { database: string; redis: string };
}

interface AccountExport {
  user: { id: string; email: string; name: string; role: string; plan: string; createdAt: string };
  creditBalanceCents: number;
  usageSummary: { totalRequests: number; totalInputTokens: number; totalOutputTokens: number; totalCostCents: number };
}

function resolveRoute(): Page {
  const p = window.location.pathname.toLowerCase();
  if (p.startsWith('/download')) return 'download';
  if (p.startsWith('/pricing')) return 'pricing';
  if (p.startsWith('/portal') || window.location.hash.startsWith('#/login')) return 'portal';
  if (p.startsWith('/status')) return 'status';
  if (p.startsWith('/terms')) return 'terms';
  if (p.startsWith('/privacy')) return 'privacy';
  if (p.startsWith('/dpa')) return 'dpa';
  return 'home';
}

function isSafeLoopbackRedirect(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'http:' && u.hostname === '127.0.0.1' && u.port && !u.username && !u.password && u.pathname === '/auth/callback') {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [page, setPage] = useState<Page>(resolveRoute);
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [statusInfo, setStatusInfo] = useState<StatusInfo | null>(null);

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [token, setToken] = useState<string>(() => localStorage.getItem('cactus_web_token') || '');
  const [account, setAccount] = useState<AccountExport | null>(null);
  const [authMsg, setAuthMsg] = useState('');
  const [billingMsg, setBillingMsg] = useState('');
  const [billingPending, setBillingPending] = useState(false);

  const navigate = (next: Page, path: string) => {
    window.history.pushState({}, '', path);
    setPage(next);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const onPop = () => setPage(resolveRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (page === 'download') {
      fetch('/v1/public/releases')
        .then((r) => r.json())
        .then((d) => setReleases(d.releases || []))
        .catch(() => setReleases([]));
    }
    if (page === 'status') {
      fetch('/status')
        .then((r) => r.json())
        .then((d) => setStatusInfo(d))
        .catch(() => setStatusInfo(null));
    }
    if (page === 'portal' && token) {
      fetch('/v1/account/export', { headers: { authorization: `Bearer ${token}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setAccount(d);
          else {
            localStorage.removeItem('cactus_web_token');
            setToken('');
          }
        })
        .catch(() => setAccount(null));
    }
  }, [page, token]);

  const hashQuery = window.location.hash.split('?')[1] ?? '';
  const hashParams = new URLSearchParams(hashQuery);
  const safeDesktopRedirect = isSafeLoopbackRedirect(hashParams.get('redirect_uri'));
  const desktopState = hashParams.get('state');

  async function completeDesktopHandoff(accessToken: string) {
    if (!safeDesktopRedirect || !desktopState) return;
    const codeResp = await fetch('/v1/auth/desktop-code', {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    const codeData = await codeResp.json().catch(() => ({}));
    if (codeResp.ok && codeData.code) {
      const target = new URL(safeDesktopRedirect);
      target.searchParams.set('code', codeData.code);
      target.searchParams.set('state', desktopState);
      window.location.href = target.toString();
    } else {
      setAuthMsg('Desktop sign-in could not be completed. Start again from the desktop app.');
    }
  }

  async function openBilling(plan: 'pro' | 'team' | 'manage') {
    setBillingPending(true);
    setBillingMsg('');
    try {
      const portalUrl = new URL('/portal', window.location.origin).href;
      const response = await fetch(plan === 'manage' ? '/v1/billing/portal' : '/v1/billing/checkout', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify(plan === 'manage' ? { returnUrl: portalUrl } : {
          planId: plan, successUrl: `${portalUrl}?billing=success`, cancelUrl: portalUrl,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.error === 'use_billing_portal') {
          setBillingMsg('Use Manage Subscription to update your existing billing details.');
        } else {
          setBillingMsg(response.status === 503 ? 'Online billing is unavailable. Try again later.' : 'Billing could not be opened.');
        }
        return;
      }
      window.location.assign(result.url ?? result.checkoutUrl);
    } catch {
      setBillingMsg('Billing could not be opened.');
    } finally {
      setBillingPending(false);
    }
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthMsg('');
    const endpoint = authMode === 'login' ? '/v1/auth/login' : '/v1/auth/register';
    const body = authMode === 'login' ? { email, password } : { email, password, name };
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      setAuthMsg(data.error || `Failed (${resp.status})`);
      return;
    }
    if (data.accessToken) {
      localStorage.setItem('cactus_web_token', data.accessToken);
      setToken(data.accessToken);
      setAuthMsg('Signed in.');
      if (safeDesktopRedirect) {
        await completeDesktopHandoff(data.accessToken);
      }
    } else {
      setAuthMsg('Account created! You can now sign in.');
      setAuthMode('login');
    }
  }

  async function handleExport() {
    if (!token) return;
    const resp = await fetch('/v1/account/export', { headers: { authorization: `Bearer ${token}` } });
    if (!resp.ok) return;
    const blob = new Blob([await resp.text()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cactusclaw-account-export.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteAccount() {
    if (!token || !window.confirm('Permanently delete your CactusClaw account and data?')) return;
    const resp = await fetch('/v1/account', {
      method: 'DELETE',
      headers: { authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      localStorage.removeItem('cactus_web_token');
      setToken('');
      setAccount(null);
      setAuthMsg('Account deleted.');
    }
  }

  return (
    <>
      <header className="nav">
        <div className="container nav-inner">
          <button className="brand" onClick={() => navigate('home', '/')} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>
            <span className="brand-dot" />
            <span>CactusClaw</span>
          </button>
          <nav className="nav-links">
            <button className={page === 'home' ? 'active' : ''} onClick={() => navigate('home', '/')}>Product</button>
            <button className={page === 'download' ? 'active' : ''} onClick={() => navigate('download', '/download')}>Download</button>
            <button className={page === 'pricing' ? 'active' : ''} onClick={() => navigate('pricing', '/pricing')}>Pricing</button>
            <button className={page === 'status' ? 'active' : ''} onClick={() => navigate('status', '/status')}>Status</button>
            <button className="btn btn-primary" onClick={() => navigate('portal', '/portal')}>
              {token ? 'Account' : 'Sign In'}
            </button>
          </nav>
        </div>
      </header>

      <main className="container">
        {page === 'home' && (
          <>
            <section className="hero">
              <span className="badge">Commercial Desktop AI Workspace</span>
              <h1>Autonomous AI Workflows.<br />Zero Client-Side API Keys.</h1>
              <p className="lead">
                CactusClaw gives your team a fast desktop workspace for code, documents, and automation —
                backed by a hardened multi-tenant server proxy, OS-keychain auth, and tamper-verified releases.
              </p>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={() => navigate('download', '/download')}>Download CactusClaw</button>
                <button className="btn" onClick={() => navigate('portal', '/portal')}>Open Customer Portal</button>
              </div>
            </section>

            <section className="grid-3">
              <div className="card">
                <h3>Server-Side AI Proxy</h3>
                <p className="muted">Provider keys never touch customer machines. Requests stream securely through your account quota and spend cap.</p>
              </div>
              <div className="card">
                <h3>Zero Prompt Logging</h3>
                <p className="muted">Usage metering records token counts and cost only. Prompt and response bodies are never stored on our servers.</p>
              </div>
              <div className="card">
                <h3>Hardened Desktop Client</h3>
                <p className="muted">Electron Fuses, ASAR integrity checks, sandboxed renderers, OS keychain token storage, and signed installers.</p>
              </div>
            </section>
          </>
        )}

        {page === 'download' && (
          <section style={{ paddingTop: 40 }}>
            <h1>Download CactusClaw</h1>
            <p className="muted">Verify every installer with its published SHA-256 checksum.</p>
            <div className="grid-2">
              {releases.length > 0 ? releases.map((r, i) => (
                <div className="card" key={`${r.version}-${r.platform}-${i}`}>
                  <h3>CactusClaw {r.version} ({r.platform})</h3>
                  <p className="muted">{r.releaseNotes || 'Signed production release'}</p>
                  {r.sha256 && <p className="mono muted">SHA-256: {r.sha256}</p>}
                  {r.downloadUrl ? (
                    <a className="btn btn-primary" href={r.downloadUrl} target="_blank" rel="noreferrer">Download Installer</a>
                  ) : (
                    <span className="muted">Upload pending in release storage</span>
                  )}
                </div>
              )) : (
                <>
                  <div className="card">
                    <h3>Windows (x64 Installer)</h3>
                    <p className="muted">Windows 10 / 11 • Signed NSIS installer with auto-updater.</p>
                    <p className="muted">Publish a release in Admin → Releases to enable the direct download link.</p>
                  </div>
                  <div className="card">
                    <h3>macOS (Apple Silicon &amp; Intel)</h3>
                    <p className="muted">macOS 13+ • Signed &amp; notarized DMG.</p>
                    <p className="muted">Publish a release in Admin → Releases to enable the direct download link.</p>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {page === 'pricing' && (
          <section style={{ paddingTop: 40 }}>
            <h1>Simple, Predictable Pricing</h1>
            <div className="grid-3">
              <div className="card">
                <h3>Free</h3>
                <div className="price">$0</div>
                <p className="muted">Starter quota, standard models, local skills.</p>
                <button className="btn" onClick={() => navigate('portal', '/portal')}>Get Started</button>
              </div>
              <div className="card" style={{ borderColor: 'var(--accent)' }}>
                <h3>Pro</h3>
                <p className="muted">Higher monthly AI limit and more models. See the subscription price in Stripe Checkout.</p>
                <button className="btn btn-primary" onClick={() => navigate('portal', '/portal')}>Start Pro</button>
              </div>
              <div className="card">
                <h3>Team</h3>
                <p className="muted">Higher monthly AI and request limits. See the subscription price in Stripe Checkout.</p>
                <button className="btn" onClick={() => navigate('portal', '/portal')}>Contact / Start</button>
              </div>
            </div>
          </section>
        )}

        {page === 'portal' && (
          <section style={{ paddingTop: 40, maxWidth: 540, margin: '0 auto' }}>
            {!token ? (
              <div className="card">
                <h2>{authMode === 'login' ? 'Sign In to CactusClaw' : 'Create CactusClaw Account'}</h2>
                {safeDesktopRedirect && (
                  <p className="muted">Desktop sign-in requested. Sign in below to continue back to the app.</p>
                )}
                <form onSubmit={handleAuthSubmit}>
                  {authMode === 'register' && (
                    <input type="text" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
                  )}
                  <input type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={authMode === 'register' ? 10 : 1} required />
                  <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                    {authMode === 'login' ? 'Sign In' : 'Create Account'}
                  </button>
                </form>
                {authMsg && <p className="muted" style={{ marginTop: 12 }}>{authMsg}</p>}
                <button className="btn" style={{ marginTop: 12, width: '100%' }} onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}>
                  {authMode === 'login' ? 'Need an account? Sign Up' : 'Already have an account? Sign In'}
                </button>
              </div>
            ) : (
              <div className="card">
                <h2>Your Account</h2>
                {account ? (
                  <>
                    <p><strong>Email:</strong> {account.user.email}</p>
                    <p><strong>Plan:</strong> {account.user.plan.toUpperCase()}</p>
                    <p><strong>Total AI Requests:</strong> {account.usageSummary.totalRequests}</p>
                  </>
                ) : <p className="muted">Loading account...</p>}
                {account && !safeDesktopRedirect && (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                    {account.user.plan === 'free' ? (
                      <>
                        <button className="btn btn-primary" disabled={billingPending} onClick={() => void openBilling('pro')}>Subscribe to Pro</button>
                        <button className="btn" disabled={billingPending} onClick={() => void openBilling('team')}>Subscribe to Team</button>
                      </>
                    ) : null}
                    <button className="btn" disabled={billingPending} onClick={() => void openBilling('manage')}>Manage Subscription</button>
                  </div>
                )}
                {new URLSearchParams(window.location.search).get('billing') === 'success' && account?.user.plan === 'free' && (
                  <p className="muted" role="status">Waiting for payment confirmation. Refresh this page to check your subscription.</p>
                )}
                {billingMsg && <p className="muted" role="status">{billingMsg}</p>}
                {authMsg && <p className="muted" role="status">{authMsg}</p>}
                {account && !safeDesktopRedirect && <PilotReports key={account.user.id} token={token} />}
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                  {safeDesktopRedirect && (
                    <button className="btn btn-primary" onClick={() => void completeDesktopHandoff(token)}>
                      Continue to CactusClaw Desktop
                    </button>
                  )}
                  <button className="btn" onClick={handleExport}>Export My Data (JSON)</button>
                  <button className="btn" onClick={() => { localStorage.removeItem('cactus_web_token'); setToken(''); setAccount(null); }}>Sign Out</button>
                  <button className="btn btn-danger" onClick={handleDeleteAccount}>Delete Account</button>
                </div>
              </div>
            )}
          </section>
        )}

        {page === 'status' && (
          <section style={{ paddingTop: 40, maxWidth: 640 }}>
            <h1>System Status</h1>
            <div className="card">
              <p><strong>Overall:</strong> {statusInfo ? statusInfo.status.toUpperCase() : 'Checking...'}</p>
              <p><strong>PostgreSQL:</strong> {statusInfo?.services.database ?? '—'}</p>
              <p><strong>Redis:</strong> {statusInfo?.services.redis ?? '—'}</p>
            </div>
          </section>
        )}

        {page === 'terms' && (
          <section style={{ paddingTop: 40, maxWidth: 740 }}>
            <h1>Terms of Service</h1>
            <p className="muted">CactusClaw provides commercial AI workspace software and metered API proxy access. Accounts are subject to plan rate limits, monthly spend caps, and acceptable use policies. Billing and credit balances are authoritative on the server.</p>
          </section>
        )}

        {page === 'privacy' && (
          <section style={{ paddingTop: 40, maxWidth: 740 }}>
            <h1>Privacy Policy</h1>
            <p className="muted">CactusClaw meters aggregate token counts and cost per request without storing prompt or response content. Crash/error telemetry is strictly opt-in and scrubbed of secrets. You may export or delete your account at any time from the Customer Portal.</p>
          </section>
        )}

        {page === 'dpa' && (
          <section style={{ paddingTop: 40, maxWidth: 740 }}>
            <h1>Data Processing Addendum (DPA)</h1>
            <p className="muted">CactusClaw processes account, billing, and aggregate usage metadata on encrypted PostgreSQL and Redis infrastructure solely to provide the contracted service.</p>
          </section>
        )}
      </main>

      <footer>
        <div className="container footer-inner">
          <span>© 2026 CactusClaw</span>
          <div style={{ display: 'flex', gap: 16 }}>
            <button onClick={() => navigate('terms', '/terms')} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>Terms</button>
            <button onClick={() => navigate('privacy', '/privacy')} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>Privacy</button>
            <button onClick={() => navigate('dpa', '/dpa')} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>DPA</button>
          </div>
        </div>
      </footer>
    </>
  );
}
