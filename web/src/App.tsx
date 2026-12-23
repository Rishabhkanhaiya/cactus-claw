import React, { useCallback, useEffect, useRef, useState } from 'react';
import plansJson from '../../shared/plans.json';

import { AuthField, AuthScreen, PortalFooter, PortalHeader } from './AuthScreen';

function cleanDisplayName(raw: string | undefined, fallbackEmail: string): string {
  const cleaned = (raw || '').replace(/\s*\((Primary|Secondary|Super)?\s*Admin\)\s*/gi, '').trim();
  return cleaned || fallbackEmail;
}

type PortalTab = 'overview' | 'devices' | 'usage' | 'team' | 'billing' | 'account';

interface TopupPack {
  id: string;
  label: string;
  amountCents: number;
  creditsMicros: number;
  currency: string;
}

interface RazorpayConfig {
  enabled: boolean;
  keyId: string | null;
  currency: string;
  subscriptions: {
    pro: { monthly: boolean; annual: boolean };
    team: { monthly: boolean; annual: boolean };
  };
  topupPacks: TopupPack[];
}

interface BillingInvoice {
  id: string;
  stripeInvoiceId: string;
  amountPaidCents: number;
  currency: string;
  status: string;
  createdAt: string;
}

interface BillingSummaryState {
  planId: string;
  subscriptionStatus: string;
  creditBalanceMicros: number;
  invoices: BillingInvoice[];
}

function loadRazorpayCheckout(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if ((window as unknown as { Razorpay?: unknown }).Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay Checkout')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay Checkout'));
    document.head.appendChild(script);
  });
}

const authCopy = {
  login: { title: 'Sign in to CactusClaw', description: 'Use your CactusClaw account email and password.', action: 'Sign in' },
  register: { title: 'Create your account', description: 'Set up a CactusClaw account to get started.', action: 'Create account' },
  forgot: { title: 'Reset your password', description: 'Enter your account email to get a reset link.', action: 'Send reset link' },
  reset: { title: 'Choose a new password', description: 'Enter your reset token and choose a new password.', action: 'Save new password' },
  verify: { title: 'Verify your email', description: 'Enter the verification token from your email.', action: 'Verify email' },
} as const;

type AuthMode = keyof typeof authCopy;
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

function buildTrackedDownloadHref(platform: string, version: string): string {
  const params = new URLSearchParams();
  params.set('version', version);
  const current = new URLSearchParams(window.location.search);
  const campaign = current.get('campaign') || current.get('utm_campaign');
  const ref = current.get('ref');
  if (campaign) params.set('campaign', campaign);
  if (ref) params.set('ref', ref);
  return `/download/${encodeURIComponent(platform)}?${params.toString()}`;
}

function resolveRoute(): Page {
  const p = window.location.pathname.toLowerCase();
  if (p.startsWith('/download')) return 'download';
  if (p.startsWith('/pricing')) return 'pricing';
  if (
    p.startsWith('/portal')
    || p.startsWith('/verify-email')
    || p.startsWith('/reset-password')
    || window.location.hash.startsWith('#/login')
    || window.location.hash.startsWith('#/register')
  ) {
    return 'portal';
  }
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

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
    </svg>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>(resolveRoute);
  const [authHash, setAuthHash] = useState(() => window.location.hash);
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [statusInfo, setStatusInfo] = useState<StatusInfo | null>(null);

  const initialSearch = new URLSearchParams(window.location.search);
  const initialPath = window.location.pathname.toLowerCase();
  const initialResetToken = initialSearch.get('reset_token') || (initialPath.startsWith('/reset-password') ? (initialSearch.get('token') || '') : '');
  const initialVerifyToken = initialSearch.get('verify_token') || (initialPath.startsWith('/verify-email') ? (initialSearch.get('token') || '') : '');

  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    initialResetToken ? 'reset' : initialVerifyToken ? 'verify' : window.location.hash.startsWith('#/register') ? 'register' : 'login',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showInviteCode, setShowInviteCode] = useState(false);
  const [actionToken, setActionToken] = useState(() => initialResetToken || initialVerifyToken);
  const [token, setToken] = useState<string>(() => {
    const [hp, hq] = (window.location.hash || '').split('?');
    const params = new URLSearchParams(hq);
    const isDesktopLogin = hp === '#/login'
      && (params.get('source') === 'electron' || Boolean(isSafeLoopbackRedirect(params.get('redirect_uri')) && params.get('state')))
      && params.get('electronLogin') !== 'success';
    if (isDesktopLogin) {
      localStorage.removeItem('cactus_web_token');
      return '';
    }
    return localStorage.getItem('cactus_web_token') || '';
  });
  const [account, setAccount] = useState<AccountExport | null>(null);
  const [portalTab, setPortalTab] = useState<PortalTab>(() => {
    const raw = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : '';
    const pathOnly = raw.split('?')[0];
    if (pathOnly === '/billing' || pathOnly === '/pricing') return 'billing';
    return 'overview';
  });
  const [authMsg, setAuthMsg] = useState('');
  const [billingMsg, setBillingMsg] = useState('');
  const [billingPending, setBillingPending] = useState(false);
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayConfig | null>(null);
  const [billingSummary, setBillingSummary] = useState<BillingSummaryState | null>(null);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('monthly');
  const [authPending, setAuthPending] = useState(false);
  const [needsVerifyResend, setNeedsVerifyResend] = useState(false);
  const [handoffError, setHandoffError] = useState('');
  const handoffAttempt = useRef<{ state: string | null; token: string } | null>(null);
  const desktopLoginSubmitted = useRef(false);
  const verificationAttempt = useRef<string | null>(null);
  const [hashPath, hashQuery] = authHash.split('?');
  const hashParams = new URLSearchParams(hashQuery);
  const safeDesktopRedirect = isSafeLoopbackRedirect(hashParams.get('redirect_uri'));
  const desktopState = hashParams.get('state');
  const hasDesktopCallback = Boolean(safeDesktopRedirect && desktopState);
  const selectedPlan = hashParams.get('plan');
  const desktopSignIn = (hashPath === '#/login' || hashPath === '#/register') && (hashParams.get('source') === 'electron' || hasDesktopCallback);
  const desktopReturn = desktopSignIn && hashParams.get('electronLogin') === 'success';

  useEffect(() => {
    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash) return;
    const hp = new URLSearchParams(rawHash);
    const idToken = hp.get('id_token');
    const oauthErr = hp.get('error');
    if ((idToken || oauthErr) && window.opener) {
      window.opener.postMessage(
        idToken ? { type: 'cactus_google_id_token', idToken } : { type: 'cactus_google_error', error: oauthErr },
        window.location.origin,
      );
      window.close();
    }
  }, []);

  useEffect(() => {
    if (!initialVerifyToken || verificationAttempt.current === initialVerifyToken) return;
    verificationAttempt.current = initialVerifyToken;
    fetch('/v1/auth/verify-email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: initialVerifyToken }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (r.ok) {
          setAuthMsg('Email verified! You can now sign in.');
          setAuthMode('login');
          setActionToken('');
        } else {
          setAuthMsg(d.error || 'Verification link is invalid or expired.');
        }
      })
      .catch(() => setAuthMsg('Could not verify email right now.'));
  }, []);

  const navigate = (next: Page, path: string) => {
    if (next !== 'portal') {
      window.location.assign(path);
      return;
    }
    window.history.pushState({}, '', path);
    setPage(next);
    setAuthHash(window.location.hash);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const updateRoute = () => {
      setPage(resolveRoute());
      const nextHash = window.location.hash;
      setAuthHash(nextHash);
      if (nextHash.startsWith('#/register')) {
        setAuthMode('register');
        setAuthMsg('');
      } else if (nextHash.startsWith('#/login')) {
        setAuthMode('login');
        setAuthMsg('');
      }
    };
    window.addEventListener('popstate', updateRoute);
    window.addEventListener('hashchange', updateRoute);
    return () => {
      window.removeEventListener('popstate', updateRoute);
      window.removeEventListener('hashchange', updateRoute);
    };
  }, []);

  useEffect(() => {
    if (page === 'download') {
      fetch('/v1/public/releases')
        .then((r) => r.json())
        .then((d) => setReleases(d.releases || []))
        .catch(() => setReleases([]));
    }
    if (page === 'status') {
      fetch('/v1/status')
        .then((r) => r.json())
        .then((d) => setStatusInfo(d))
        .catch(() => setStatusInfo(null));
    }
    if (page === 'portal' && token && !desktopSignIn) {
      fetch('/v1/account/export', { headers: { authorization: `Bearer ${token}` } })
        .then(async (r) => {
          if (r.ok) {
            setAccount(await r.json());
          } else if (r.status === 401) {
            localStorage.removeItem('cactus_web_token');
            setToken('');
          } else {
            setAuthMsg('Could not load your account right now. Please refresh.');
          }
        })
        .catch(() => setAccount(null));

      fetch('/v1/billing/razorpay/config')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setRazorpayConfig(d))
        .catch(() => setRazorpayConfig(null));

      fetch('/v1/billing/summary', { headers: { authorization: `Bearer ${token}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setBillingSummary(d))
        .catch(() => setBillingSummary(null));
    }
  }, [page, token, desktopSignIn]);

  const completeDesktopHandoff = useCallback(async (accessToken: string) => {
    if (!safeDesktopRedirect || !desktopState) return;
    setHandoffError('');
    try {
      const codeResp = await fetch('/v1/auth/desktop-code', {
        method: 'POST',
        headers: { authorization: `Bearer ${accessToken}` },
      });
      if (codeResp.status === 401) {
        handoffAttempt.current = null;
        localStorage.removeItem('cactus_web_token');
        setToken('');
        setPassword('');
        setAuthMode('login');
        setAuthMsg('Your browser session expired. Sign in again to return to CactusClaw.');
        return;
      }
      const codeData = await codeResp.json().catch(() => ({}));
      if (!codeResp.ok || !codeData.code) throw new Error('Desktop code was unavailable');
      const target = new URL(safeDesktopRedirect);
      target.searchParams.set('code', codeData.code);
      target.searchParams.set('state', desktopState);
      window.location.href = target.toString();
    } catch {
      setHandoffError('Couldn’t return to the desktop app. Try again or restart sign-in from CactusClaw.');
    }
  }, [safeDesktopRedirect, desktopState]);

  useEffect(() => {
    if (desktopSignIn && !desktopReturn && !desktopLoginSubmitted.current && token) {
      localStorage.removeItem('cactus_web_token');
      setToken('');
      setAccount(null);
      handoffAttempt.current = null;
      return;
    }
    if (page !== 'portal' || !token || !desktopSignIn || !hasDesktopCallback || desktopReturn) return;
    if (!desktopLoginSubmitted.current) return;
    const previous = handoffAttempt.current;
    if (previous?.state === desktopState && previous.token === token) return;
    handoffAttempt.current = { state: desktopState, token };
    void completeDesktopHandoff(token);
  }, [page, token, desktopSignIn, hasDesktopCallback, desktopReturn, desktopState, completeDesktopHandoff]);

  async function refreshPortalBilling() {
    const [accRes, sumRes] = await Promise.all([
      fetch('/v1/account/export', { headers: { authorization: `Bearer ${token}` } }),
      fetch('/v1/billing/summary', { headers: { authorization: `Bearer ${token}` } }),
    ]);
    if (accRes.ok) setAccount(await accRes.json());
    if (sumRes.ok) setBillingSummary(await sumRes.json());
  }

  async function startRazorpaySubscription(planId: 'pro' | 'team', interval: 'monthly' | 'annual') {
    setBillingPending(true);
    setBillingMsg('');
    try {
      const response = await fetch('/v1/billing/razorpay/subscription', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ planId, interval }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.subscriptionId || !data.keyId) {
        setBillingMsg(
          data.error === 'already_subscribed'
            ? 'You already have an active subscription.'
            : (data.error || 'Could not start Razorpay subscription checkout.'),
        );
        setBillingPending(false);
        return;
      }
      await loadRazorpayCheckout();
      const RazorpayCtor = (window as unknown as {
        Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
      }).Razorpay;
      const rzp = new RazorpayCtor({
        key: data.keyId,
        subscription_id: data.subscriptionId,
        name: 'CactusClaw',
        description: `${planId === 'team' ? 'Team' : 'Pro'} (${interval})`,
        prefill: {
          email: account?.user.email || data.email || '',
          name: account?.user.name || '',
        },
        theme: { color: '#2F6FED' },
        handler: async (resp: {
          razorpay_payment_id: string;
          razorpay_subscription_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch('/v1/billing/razorpay/verify', {
            method: 'POST',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'subscription',
              planId,
              ...resp,
            }),
          });
          if (verifyRes.ok) {
            await refreshPortalBilling();
            setBillingMsg(`Upgraded to ${planId.toUpperCase()} successfully.`);
          } else {
            setBillingMsg('Payment received — verification is syncing. Refresh in a moment.');
          }
          setBillingPending(false);
        },
        modal: {
          ondismiss: () => {
            setBillingPending(false);
          },
        },
      });
      rzp.open();
    } catch {
      setBillingMsg('Could not open Razorpay Checkout.');
      setBillingPending(false);
    }
  }

  async function startRazorpayTopup(packId: string) {
    setBillingPending(true);
    setBillingMsg('');
    try {
      const response = await fetch('/v1/billing/razorpay/order', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ packId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.orderId || !data.keyId) {
        setBillingMsg(data.error || 'Could not create Razorpay order.');
        setBillingPending(false);
        return;
      }
      await loadRazorpayCheckout();
      const RazorpayCtor = (window as unknown as {
        Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
      }).Razorpay;
      const rzp = new RazorpayCtor({
        key: data.keyId,
        order_id: data.orderId,
        amount: data.amount,
        currency: data.currency,
        name: 'CactusClaw',
        description: data.packLabel || 'Credit Top-Up',
        prefill: {
          email: account?.user.email || data.email || '',
          name: account?.user.name || '',
        },
        theme: { color: '#2F6FED' },
        handler: async (resp: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch('/v1/billing/razorpay/verify', {
            method: 'POST',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'order',
              ...resp,
            }),
          });
          if (verifyRes.ok) {
            await refreshPortalBilling();
            setBillingMsg('Top-up credits added to your account.');
          } else {
            setBillingMsg('Payment received — credits will appear shortly.');
          }
          setBillingPending(false);
        },
        modal: {
          ondismiss: () => {
            setBillingPending(false);
          },
        },
      });
      rzp.open();
    } catch {
      setBillingMsg('Could not open Razorpay Checkout.');
      setBillingPending(false);
    }
  }

  async function cancelRazorpaySubscription() {
    setBillingPending(true);
    setBillingMsg('');
    try {
      const response = await fetch('/v1/billing/razorpay/cancel', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        await refreshPortalBilling();
        setBillingMsg('Subscription will cancel at the end of the current billing period.');
      } else {
        setBillingMsg(data.error || 'Could not cancel subscription.');
      }
    } catch {
      setBillingMsg('Could not cancel subscription.');
    } finally {
      setBillingPending(false);
    }
  }

  async function runAuthAction(request: () => Promise<void>) {
    if (authPending) return;
    setAuthMsg('');
    setAuthPending(true);
    try {
      await request();
    } catch {
      setAuthMsg('Couldn’t reach CactusClaw. Check your connection and try again.');
    } finally {
      setAuthPending(false);
    }
  }

  function changeAuthMode(mode: AuthMode) {
    setAuthMsg('');
    setPassword('');
    setActionToken('');
    setAuthMode(mode);
  }

  async function submitAuthRequest() {

    if (authMode === 'forgot') {
      const resp = await fetch('/v1/auth/password-reset/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAuthMsg(data.error || `Request failed (${resp.status})`);
        return;
      }
      setAuthMsg('If an account exists for that email, a password reset link has been sent.');
      return;
    }

    if (authMode === 'reset') {
      const resp = await fetch('/v1/auth/password-reset/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: actionToken, newPassword: password }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAuthMsg(data.error || `Reset failed (${resp.status})`);
        return;
      }
      setPassword('');
      setActionToken('');
      setAuthMode('login');
      setAuthMsg('Password reset complete. You can now sign in with your new password.');
      return;
    }

    if (authMode === 'verify') {
      const resp = await fetch('/v1/auth/verify-email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: actionToken }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAuthMsg(data.error || `Verification failed (${resp.status})`);
        return;
      }
      setActionToken('');
      setAuthMode('login');
      setAuthMsg('Email verified! You can now sign in.');
      return;
    }

    const endpoint = authMode === 'login' ? '/v1/auth/login' : '/v1/auth/register';
    const body = authMode === 'login'
      ? { email, password }
      : { email, password, name, ...(inviteCode.trim() ? { inviteCode: inviteCode.trim() } : {}) };
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      if (data.error === 'email_not_verified') {
        setNeedsVerifyResend(true);
        setAuthMsg('Please verify your email address before signing in. Check your inbox for the verification link.');
      } else {
        setNeedsVerifyResend(false);
        setAuthMsg(data.error || `Failed (${resp.status})`);
      }
      return;
    }
    if (data.accessToken) {
      setNeedsVerifyResend(false);
      desktopLoginSubmitted.current = true;
      localStorage.setItem('cactus_web_token', data.accessToken);
      setToken(data.accessToken);
      setAuthMsg('Signed in.');
    } else {
      setNeedsVerifyResend(true);
      setAuthMsg('Account created! Check your inbox for the verification link before signing in.');
      setAuthMode('login');
    }
  }

  async function handleGoogleContinue() {
    setAuthMsg('');
    try {
      const cfgResp = await fetch('/v1/auth/oauth/google/config');
      const cfg = (await cfgResp.json().catch(() => ({}))) as { enabled?: boolean; clientId?: string | null };
      if (!cfgResp.ok || !cfg.enabled || !cfg.clientId) {
        setAuthMsg('Google Sign-In is not configured on this server yet. Please continue with email and password.');
        return;
      }
      const nonce = crypto.randomUUID();
      const redirectUri = `${window.location.origin}/portal`;
      const params = new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: redirectUri,
        response_type: 'id_token',
        scope: 'openid email profile',
        nonce,
        prompt: 'select_account',
      });
      const popup = window.open(
        `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
        'cactus_google_oauth',
        'width=500,height=620',
      );
      if (!popup) {
        setAuthMsg('Allow pop-ups to continue with Google.');
        return;
      }

      await new Promise<void>((resolve) => {
        const timer = window.setInterval(() => {
          if (popup.closed) {
            window.clearInterval(timer);
            window.removeEventListener('message', onMessage);
            resolve();
          }
        }, 400);

        async function onMessage(ev: MessageEvent) {
          if (ev.origin !== window.location.origin) return;
          const payload = ev.data as { type?: string; idToken?: string; error?: string } | null;
          if (!payload || (payload.type !== 'cactus_google_id_token' && payload.type !== 'cactus_google_error')) return;
          window.clearInterval(timer);
          window.removeEventListener('message', onMessage);
          if (payload.type === 'cactus_google_error' || !payload.idToken) {
            setAuthMsg(payload.error ? `Google Sign-In cancelled (${payload.error}).` : 'Google Sign-In cancelled.');
            resolve();
            return;
          }
          try {
            const resp = await fetch('/v1/auth/oauth/google', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ token: payload.idToken }),
            });
            const data = (await resp.json().catch(() => ({}))) as { accessToken?: string; error?: string };
            if (!resp.ok || !data.accessToken) {
              setAuthMsg(data.error || `Google Sign-In failed (${resp.status})`);
              resolve();
              return;
            }
            setNeedsVerifyResend(false);
            desktopLoginSubmitted.current = true;
            localStorage.setItem('cactus_web_token', data.accessToken);
            setToken(data.accessToken);
            setAuthMsg('Signed in with Google.');
          } catch {
            setAuthMsg('Could not complete Google Sign-In. Please try again.');
          }
          resolve();
        }

        window.addEventListener('message', onMessage);
      });
    } catch {
      setAuthMsg('Could not start Google Sign-In. Please use email and password.');
    }
  }

  async function handleResendVerification() {
    setAuthMsg('');
    if (!email.trim()) {
      setAuthMsg('Enter your email address first to resend verification.');
      return;
    }
    const resp = await fetch('/v1/auth/verify-email/resend', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      setAuthMsg(data.error || `Could not resend verification (${resp.status})`);
      return;
    }
    setAuthMsg('If an unverified account exists for that email, a fresh verification email has been sent.');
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

  if (page === 'portal' && desktopReturn) {
    return <AuthScreen title="Return to CactusClaw" description="The browser returned your sign-in code to the app. Continue in CactusClaw and close this tab." />;
  }

  if (page === 'portal' && token && desktopSignIn && !hasDesktopCallback) {
    return <AuthScreen title="Open CactusClaw to continue" description="Start sign-in again from the desktop app to connect this browser session." />;
  }

  if (page === 'portal' && token && desktopSignIn) {
    return (
      <AuthScreen
        title={handoffError ? 'Return to CactusClaw' : 'Returning to CactusClaw'}
        description={handoffError || 'You’re signed in. Keep this tab open while we reconnect you to the desktop app.'}
      >
        {handoffError ? (
          <button type="button" className="btn auth-primary auth-handoff" onClick={() => void completeDesktopHandoff(token)}>
            Try again
          </button>
        ) : <p className="auth-message" role="status">Connecting to the desktop app…</p>}
      </AuthScreen>
    );
  }

  if (page === 'portal' && !token) {
    const copy = authCopy[authMode];
    const hasEmail = authMode === 'login' || authMode === 'register' || authMode === 'forgot';
    const hasPassword = authMode === 'login' || authMode === 'register' || authMode === 'reset';
    const hasActionToken = authMode === 'reset' || authMode === 'verify';
    const matchedPlan = plansJson.plans.find((p) => p.id === selectedPlan);
    const planLabel = matchedPlan?.name ?? null;
    const planPrice = matchedPlan?.pricingDisplay ?? '';

    return (
      <AuthScreen title={copy.title} description={copy.description} desktop={hasDesktopCallback}>
        {planLabel && (authMode === 'login' || authMode === 'register') && (
          <div className="auth-desktop-note" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
            <span>
              Selected plan: <strong>{planLabel}</strong> — {planPrice}
            </span>
            <a href="/pricing" style={{ color: 'var(--auth-primary)', fontWeight: 600, fontSize: 13 }}>
              Change
            </a>
          </div>
        )}
        {(authMode === 'login' || authMode === 'register') && (
          <>
            <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'login'}
                className={authMode === 'login' ? 'auth-tab active' : 'auth-tab'}
                disabled={authPending}
                onClick={() => changeAuthMode('login')}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'register'}
                className={authMode === 'register' ? 'auth-tab active' : 'auth-tab'}
                disabled={authPending}
                onClick={() => changeAuthMode('register')}
              >
                Create account
              </button>
            </div>
            <button
              type="button"
              className="auth-google-btn"
              disabled={authPending}
              onClick={() => void runAuthAction(handleGoogleContinue)}
            >
              <GoogleIcon />
              <span>Continue with Google</span>
            </button>
            <div className="auth-divider"><span>or</span></div>
          </>
        )}
        <form className="auth-form" aria-busy={authPending} onSubmit={(event) => { event.preventDefault(); void runAuthAction(submitAuthRequest); }}>
          <fieldset disabled={authPending}>
            {authMode === 'register' && (
              <AuthField id="name" label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
            )}
            {hasEmail && (
              <AuthField id="email" label="Email address" type="email" autoComplete={authMode === 'login' ? 'username' : 'email'} value={email} onChange={(e) => setEmail(e.target.value)} required />
            )}
            {hasActionToken && (
              <AuthField
                id="action-token"
                label={authMode === 'reset' ? 'Password reset token' : 'Verification token'}
                autoComplete="one-time-code"
                spellCheck={false}
                minLength={16}
                value={actionToken}
                onChange={(e) => setActionToken(e.target.value)}
                required
              />
            )}
            {hasPassword && (
              <AuthField
                key={authMode}
                id="password"
                label={authMode === 'reset' ? 'New password' : 'Password'}
                hint={authMode === 'login' ? undefined : 'Use at least 10 characters.'}
                type="password"
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                minLength={authMode === 'login' ? 1 : 10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            )}
            {authMode === 'register' && (
              showInviteCode ? (
                <AuthField id="invite-code" label="Invite code (optional)" autoComplete="off" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} />
              ) : (
                <div style={{ marginTop: -4, marginBottom: 12 }}>
                  <button type="button" className="auth-text-button" onClick={() => setShowInviteCode(true)}>
                    Have an invite code?
                  </button>
                </div>
              )
            )}
            <button className="btn auth-primary" type="submit">
              {authPending ? 'Please wait…' : copy.action}
            </button>
          </fieldset>
        </form>
        {authMsg && <p className="auth-message" role="status">{authMsg}</p>}
        {(authMode === 'verify' || needsVerifyResend) && (
          <div className="auth-resend">
            <button className="auth-text-button" type="button" disabled={authPending} onClick={() => void runAuthAction(handleResendVerification)}>
              Resend verification email
            </button>
          </div>
        )}
        <div className="auth-actions">
          {authMode !== 'login' && authMode !== 'register' && (
            <button className="auth-text-button" type="button" disabled={authPending} onClick={() => changeAuthMode('login')}>
              Back to sign in
            </button>
          )}
          {authMode === 'login' && (
            <button className="auth-text-button" type="button" disabled={authPending} onClick={() => changeAuthMode('forgot')}>
              Forgot password?
            </button>
          )}
          {authMode === 'forgot' && (
            <button className="auth-text-button" type="button" disabled={authPending} onClick={() => changeAuthMode('reset')}>I have a reset token</button>
          )}
        </div>
      </AuthScreen>
    );
  }

  if (page !== 'portal') {
    window.location.replace(window.location.pathname + window.location.search);
    return null;
  }

  const displayName = account ? cleanDisplayName(account.user.name, account.user.email) : '';
  const creditsRemaining = account ? Math.max(0, Math.round(account.creditBalanceCents)) : 0;
  const creditsUsed = account ? Math.max(0, Math.round(account.usageSummary.totalCostCents)) : 0;
  const totalPool = Math.max(creditsRemaining + creditsUsed, 1);
  const remainingPct = Math.min(100, Math.max(0, Math.round((creditsRemaining / totalPool) * 100)));
  const nextResetDate = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const portalTabs: [PortalTab, string][] = [
    ['overview', 'Overview'],
    ['devices', 'Devices'],
    ['usage', 'Usage'],
    ...(account?.user.plan === 'team' ? [['team', 'Team'] as [PortalTab, string]] : []),
    ['billing', 'Billing'],
    ['account', 'Account'],
  ];

  const handlePortalSignOut = () => {
    localStorage.removeItem('cactus_web_token');
    setToken('');
    setAccount(null);
    setBillingMsg('');
    setAuthMsg('');
  };

  return (
    <div className="auth-screen">
      <PortalHeader
        signedInUser={account ? { name: displayName, email: account.user.email } : null}
        onSignOut={handlePortalSignOut}
      />

      <main className="portal-main">
        {account ? (
          <div className="portal-shell">
            {/* Desktop Left Side Navigation */}
            <aside className="portal-sidenav" aria-label="Portal navigation">
              <div style={{ padding: '0 14px 14px', borderBottom: '1px solid #E2E8F0', marginBottom: 8 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#0F1B33' }}>{displayName}</div>
                <div style={{ fontSize: 13, color: '#526075', marginTop: 2 }}>{account.user.email}</div>
                <span className="portal-plan-badge" style={{ marginTop: 8 }}>{account.user.plan}</span>
              </div>
              {portalTabs.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPortalTab(key)}
                  className={portalTab === key ? 'portal-sidenav-btn active' : 'portal-sidenav-btn'}
                >
                  {label}
                </button>
              ))}
            </aside>

            <div>
              {/* Mobile Top Tab Bar */}
              <nav className="portal-nav-tabs" aria-label="Portal sections">
                {portalTabs.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPortalTab(key)}
                    className={portalTab === key ? 'portal-nav-tab active' : 'portal-nav-tab'}
                  >
                    {label}
                  </button>
                ))}
              </nav>

              {portalTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {needsVerifyResend && (
                    <div className="portal-notice" role="status" style={{ margin: 0, borderColor: '#F59E0B', background: '#FFFBEB' }}>
                      Please verify your email address to activate your starter credit allowance.
                    </div>
                  )}

                  <section className="portal-card" aria-label="Account overview">
                    <div className="portal-card-header">
                      <div>
                        <h1 className="portal-card-title" style={{ fontSize: 22 }}>Overview</h1>
                        <p className="portal-card-desc">Your current plan, remaining credits, and Windows app download.</p>
                      </div>
                      <a href="/download" className="btn btn-primary" style={{ height: 44, borderRadius: 10 }}>
                        Download for Windows
                      </a>
                    </div>

                    <div className="portal-stats">
                      <div className="portal-stat">
                        <div className="portal-stat-label">Current Plan</div>
                        <div className="portal-stat-value" style={{ textTransform: 'capitalize' }}>{account.user.plan}</div>
                      </div>
                      <div className="portal-stat">
                        <div className="portal-stat-label">Credits Remaining</div>
                        <div className="portal-stat-value">{creditsRemaining.toLocaleString('en-US')} credits</div>
                        <div className="portal-progress-track" role="progressbar" aria-valuenow={remainingPct} aria-valuemin={0} aria-valuemax={100}>
                          <div className="portal-progress-fill" style={{ width: `${remainingPct}%` }} />
                        </div>
                      </div>
                      <div className="portal-stat">
                        <div className="portal-stat-label">Monthly Reset</div>
                        <div className="portal-stat-value">{nextResetDate}</div>
                      </div>
                    </div>

                    <div className="portal-stat" style={{ marginTop: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="portal-stat-label">Usage by day (credits)</span>
                        <span style={{ fontSize: 13, color: '#526075' }}>{creditsUsed.toLocaleString('en-US')} credits used this period</span>
                      </div>
                      <div className="portal-chart-bars" aria-hidden="true">
                        {[15, 22, 18, 30, 26, 12, Math.max(12, Math.min(100, creditsUsed))].map((h, i) => (
                          <div
                            key={i}
                            className={i === 6 ? 'portal-chart-bar today' : 'portal-chart-bar'}
                            style={{ height: `${Math.max(10, Math.min(100, h))}%` }}
                          />
                        ))}
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {portalTab === 'devices' && (
                <section className="portal-card" aria-label="Signed-in devices">
                  <h2 className="portal-card-title">Devices</h2>
                  <p className="portal-card-desc" style={{ marginBottom: 14 }}>
                    Devices connected to your CactusClaw account.
                  </p>
                  <div className="portal-notice">
                    Active browser session on this device. Use Sign out in the top-right account menu to revoke your local session token.
                  </div>
                </section>
              )}

              {portalTab === 'usage' && (
                <section className="portal-card" aria-label="Usage history">
                  <h2 className="portal-card-title">Usage History</h2>
                  <p className="portal-card-desc" style={{ marginBottom: 16 }}>
                    Usage is tracked in credits with no prompt bodies stored.
                  </p>
                  <div className="portal-stats">
                    <div className="portal-stat">
                      <div className="portal-stat-label">Credits Used</div>
                      <div className="portal-stat-value">{creditsUsed.toLocaleString('en-US')} credits</div>
                    </div>
                    <div className="portal-stat">
                      <div className="portal-stat-label">Credits Remaining</div>
                      <div className="portal-stat-value">{creditsRemaining.toLocaleString('en-US')} credits</div>
                    </div>
                    <div className="portal-stat">
                      <div className="portal-stat-label">Next Reset</div>
                      <div className="portal-stat-value">{nextResetDate}</div>
                    </div>
                  </div>
                </section>
              )}

              {portalTab === 'team' && account.user.plan === 'team' && (
                <section className="portal-card" aria-label="Team management">
                  <h2 className="portal-card-title">Team</h2>
                  <p className="portal-card-desc">
                    Seat management, team invites, and shared organization credit pools are coming soon.
                  </p>
                </section>
              )}

              {portalTab === 'billing' && (
                <section className="portal-card" aria-label="Billing">
                  <h2 className="portal-card-title">Billing</h2>
                  {razorpayConfig?.enabled ? (
                    <div style={{ display: 'grid', gap: 20 }}>
                      <p className="portal-card-desc">
                        Current plan: <strong>{String(billingSummary?.planId || account?.user.plan || 'free').toUpperCase()}</strong>
                        {billingSummary?.subscriptionStatus && billingSummary.subscriptionStatus !== 'none'
                          ? ` (${billingSummary.subscriptionStatus})`
                          : ''}
                        {' • '}Available credits: <strong>{Math.max(0, Math.round((billingSummary?.creditBalanceMicros ?? 0) / 1000)).toLocaleString()}</strong>
                      </p>

                      {(razorpayConfig.subscriptions.pro.monthly || razorpayConfig.subscriptions.pro.annual || razorpayConfig.subscriptions.team.monthly || razorpayConfig.subscriptions.team.annual) && (
                        <div>
                          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                            <button
                              type="button"
                              className={`btn ${billingInterval === 'monthly' ? 'btn-primary' : ''}`}
                              style={{ height: 36, borderRadius: 8 }}
                              onClick={() => setBillingInterval('monthly')}
                            >
                              Monthly
                            </button>
                            <button
                              type="button"
                              className={`btn ${billingInterval === 'annual' ? 'btn-primary' : ''}`}
                              style={{ height: 36, borderRadius: 8 }}
                              onClick={() => setBillingInterval('annual')}
                            >
                              Annual
                            </button>
                          </div>
                          <div className="portal-banner-actions">
                            {razorpayConfig.subscriptions.pro[billingInterval] && (
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ height: 44, borderRadius: 10 }}
                                disabled={billingPending}
                                onClick={() => void startRazorpaySubscription('pro', billingInterval)}
                              >
                                Upgrade to Pro ({billingInterval})
                              </button>
                            )}
                            {razorpayConfig.subscriptions.team[billingInterval] && (
                              <button
                                type="button"
                                className="btn"
                                style={{ height: 44, borderRadius: 10 }}
                                disabled={billingPending}
                                onClick={() => void startRazorpaySubscription('team', billingInterval)}
                              >
                                Upgrade to Team ({billingInterval})
                              </button>
                            )}
                            {billingSummary?.subscriptionStatus === 'active' && (
                              <button
                                type="button"
                                className="btn"
                                style={{ height: 44, borderRadius: 10 }}
                                disabled={billingPending}
                                onClick={() => void cancelRazorpaySubscription()}
                              >
                                Cancel subscription
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {razorpayConfig.topupPacks.length > 0 && (
                        <div>
                          <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>One-time Credit Top-ups</h3>
                          <div className="portal-banner-actions">
                            {razorpayConfig.topupPacks.map((pack) => (
                              <button
                                key={pack.id}
                                type="button"
                                className="btn"
                                style={{ height: 44, borderRadius: 10 }}
                                disabled={billingPending}
                                onClick={() => void startRazorpayTopup(pack.id)}
                              >
                                Buy {pack.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {billingSummary && billingSummary.invoices.length > 0 && (
                        <div>
                          <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>Recent Payments</h3>
                          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6, fontSize: 14 }}>
                            {billingSummary.invoices.slice(0, 5).map((inv) => (
                              <li key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #E3E9F3', paddingBottom: 6 }}>
                                <span>{inv.stripeInvoiceId}</span>
                                <span>${(inv.amountPaidCents / 100).toFixed(2)} {inv.currency.toUpperCase()} ({inv.status})</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <p className="portal-card-desc" style={{ marginBottom: 16 }}>
                        Billing opens soon. During early access, upgrades are handled by request.
                      </p>
                      <div className="portal-banner-actions">
                        <a href="/contact?topic=pro" className="btn btn-primary" style={{ height: 44, borderRadius: 10 }}>Request upgrade</a>
                        <a href="/pricing" className="btn" style={{ height: 44, borderRadius: 10 }}>Compare plans</a>
                      </div>
                    </>
                  )}
                  {billingMsg && <p className="portal-notice" role="status">{billingMsg}</p>}
                </section>
              )}

              {portalTab === 'account' && (
                <section className="portal-card" aria-label="Account and privacy">
                  <div className="portal-card-header">
                    <div>
                      <h2 className="portal-card-title">Account &amp; Privacy</h2>
                      <p className="portal-card-desc">Your profile details and data controls.</p>
                    </div>
                  </div>
                  <div className="portal-account-rows">
                    <div>
                      <div className="portal-field-label">Full name</div>
                      <div className="portal-field-value">{displayName}</div>
                    </div>
                    <div>
                      <div className="portal-field-label">Email address</div>
                      <div className="portal-field-value">{account.user.email}</div>
                    </div>
                  </div>
                  <div className="portal-privacy-actions">
                    <button type="button" className="btn" onClick={handleExport}>Export My Data (JSON)</button>
                    <button type="button" className="btn btn-danger" onClick={handleDeleteAccount}>Delete Account</button>
                  </div>
                </section>
              )}
            </div>
          </div>
        ) : (
          <section className="portal-card" style={{ maxWidth: 480, margin: '24px auto', width: '100%' }}>
            <h2 className="portal-card-title">Loading your account…</h2>
            <p className="portal-card-desc">Fetching your profile and credit balance.</p>
          </section>
        )}
      </main>

      <PortalFooter />
    </div>
  );
}
