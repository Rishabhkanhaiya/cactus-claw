import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';

import { PilotOperations } from './PilotOperations';

type AdminRole = 'super_admin' | 'support' | 'analyst';

type Tab =
  | 'overview'
  | 'users'
  | 'invites'
  | 'leads'
  | 'billing'
  | 'sessions'
  | 'devices'
  | 'releases'
  | 'usage'
  | 'security'
  | 'audit';

interface AdminBillingOverview {
  razorpay: {
    keyConfigured: boolean;
    webhookConfigured: boolean;
    plansConfigured: {
      proMonthly: boolean;
      proAnnual: boolean;
      teamMonthly: boolean;
      teamAnnual: boolean;
    };
  };
  totalRevenueCents: number;
  activeSubscriptions: number;
  paidOrdersCount: number;
  subscriptions: Array<{
    id: string;
    userId: string;
    userEmail: string;
    externalId: string;
    planId: string;
    status: string;
    currentPeriodEnd: string | null;
    updatedAt: string;
  }>;
  invoices: Array<{
    id: string;
    userId: string;
    userEmail: string;
    invoiceId: string;
    amountPaidCents: number;
    currency: string;
    status: string;
    createdAt: string;
  }>;
  orders: Array<{
    id: string;
    userId: string;
    userEmail: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    kind: string;
    amountCents: number;
    currency: string;
    creditsMicros: number;
    status: string;
    createdAt: string;
  }>;
}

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

interface DailyMetricRow {
  date: string;
  signups: number;
  signInsSucceeded: number;
  signInsFailed: number;
  downloads: number;
  installs: number;
  aiRequests: number;
  tokens: number;
  costCents: number;
}

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  adminRole?: AdminRole | null;
  status?: 'active' | 'suspended';
  suspendedAt?: string | null;
  suspendedReason?: string | null;
  plan: string;
  creditBalanceCents?: number;
  createdAt: string;
}

interface AdminOrgRow {
  id: string;
  name: string;
  slug: string;
  planId: string;
  seatLimit: number;
  memberCount: number;
  createdAt: string;
}

interface AdminSessionRow {
  id: string;
  userId: string;
  userEmail: string;
  deviceName: string;
  userAgent: string;
  ipAddress: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

interface SignInEventRow {
  id: string;
  userId: string | null;
  emailAttempted: string;
  method: string;
  success: boolean;
  failureReason: string | null;
  deviceId: string | null;
  ipTruncated: string;
  userAgentCoarse: string;
  createdAt: string;
}

interface DeviceRow {
  id: string;
  deviceId: string;
  userId: string | null;
  userEmail: string | null;
  os: string;
  osVersion: string;
  arch: string;
  appVersion: string;
  buildHash: string;
  asarHash: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

interface InstallEventRow {
  id: string;
  deviceId: string;
  userId: string | null;
  userEmail: string | null;
  downloadEventId: string | null;
  downloadToken: string | null;
  os: string;
  appVersion: string;
  campaign: string | null;
  ipTruncated: string;
  createdAt: string;
}

interface DownloadEventRow {
  id: string;
  releaseId: string | null;
  downloadToken: string;
  version: string;
  platform: string;
  referrer: string | null;
  campaign: string | null;
  ipTruncated: string;
  userAgentCoarse: string;
  linkedUserId: string | null;
  linkedUserEmail: string | null;
  createdAt: string;
}

interface UsageEventRow {
  id: string;
  userId: string;
  userEmail: string;
  planId: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  costCents: number;
  estimated: boolean;
  aborted: boolean;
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
  adminRole?: AdminRole;
  action: string;
  targetUserId: string;
  ipAddress: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

interface StarterCreditsPolicy {
  enabled: boolean;
  starterCreditsMicros: number;
  dailyGlobalCapMicros: number;
  updatedBy?: string;
  updatedAt?: string | null;
}

interface InviteOnlyPolicy {
  requireInviteCode: boolean;
  tieStarterCreditsToInvite: boolean;
  updatedBy?: string;
  updatedAt?: string | null;
}

interface InviteRedemption {
  userId: string;
  email: string;
  redeemedAt: string;
}

interface AdminInviteCode {
  id: string;
  codePrefix: string;
  note: string;
  maxUses: number | null;
  usesCount: number;
  starterCreditsMicros: number | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdBy: string;
  createdAt: string;
  redemptions: InviteRedemption[];
}

interface RecoveryRequestRow {
  id: string;
  targetUserId: string;
  targetUserEmail?: string;
  requestedById: string;
  requestedByEmail: string;
  approvedById: string | null;
  approvedByEmail: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  expiresAt: string;
  createdAt: string;
  decidedAt: string | null;
}

function buildQuery(params: Record<string, string | boolean | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '' || v === false) continue;
    qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `?${s}` : '';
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
  const [adminRole, setAdminRole] = useState<AdminRole>('analyst');
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [requires2faSetup, setRequires2faSetup] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [pendingGoogleToken, setPendingGoogleToken] = useState('');
  const [googlePending, setGooglePending] = useState(false);
  const [loginTotpCode, setLoginTotpCode] = useState('');
  const [loginUseBackupCode, setLoginUseBackupCode] = useState(false);
  const [loginError, setLoginError] = useState('');

  // 2FA setup enrollment + backup codes state
  const [setupSecret, setSetupSecret] = useState('');
  const [setupOtpAuthUri, setSetupOtpAuthUri] = useState('');
  const [setupQrDataUrl, setSetupQrDataUrl] = useState('');
  const [setupCode, setSetupCode] = useState('');
  const [setupError, setSetupError] = useState('');
  const [showOptional2fa, setShowOptional2fa] = useState(false);
  const [generatedBackupCodes, setGeneratedBackupCodes] = useState<string[]>([]);
  const [remainingBackupCodes, setRemainingBackupCodes] = useState<number | null>(null);

  const [tab, setTab] = useState<Tab>('overview');
  const [banner, setBanner] = useState('');

  // Overview + Daily metrics + Starter credits policy
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [dailyDays, setDailyDays] = useState(30);
  const [dailyMetrics, setDailyMetrics] = useState<DailyMetricRow[]>([]);
  const [starterPolicy, setStarterPolicy] = useState<StarterCreditsPolicy | null>(null);
  const [starterEnabled, setStarterEnabled] = useState(true);
  const [starterCreditsMicros, setStarterCreditsMicros] = useState('500000');
  const [starterDailyCapMicros, setStarterDailyCapMicros] = useState('25000000');

  // Users, Orgs & Break-Glass 2FA Recovery
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [orgs, setOrgs] = useState<AdminOrgRow[]>([]);
  const [recoveryRequests, setRecoveryRequests] = useState<RecoveryRequestRow[]>([]);
  const [recoveryTargetId, setRecoveryTargetId] = useState('');
  const [recoveryReason, setRecoveryReason] = useState('Lost authenticator device');
  const [userQ, setUserQ] = useState('');
  const [userPlanFilter, setUserPlanFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');
  const [userFrom, setUserFrom] = useState('');
  const [userTo, setUserTo] = useState('');

  // Invites
  const [invitePolicy, setInvitePolicy] = useState<InviteOnlyPolicy | null>(null);
  const [requireInviteCode, setRequireInviteCode] = useState(false);
  const [tieStarterCreditsToInvite, setTieStarterCreditsToInvite] = useState(false);
  const [invites, setInvites] = useState<AdminInviteCode[]>([]);
  const [leads, setLeads] = useState<Array<{ id: string; topic: string; name: string; workEmail: string; company: string; useCase: string; status: string; notes: string; createdAt: string }>>([]);
  const [leadFilter, setLeadFilter] = useState<string>('');
  const [newInvCode, setNewInvCode] = useState('');
  const [newInvNote, setNewInvNote] = useState('');
  const [newInvMaxUses, setNewInvMaxUses] = useState('1');
  const [newInvCredits, setNewInvCredits] = useState('');
  const [newInvExpires, setNewInvExpires] = useState('');
  const [createdInvitePlaintext, setCreatedInvitePlaintext] = useState('');

  // Suspend / Credit modals
  const [creditTargetId, setCreditTargetId] = useState('');
  const [creditCents, setCreditCents] = useState('500');
  const [creditReason, setCreditReason] = useState('Promotional grant');
  const [suspendTargetId, setSuspendTargetId] = useState('');
  const [suspendReason, setSuspendReason] = useState('Policy / billing review');

  // Sessions & Sign-Ins
  const [sessions, setSessions] = useState<AdminSessionRow[]>([]);
  const [sessUserId, setSessUserId] = useState('');
  const [sessActiveOnly, setSessActiveOnly] = useState(true);
  const [signIns, setSignIns] = useState<SignInEventRow[]>([]);
  const [signInQ, setSignInQ] = useState('');
  const [signInSuccess, setSignInSuccess] = useState('');
  const [signInMethod, setSignInMethod] = useState('');
  const [signInFrom, setSignInFrom] = useState('');
  const [signInTo, setSignInTo] = useState('');

  // Devices & Installs
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [devOs, setDevOs] = useState('');
  const [devVersion, setDevVersion] = useState('');
  const [devQ, setDevQ] = useState('');
  const [installs, setInstalls] = useState<InstallEventRow[]>([]);
  const [instOs, setInstOs] = useState('');
  const [instVersion, setInstVersion] = useState('');
  const [instLinkedOnly, setInstLinkedOnly] = useState(false);

  // Releases & Downloads
  const [releases, setReleases] = useState<ClientRelease[]>([]);
  const [billingData, setBillingData] = useState<AdminBillingOverview | null>(null);
  const [downloads, setDownloads] = useState<DownloadEventRow[]>([]);
  const [dlPlatform, setDlPlatform] = useState('');
  const [dlVersion, setDlVersion] = useState('');
  const [dlCampaign, setDlCampaign] = useState('');
  const [dlFrom, setDlFrom] = useState('');
  const [dlTo, setDlTo] = useState('');
  const [relVersion, setRelVersion] = useState('2026.12.22');
  const [relPlatform, setRelPlatform] = useState<'win32' | 'darwin' | 'linux' | 'all'>('win32');
  const [relBuildHash, setRelBuildHash] = useState('');
  const [relAsarHash, setRelAsarHash] = useState('');
  const [relDownloadUrl, setRelDownloadUrl] = useState('');
  const [relSha256, setRelSha256] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [showRelAdvanced, setShowRelAdvanced] = useState(false);

  // Usage Log
  const [usageRows, setUsageRows] = useState<UsageEventRow[]>([]);
  const [usageUserId, setUsageUserId] = useState('');
  const [usageProvider, setUsageProvider] = useState('');
  const [usageModel, setUsageModel] = useState('');
  const [usageFrom, setUsageFrom] = useState('');
  const [usageTo, setUsageTo] = useState('');

  // Security & Audit
  const [tamperLogs, setTamperLogs] = useState<TamperLog[]>([]);
  const [errors, setErrors] = useState<ErrorReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const canSupport = adminRole === 'support' || adminRole === 'super_admin';
  const canSuper = adminRole === 'super_admin';

  const loadOverview = useCallback(async (days = dailyDays) => {
    const [ov, daily, sc] = await Promise.all([
      apiJson<{ overview: OverviewStats }>('/admin/overview'),
      apiJson<{ metrics: DailyMetricRow[] }>(`/admin/metrics/daily?days=${days}`),
      apiJson<{ policy: StarterCreditsPolicy }>('/admin/settings/starter-credits').catch(() => null),
    ]);
    setOverview(ov.overview);
    setDailyMetrics(daily.metrics);
    if (sc?.policy) {
      setStarterPolicy(sc.policy);
      setStarterEnabled(sc.policy.enabled);
      setStarterCreditsMicros(String(sc.policy.starterCreditsMicros));
      setStarterDailyCapMicros(String(sc.policy.dailyGlobalCapMicros));
    }
  }, [dailyDays]);

  const loadUsers = useCallback(async () => {
    const qs = buildQuery({
      limit: 100,
      q: userQ,
      plan: userPlanFilter,
      status: userStatusFilter,
      from: userFrom,
      to: userTo,
    });
    const [us, orgRes, recRes] = await Promise.all([
      apiJson<{ users: AdminUser[] }>(`/admin/users${qs}`),
      apiJson<{ organizations: AdminOrgRow[] }>('/admin/orgs?limit=100').catch(() => ({ organizations: [] })),
      apiJson<{ requests: RecoveryRequestRow[] }>('/admin/users/2fa/recovery-requests?limit=50').catch(() => ({ requests: [] })),
    ]);
    setUsers(us.users);
    setOrgs(orgRes.organizations);
    setRecoveryRequests(recRes.requests);
  }, [userQ, userPlanFilter, userStatusFilter, userFrom, userTo]);

  const loadInvites = useCallback(async () => {
    const [polRes, invRes] = await Promise.all([
      apiJson<{ policy: InviteOnlyPolicy }>('/admin/settings/invites').catch(() => null),
      apiJson<{ invites: AdminInviteCode[] }>('/admin/invites?limit=100'),
    ]);
    if (polRes?.policy) {
      setInvitePolicy(polRes.policy);
      setRequireInviteCode(polRes.policy.requireInviteCode);
      setTieStarterCreditsToInvite(polRes.policy.tieStarterCreditsToInvite);
    }
    setInvites(invRes.invites);
  }, []);

  const loadSessionsAndSignIns = useCallback(async () => {
    const sessQs = buildQuery({ limit: 100, userId: sessUserId, activeOnly: sessActiveOnly ? 'true' : undefined });
    const signInQs = buildQuery({
      limit: 100,
      q: signInQ,
      success: signInSuccess,
      method: signInMethod,
      from: signInFrom,
      to: signInTo,
    });
    const [sRes, siRes] = await Promise.all([
      apiJson<{ sessions: AdminSessionRow[] }>(`/admin/sessions${sessQs}`),
      apiJson<{ signIns: SignInEventRow[] }>(`/admin/sign-ins${signInQs}`),
    ]);
    setSessions(sRes.sessions);
    setSignIns(siRes.signIns);
  }, [sessUserId, sessActiveOnly, signInQ, signInSuccess, signInMethod, signInFrom, signInTo]);

  const loadDevicesAndInstalls = useCallback(async () => {
    const devQs = buildQuery({ limit: 100, os: devOs, appVersion: devVersion, q: devQ });
    const instQs = buildQuery({
      limit: 100,
      os: instOs,
      appVersion: instVersion,
      linkedOnly: instLinkedOnly ? 'true' : undefined,
    });
    const [dRes, iRes] = await Promise.all([
      apiJson<{ devices: DeviceRow[] }>(`/admin/devices${devQs}`),
      apiJson<{ installs: InstallEventRow[] }>(`/admin/installs${instQs}`),
    ]);
    setDevices(dRes.devices);
    setInstalls(iRes.installs);
  }, [devOs, devVersion, devQ, instOs, instVersion, instLinkedOnly]);

  const loadReleasesAndDownloads = useCallback(async () => {
    const dlQs = buildQuery({
      limit: 100,
      platform: dlPlatform,
      version: dlVersion,
      campaign: dlCampaign,
      from: dlFrom,
      to: dlTo,
    });
    const [rRes, dlRes] = await Promise.all([
      apiJson<{ releases: ClientRelease[] }>('/admin/releases?limit=50'),
      apiJson<{ downloads: DownloadEventRow[] }>(`/admin/downloads${dlQs}`),
    ]);
    setReleases(rRes.releases);
    setDownloads(dlRes.downloads);
  }, [dlPlatform, dlVersion, dlCampaign, dlFrom, dlTo]);

  const loadUsage = useCallback(async () => {
    const qs = buildQuery({
      limit: 100,
      userId: usageUserId,
      provider: usageProvider,
      model: usageModel,
      from: usageFrom,
      to: usageTo,
    });
    const res = await apiJson<{ usage: UsageEventRow[] }>(`/admin/usage${qs}`);
    setUsageRows(res.usage);
  }, [usageUserId, usageProvider, usageModel, usageFrom, usageTo]);

  const loadSecurity = useCallback(async () => {
    const [tamps, errs] = await Promise.all([
      apiJson<{ logs: TamperLog[] }>('/admin/tamper-logs?limit=50'),
      apiJson<{ reports: ErrorReport[] }>('/admin/error-reports?limit=50'),
    ]);
    setTamperLogs(tamps.logs);
    setErrors(errs.reports);
  }, []);

  const loadAudit = useCallback(async () => {
    const res = await apiJson<{ logs: AuditLog[] }>('/admin/audit-logs?limit=100');
    setAuditLogs(res.logs);
  }, []);

  const loadLeads = useCallback(async (statusFilter?: string) => {
    const q = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    const res = await apiJson<{ leads: Array<{ id: string; topic: string; name: string; workEmail: string; company: string; useCase: string; status: string; notes: string; createdAt: string }> }>(`/admin/leads${q}`);
    setLeads(res.leads);
  }, []);

  const loadTab = useCallback(async (targetTab: Tab) => {
    try {
      if (targetTab === 'overview') await loadOverview();
      else if (targetTab === 'users') await loadUsers();
      else if (targetTab === 'invites') await loadInvites();
      else if (targetTab === 'leads') await loadLeads(leadFilter || undefined);
      else if (targetTab === 'billing') setBillingData(await apiJson<AdminBillingOverview>('/admin/billing'));
      else if (targetTab === 'sessions') await loadSessionsAndSignIns();
      else if (targetTab === 'devices') await loadDevicesAndInstalls();
      else if (targetTab === 'releases') await loadReleasesAndDownloads();
      else if (targetTab === 'usage') await loadUsage();
      else if (targetTab === 'security') await loadSecurity();
      else if (targetTab === 'audit') await loadAudit();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : String(e));
    }
  }, [loadOverview, loadUsers, loadInvites, loadSessionsAndSignIns, loadDevicesAndInstalls, loadReleasesAndDownloads, loadUsage, loadSecurity, loadAudit]);

  const start2faSetup = useCallback(async () => {
    setSetupError('');
    try {
      const res = await apiJson<{ secret: string; otpauthUri: string }>('/admin/auth/2fa/setup', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setSetupSecret(res.secret);
      setSetupOtpAuthUri(res.otpauthUri);
      const qr = await QRCode.toDataURL(res.otpauthUri, { width: 200, margin: 2 });
      setSetupQrDataUrl(qr);
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Failed to initialize 2FA setup');
    }
  }, []);

  useEffect(() => {
    apiJson<{
      email: string;
      adminRole?: AdminRole;
      totpEnabled?: boolean;
      requires2faSetup?: boolean;
      remainingBackupCodes?: number;
    }>('/admin/auth/me')
      .then((me) => {
        setAdminEmail(me.email);
        setAdminRole(me.adminRole ?? 'super_admin');
        setTotpEnabled(Boolean(me.totpEnabled));
        setRequires2faSetup(Boolean(me.requires2faSetup));
        setRemainingBackupCodes(me.remainingBackupCodes ?? null);
        if (me.requires2faSetup) {
          return start2faSetup();
        }
        return loadOverview(30);
      })
      .catch(() => setAdminEmail(null))
      .finally(() => setCheckingAuth(false));
  }, [loadOverview, start2faSetup]);

  useEffect(() => {
    if (adminEmail && !requires2faSetup) {
      void loadTab(tab);
    }
  }, [adminEmail, requires2faSetup, tab, loadTab]);

  useEffect(() => {
    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash) return;
    const hp = new URLSearchParams(rawHash);
    const idToken = hp.get('id_token');
    const oauthErr = hp.get('error');
    if ((idToken || oauthErr) && window.opener) {
      window.opener.postMessage(
        idToken ? { type: 'cactus_admin_google_id_token', idToken } : { type: 'cactus_admin_google_error', error: oauthErr },
        window.location.origin,
      );
      window.close();
    }
  }, []);

  async function submitGoogleAuth(idToken: string, otp?: { totpCode?: string; backupCode?: string }) {
    setLoginError('');
    setGooglePending(true);
    try {
      const resp = await fetch('/admin/auth/google', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ idToken, ...otp }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        if (data.code === 'totp_required') {
          setPendingGoogleToken(idToken);
          setLoginError('');
          return;
        }
        throw new Error(data.error || `HTTP ${resp.status}`);
      }
      setAdminEmail(data.admin.email);
      setAdminRole(data.admin.adminRole ?? 'super_admin');
      setTotpEnabled(Boolean(data.admin.totpEnabled));
      setRequires2faSetup(Boolean(data.requires2faSetup));
      setPendingGoogleToken('');
      setLoginTotpCode('');
      if (data.requires2faSetup) {
        await start2faSetup();
      } else {
        await loadOverview(dailyDays);
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setGooglePending(false);
    }
  }

  async function handleGoogleLogin() {
    setLoginError('');
    setGooglePending(true);
    try {
      const cfgResp = await fetch('/admin/auth/google/config', { credentials: 'include' });
      const cfg = (await cfgResp.json().catch(() => ({}))) as { enabled?: boolean; clientId?: string | null };
      if (!cfgResp.ok || !cfg.enabled || !cfg.clientId) {
        setLoginError('Google Sign-In is not configured on the admin server.');
        return;
      }
      const nonce = crypto.randomUUID();
      const redirectUri = `${window.location.origin}/admin`;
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
        'cactus_admin_google_oauth',
        'width=500,height=620',
      );
      if (!popup) {
        setLoginError('Allow pop-ups to sign in with Google.');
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
          if (!payload || (payload.type !== 'cactus_admin_google_id_token' && payload.type !== 'cactus_admin_google_error')) return;
          window.clearInterval(timer);
          window.removeEventListener('message', onMessage);
          if (payload.type === 'cactus_admin_google_error' || !payload.idToken) {
            setLoginError(payload.error ? `Google Sign-In cancelled (${payload.error}).` : 'Google Sign-In cancelled.');
            resolve();
            return;
          }
          await submitGoogleAuth(payload.idToken);
          resolve();
        }
        window.addEventListener('message', onMessage);
      });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setGooglePending(false);
    }
  }

  async function handleOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingGoogleToken || !loginTotpCode.trim()) return;
    await submitGoogleAuth(
      pendingGoogleToken,
      loginUseBackupCode ? { backupCode: loginTotpCode.trim() } : { totpCode: loginTotpCode.trim() },
    );
  }

  async function submitEnable2fa(e: React.FormEvent) {
    e.preventDefault();
    setSetupError('');
    try {
      const res = await apiJson<{ backupCodes?: string[] }>('/admin/auth/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ totpCode: setupCode.trim() }),
      });
      setTotpEnabled(true);
      setRequires2faSetup(false);
      setShowOptional2fa(false);
      setSetupCode('');
      setSetupSecret('');
      setSetupOtpAuthUri('');
      if (res.backupCodes && res.backupCodes.length > 0) {
        setGeneratedBackupCodes(res.backupCodes);
        setRemainingBackupCodes(res.backupCodes.length);
      }
      setBanner('TOTP 2FA enabled on your admin account.');
      await loadOverview(dailyDays);
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Invalid TOTP verification code');
    }
  }

  async function regenerateBackupCodes() {
    try {
      const res = await apiJson<{ backupCodes: string[] }>('/admin/auth/2fa/backup-codes/regenerate', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setGeneratedBackupCodes(res.backupCodes);
      setRemainingBackupCodes(res.backupCodes.length);
      setBanner('Generated 8 fresh backup codes. Save them now.');
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function saveInvitePolicy(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiJson<{ policy: InviteOnlyPolicy }>('/admin/settings/invites', {
        method: 'POST',
        body: JSON.stringify({ requireInviteCode, tieStarterCreditsToInvite }),
      });
      setInvitePolicy(res.policy);
      setBanner('Updated invite policy.');
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function createInvite(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiJson<{ invite: AdminInviteCode; code: string }>('/admin/invites', {
        method: 'POST',
        body: JSON.stringify({
          code: newInvCode.trim() || undefined,
          note: newInvNote.trim(),
          maxUses: newInvMaxUses.trim() ? Number(newInvMaxUses) : null,
          starterCreditsMicros: newInvCredits.trim() ? Number(newInvCredits) : null,
          expiresAt: newInvExpires.trim() ? new Date(newInvExpires).toISOString() : null,
        }),
      });
      setCreatedInvitePlaintext(res.code);
      setNewInvCode('');
      setNewInvNote('');
      setBanner(`Created invite ${res.invite.codePrefix}...`);
      await loadInvites();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function revokeInvite(inviteId: string) {
    try {
      await apiJson(`/admin/invites/${encodeURIComponent(inviteId)}/revoke`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setBanner('Invite code revoked.');
      await loadInvites();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function submitRecoveryRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!recoveryTargetId) return;
    try {
      await apiJson(`/admin/users/${encodeURIComponent(recoveryTargetId)}/2fa/recovery/request`, {
        method: 'POST',
        body: JSON.stringify({ reason: recoveryReason }),
      });
      setBanner('Break-glass 2FA recovery request created (requires a second super_admin approval).');
      setRecoveryTargetId('');
      await loadUsers();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function approveRecoveryRequest(targetUserId: string, requestId: string) {
    try {
      await apiJson(
        `/admin/users/${encodeURIComponent(targetUserId)}/2fa/recovery/${encodeURIComponent(requestId)}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      );
      setBanner('Break-glass 2FA recovery approved; target admin 2FA reset and sessions revoked.');
      await loadUsers();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleLogout() {
    await apiJson('/admin/auth/logout', { method: 'POST' });
    setAdminEmail(null);
    setRequires2faSetup(false);
    setShowOptional2fa(false);
  }

  async function saveStarterCreditsPolicy(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiJson<{ policy: StarterCreditsPolicy }>('/admin/settings/starter-credits', {
        method: 'POST',
        body: JSON.stringify({
          enabled: starterEnabled,
          starterCreditsMicros: Number(starterCreditsMicros),
          dailyGlobalCapMicros: Number(starterDailyCapMicros),
        }),
      });
      setStarterPolicy(res.policy);
      setBanner('Updated starter credits policy.');
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function changePlan(userId: string, plan: 'free' | 'pro' | 'team') {
    try {
      await apiJson(`/admin/users/${encodeURIComponent(userId)}/plan`, {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      setBanner(`Updated plan to ${plan}`);
      await loadUsers();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : String(e));
    }
  }

  async function changeAdminRole(userId: string, nextRole: AdminRole | null) {
    try {
      await apiJson(`/admin/users/${encodeURIComponent(userId)}/admin-role`, {
        method: 'POST',
        body: JSON.stringify({ adminRole: nextRole }),
      });
      setBanner(`Updated admin role to ${nextRole ?? 'none'}`);
      await loadUsers();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : String(e));
    }
  }

  async function submitCredits(e: React.FormEvent) {
    e.preventDefault();
    if (!creditTargetId) return;
    try {
      await apiJson(`/admin/users/${encodeURIComponent(creditTargetId)}/credits`, {
        method: 'POST',
        body: JSON.stringify({ amountCents: Number(creditCents), reason: creditReason }),
      });
      setBanner('Credit adjustment recorded in ledger.');
      setCreditTargetId('');
      await loadUsers();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : String(e));
    }
  }

  async function submitSuspend(e: React.FormEvent) {
    e.preventDefault();
    if (!suspendTargetId) return;
    try {
      const res = await apiJson<{ revokedSessionsCount?: number }>(
        `/admin/users/${encodeURIComponent(suspendTargetId)}/suspend`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: suspendReason }),
        },
      );
      setBanner(`User suspended (${res.revokedSessionsCount ?? 0} sessions revoked).`);
      setSuspendTargetId('');
      await loadUsers();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function reactivateUser(userId: string) {
    try {
      await apiJson(`/admin/users/${encodeURIComponent(userId)}/reactivate`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setBanner('User account reactivated.');
      await loadUsers();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function revokeSession(sessionId: string) {
    try {
      await apiJson(`/admin/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
      setBanner('Session revoked.');
      await loadSessionsAndSignIns();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function publishRelease(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiJson('/admin/releases', {
        method: 'POST',
        body: JSON.stringify({
          version: relVersion,
          platform: relPlatform,
          buildHash: relBuildHash,
          asarHash: relAsarHash,
          downloadUrl: relDownloadUrl.trim(),
          sha256: relSha256.trim().toLowerCase(),
          releaseNotes: relNotes,
          status: 'active',
        }),
      });
      setBanner(`Published release ${relVersion} (${relPlatform})`);
      await loadReleasesAndDownloads();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
  }

  async function toggleReleaseStatus(id: string, status: 'active' | 'deprecated' | 'revoked') {
    try {
      await apiJson(`/admin/releases/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadReleasesAndDownloads();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : String(err));
    }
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
            <span>CactusClaw Admin</span>
          </div>
          <p className="muted">
            {pendingGoogleToken
              ? 'Enter your 6-digit authenticator OTP to complete sign-in.'
              : 'Sign in with your authorized administrator Google account and OTP.'}
          </p>

          {!pendingGoogleToken ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
              disabled={googlePending}
              onClick={() => void handleGoogleLogin()}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#FFFFFF" d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
              </svg>
              <span>{googlePending ? 'Connecting...' : 'Continue with Google'}</span>
            </button>
          ) : (
            <form onSubmit={handleOtpSubmit}>
              <input
                type="text"
                inputMode={loginUseBackupCode ? 'text' : 'numeric'}
                autoComplete="one-time-code"
                maxLength={16}
                autoFocus
                placeholder={loginUseBackupCode ? 'Single-use backup code (XXXX-XXXX)' : '6-digit authenticator OTP'}
                value={loginTotpCode}
                onChange={(e) => setLoginTotpCode(e.target.value)}
                required
              />
              <label className="row" style={{ fontSize: 12, marginBottom: 12 }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto', margin: 0 }}
                  checked={loginUseBackupCode}
                  onChange={(e) => setLoginUseBackupCode(e.target.checked)}
                />
                Use a backup code instead of authenticator app
              </label>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={googlePending}>
                {googlePending ? 'Verifying...' : 'Verify OTP & Sign In'}
              </button>
              <button
                type="button"
                className="btn"
                style={{ width: '100%', marginTop: 8 }}
                disabled={googlePending}
                onClick={() => {
                  setPendingGoogleToken('');
                  setLoginTotpCode('');
                  setLoginError('');
                }}
              >
                Use a different Google account
              </button>
            </form>
          )}

          {loginError && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 12 }}>{loginError}</p>}
        </div>
      </div>
    );
  }

  if (requires2faSetup || showOptional2fa) {
    return (
      <div className="login-wrap">
        <div className="card login-card" style={{ maxWidth: 480 }}>
          <div className="brand" style={{ paddingLeft: 0 }}>
            <span className="brand-dot" />
            <span>Two-Factor Authentication Setup</span>
          </div>
          <p className="muted">
            {requires2faSetup
              ? 'Your admin role requires TOTP 2FA enrollment before accessing operations.'
              : 'Enroll your authenticator app for TOTP 2FA.'}
          </p>
          {setupSecret ? (
            <>
              <div style={{ marginBottom: 14 }}>
                <div className="muted" style={{ marginBottom: 8 }}>Account: {adminEmail}</div>
                {setupQrDataUrl && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
                    <div style={{ background: '#FFFFFF', padding: 10, borderRadius: 12, display: 'inline-block' }}>
                      <img src={setupQrDataUrl} alt="Scan 2FA QR Code" width={200} height={200} style={{ display: 'block' }} />
                    </div>
                  </div>
                )}
                <div className="muted" style={{ marginBottom: 4 }}>Or enter Manual Setup Key (Base32):</div>
                <div className="mono" style={{ padding: 10, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, wordBreak: 'break-all' }}>
                  {setupSecret}
                </div>
              </div>
              <div style={{ marginBottom: 14 }}>
                <div className="muted" style={{ marginBottom: 4 }}>Authenticator URI (otpauth://):</div>
                <div className="mono" style={{ padding: 10, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, wordBreak: 'break-all', fontSize: 11 }}>
                  {setupOtpAuthUri}
                </div>
              </div>
              <form onSubmit={submitEnable2fa}>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  placeholder="Enter 6-digit code from authenticator"
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value)}
                  required
                />
                <div className="row">
                  <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Verify &amp; Enable 2FA</button>
                  {!requires2faSetup && (
                    <button type="button" className="btn" onClick={() => setShowOptional2fa(false)}>Cancel</button>
                  )}
                  <button type="button" className="btn" onClick={handleLogout}>Sign Out</button>
                </div>
              </form>
            </>
          ) : (
            <div className="row">
              <button className="btn btn-primary" onClick={() => void start2faSetup()}>Generate 2FA Secret</button>
              <button className="btn" onClick={handleLogout}>Sign Out</button>
            </div>
          )}
          {setupError && <p style={{ color: 'var(--danger)', fontSize: 13 }}>{setupError}</p>}
        </div>
      </div>
    );
  }

  const dailyTotals = dailyMetrics.reduce(
    (acc, d) => ({
      signups: acc.signups + d.signups,
      signInsSucceeded: acc.signInsSucceeded + d.signInsSucceeded,
      signInsFailed: acc.signInsFailed + d.signInsFailed,
      downloads: acc.downloads + d.downloads,
      installs: acc.installs + d.installs,
      aiRequests: acc.aiRequests + d.aiRequests,
      tokens: acc.tokens + d.tokens,
      costCents: acc.costCents + d.costCents,
    }),
    { signups: 0, signInsSucceeded: 0, signInsFailed: 0, downloads: 0, installs: 0, aiRequests: 0, tokens: 0, costCents: 0 },
  );

  return (
    <div className="layout">
      <aside>
        <div className="brand">
          <span className="brand-dot" />
          <span>CactusClaw Ops</span>
        </div>
        <button className={`nav ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>Overview + Daily Metrics</button>
        <button className={`nav ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>Users &amp; Orgs</button>
        <button className={`nav ${tab === 'invites' ? 'active' : ''}`} onClick={() => setTab('invites')}>Invites &amp; Access</button>
        <button className={`nav ${tab === 'leads' ? 'active' : ''}`} onClick={() => setTab('leads')}>Early Access Leads</button>
        <button className={`nav ${tab === 'billing' ? 'active' : ''}`} onClick={() => setTab('billing')}>Billing &amp; Payments</button>
        <button className={`nav ${tab === 'sessions' ? 'active' : ''}`} onClick={() => setTab('sessions')}>Sessions &amp; Sign-Ins</button>
        <button className={`nav ${tab === 'devices' ? 'active' : ''}`} onClick={() => setTab('devices')}>Devices &amp; Installs</button>
        <button className={`nav ${tab === 'releases' ? 'active' : ''}`} onClick={() => setTab('releases')}>Releases &amp; Downloads</button>
        <button className={`nav ${tab === 'usage' ? 'active' : ''}`} onClick={() => setTab('usage')}>Usage Log</button>
        <button className={`nav ${tab === 'security' ? 'active' : ''}`} onClick={() => setTab('security')}>Security &amp; Error Reports</button>
        <button className={`nav ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>Audit Logs</button>
        <div style={{ marginTop: 'auto', padding: '12px 8px' }}>
          <div className="muted" style={{ marginBottom: 6 }}>{adminEmail}</div>
          <div className="row" style={{ marginBottom: 10 }}>
            <span className={`pill ${adminRole}`}>{adminRole.replace('_', ' ')}</span>
            <span className={`pill ${totpEnabled ? 'active' : 'deprecated'}`}>{totpEnabled ? '2FA On' : '2FA Off'}</span>
          </div>
          {totpEnabled ? (
            <button
              className="btn"
              style={{ width: '100%', marginBottom: 8 }}
              onClick={() => void regenerateBackupCodes()}
            >
              Regenerate Backup Codes{remainingBackupCodes !== null ? ` (${remainingBackupCodes})` : ''}
            </button>
          ) : (
            <button
              className="btn"
              style={{ width: '100%', marginBottom: 8 }}
              onClick={() => {
                setShowOptional2fa(true);
                void start2faSetup();
              }}
            >
              Enable 2FA
            </button>
          )}
          <button className="btn" style={{ width: '100%' }} onClick={handleLogout}>Sign Out</button>
        </div>
      </aside>

      <main>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
          <div className="row">
            <h1 style={{ margin: 0, fontSize: 22 }}>Company Operations Console</h1>
            <span className={`pill ${adminRole}`}>{adminRole}</span>
            {!canSupport && <span className="pill analyst">Read-only mode</span>}
          </div>
          <div className="row">
            {banner && <span className="pill active">{banner}</span>}
            <button className="btn" onClick={() => void loadTab(tab)}>Refresh</button>
          </div>
        </div>

        {generatedBackupCodes.length > 0 && (
          <div className="card" style={{ borderColor: 'var(--warn)' }}>
            <div className="card-header">
              <h3>Single-Use Backup Codes (Shown Once — Save Now)</h3>
              <button className="btn" onClick={() => setGeneratedBackupCodes([])}>I Have Saved These Codes</button>
            </div>
            <p className="muted">Each code can be used once to sign in if your authenticator app is unavailable.</p>
            <div className="row" style={{ gap: 12 }}>
              {generatedBackupCodes.map((c) => (
                <span key={c} className="pill mono" style={{ padding: '6px 10px', fontSize: 13 }}>{c}</span>
              ))}
            </div>
          </div>
        )}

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

            <div className="card">
              <div className="card-header">
                <h3>Starter Credits Policy</h3>
                <span className={`pill ${starterEnabled ? 'active' : 'revoked'}`}>
                  {starterEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>
              <form className="row" onSubmit={saveStarterCreditsPolicy}>
                <label className="row" style={{ fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={starterEnabled}
                    disabled={!canSuper}
                    onChange={(e) => setStarterEnabled(e.target.checked)}
                  />
                  Grant starter credits on verified signup
                </label>
                <label style={{ fontSize: 12 }}>
                  <span className="muted">Starter Grant (micros, ${(Number(starterCreditsMicros || 0) / 1_000_000).toFixed(2)}):</span><br />
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    disabled={!canSuper}
                    value={starterCreditsMicros}
                    onChange={(e) => setStarterCreditsMicros(e.target.value)}
                  />
                </label>
                <label style={{ fontSize: 12 }}>
                  <span className="muted">Daily Global Cap (micros, ${(Number(starterDailyCapMicros || 0) / 1_000_000).toFixed(2)}):</span><br />
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    disabled={!canSuper}
                    value={starterDailyCapMicros}
                    onChange={(e) => setStarterDailyCapMicros(e.target.value)}
                  />
                </label>
                {canSuper && (
                  <button type="submit" className="btn btn-primary">Save Policy</button>
                )}
              </form>
              {starterPolicy && (
                <div className="muted" style={{ marginTop: 8 }}>
                  Updated by: {starterPolicy.updatedBy || 'env-default'}
                  {starterPolicy.updatedAt ? ` at ${starterPolicy.updatedAt}` : ''}
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h3>Daily Counts Summary (Last {dailyDays} Days)</h3>
                <div className="row">
                  <select value={dailyDays} onChange={(e) => {
                    const next = Number(e.target.value);
                    setDailyDays(next);
                    void loadOverview(next);
                  }}>
                    <option value={7}>Last 7 days</option>
                    <option value={30}>Last 30 days</option>
                    <option value={90}>Last 90 days</option>
                  </select>
                </div>
              </div>
              <div className="kpis" style={{ marginBottom: 14 }}>
                <div className="card"><div className="muted">Signups</div><div className="kpi-val">{dailyTotals.signups}</div></div>
                <div className="card"><div className="muted">Sign-Ins OK / Fail</div><div className="kpi-val">{dailyTotals.signInsSucceeded} / {dailyTotals.signInsFailed}</div></div>
                <div className="card"><div className="muted">Downloads</div><div className="kpi-val">{dailyTotals.downloads}</div></div>
                <div className="card"><div className="muted">Installs</div><div className="kpi-val">{dailyTotals.installs}</div></div>
                <div className="card"><div className="muted">AI Requests</div><div className="kpi-val">{dailyTotals.aiRequests}</div></div>
                <div className="card"><div className="muted">Period Spend</div><div className="kpi-val">${(dailyTotals.costCents / 100).toFixed(2)}</div></div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Date (UTC)</th>
                    <th>Signups</th>
                    <th>Sign-Ins OK</th>
                    <th>Sign-Ins Failed</th>
                    <th>Downloads</th>
                    <th>Installs</th>
                    <th>AI Requests</th>
                    <th>Tokens</th>
                    <th>Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyMetrics.map((d) => (
                    <tr key={d.date}>
                      <td className="mono">{d.date}</td>
                      <td>{d.signups}</td>
                      <td>{d.signInsSucceeded}</td>
                      <td>{d.signInsFailed}</td>
                      <td>{d.downloads}</td>
                      <td>{d.installs}</td>
                      <td>{d.aiRequests}</td>
                      <td>{d.tokens.toLocaleString()}</td>
                      <td>${(d.costCents / 100).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'users' && (
          <>
            <div className="card">
              <div className="card-header">
                <h3>Users</h3>
                <a
                  className="btn"
                  href={`/admin/export/users.csv${buildQuery({ q: userQ, plan: userPlanFilter, status: userStatusFilter, from: userFrom, to: userTo })}`}
                >
                  Export Users CSV
                </a>
              </div>
              <div className="filter-bar">
                <input placeholder="Search email or name..." value={userQ} onChange={(e) => setUserQ(e.target.value)} style={{ minWidth: 210 }} />
                <select value={userPlanFilter} onChange={(e) => setUserPlanFilter(e.target.value)}>
                  <option value="">All plans</option>
                  <option value="free">free</option>
                  <option value="pro">pro</option>
                  <option value="team">team</option>
                </select>
                <select value={userStatusFilter} onChange={(e) => setUserStatusFilter(e.target.value)}>
                  <option value="">All statuses</option>
                  <option value="active">active</option>
                  <option value="suspended">suspended</option>
                </select>
                <input type="date" value={userFrom} onChange={(e) => setUserFrom(e.target.value)} title="From date" />
                <input type="date" value={userTo} onChange={(e) => setUserTo(e.target.value)} title="To date" />
                <button className="btn btn-blue" onClick={() => void loadUsers()}>Apply Filters</button>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Plan</th>
                    <th>Admin Role</th>
                    <th>Credits</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const isSuspended = u.status === 'suspended';
                    return (
                      <tr key={u.id}>
                        <td>{u.email}</td>
                        <td>{u.name || '—'}</td>
                        <td>
                          <span className={`pill ${isSuspended ? 'suspended' : 'active'}`}>{u.status ?? 'active'}</span>
                          {u.suspendedReason && <div className="muted" style={{ fontSize: 11 }}>{u.suspendedReason}</div>}
                        </td>
                        <td><span className="pill">{u.plan}</span></td>
                        <td>{u.adminRole ? <span className={`pill ${u.adminRole}`}>{u.adminRole}</span> : '—'}</td>
                        <td>${((u.creditBalanceCents ?? 0) / 100).toFixed(2)}</td>
                        <td className="row">
                          {canSuper && (
                            <>
                              <button className="btn" onClick={() => void changePlan(u.id, 'free')}>Free</button>
                              <button className="btn btn-blue" onClick={() => void changePlan(u.id, 'pro')}>Pro</button>
                              <button className="btn btn-primary" onClick={() => void changePlan(u.id, 'team')}>Team</button>
                              <select
                                aria-label={`Admin role for ${u.email}`}
                                value={u.adminRole ?? ''}
                                onChange={(e) => void changeAdminRole(u.id, (e.target.value || null) as AdminRole | null)}
                              >
                                <option value="">user</option>
                                <option value="analyst">analyst</option>
                                <option value="support">support</option>
                                <option value="super_admin">super_admin</option>
                              </select>
                              {u.role === 'admin' && (
                                <button className="btn btn-warn" onClick={() => setRecoveryTargetId(u.id)}>
                                  Request 2FA Reset
                                </button>
                              )}
                            </>
                          )}
                          {canSupport && (
                            <>
                              <button className="btn" onClick={() => setCreditTargetId(u.id)}>± Credits</button>
                              {isSuspended ? (
                                <button className="btn btn-primary" onClick={() => void reactivateUser(u.id)}>Reactivate</button>
                              ) : (
                                <button className="btn btn-danger" onClick={() => setSuspendTargetId(u.id)}>Suspend</button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {creditTargetId && canSupport && (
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

            {suspendTargetId && canSupport && (
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Suspend User {suspendTargetId}</h3>
                <form className="row" onSubmit={submitSuspend}>
                  <input value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} placeholder="Suspension reason" style={{ minWidth: 300 }} required />
                  <button type="submit" className="btn btn-danger">Confirm Suspend &amp; Revoke Sessions</button>
                  <button type="button" className="btn" onClick={() => setSuspendTargetId('')}>Cancel</button>
                </form>
              </div>
            )}

            {recoveryTargetId && canSuper && (
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Request Break-Glass 2FA Recovery for {recoveryTargetId}</h3>
                <p className="muted">Requires approval from a second distinct super_admin before 2FA is cleared.</p>
                <form className="row" onSubmit={submitRecoveryRequest}>
                  <input value={recoveryReason} onChange={(e) => setRecoveryReason(e.target.value)} placeholder="Recovery reason" style={{ minWidth: 320 }} required />
                  <button type="submit" className="btn btn-warn">Submit Recovery Request</button>
                  <button type="button" className="btn" onClick={() => setRecoveryTargetId('')}>Cancel</button>
                </form>
              </div>
            )}

            <div className="card">
              <div className="card-header">
                <h3>Break-Glass 2FA Recovery Requests (Dual-Control)</h3>
                <span className="muted">{recoveryRequests.length} requests</span>
              </div>
              <table>
                <thead>
                  <tr><th>Target Admin</th><th>Requested By</th><th>Reason</th><th>Status</th><th>Expires</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {recoveryRequests.map((r) => (
                    <tr key={r.id}>
                      <td>{r.targetUserEmail || r.targetUserId}</td>
                      <td>{r.requestedByEmail}</td>
                      <td>{r.reason}</td>
                      <td><span className={`pill ${r.status === 'approved' ? 'active' : r.status === 'pending' ? 'deprecated' : 'revoked'}`}>{r.status}</span></td>
                      <td className="mono">{r.expiresAt}</td>
                      <td>
                        {canSuper && r.status === 'pending' && r.requestedByEmail !== adminEmail && r.targetUserEmail !== adminEmail && (
                          <button className="btn btn-danger" onClick={() => void approveRecoveryRequest(r.targetUserId, r.id)}>
                            Approve Reset
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {recoveryRequests.length === 0 && <tr><td colSpan={6} className="muted">No break-glass recovery requests.</td></tr>}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-header">
                <h3>Organizations</h3>
                <span className="muted">{orgs.length} organizations</span>
              </div>
              <table>
                <thead><tr><th>Name</th><th>Slug</th><th>Plan</th><th>Seats</th><th>Members</th><th>Created</th></tr></thead>
                <tbody>
                  {orgs.map((o) => (
                    <tr key={o.id}>
                      <td>{o.name}</td>
                      <td className="mono">{o.slug}</td>
                      <td><span className="pill">{o.planId}</span></td>
                      <td>{o.seatLimit}</td>
                      <td>{o.memberCount}</td>
                      <td className="mono">{o.createdAt}</td>
                    </tr>
                  ))}
                  {orgs.length === 0 && <tr><td colSpan={6} className="muted">No organizations found.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'billing' && (
          <>
            <div className="card">
              <div className="card-header">
                <h3>Razorpay Integration Status</h3>
              </div>
              <div className="row wrap" style={{ gap: 10 }}>
                <span className={`pill ${billingData?.razorpay.keyConfigured ? 'active' : 'suspended'}`}>
                  API Keys: {billingData?.razorpay.keyConfigured ? 'Configured' : 'Not set'}
                </span>
                <span className={`pill ${billingData?.razorpay.webhookConfigured ? 'active' : 'suspended'}`}>
                  Webhook: {billingData?.razorpay.webhookConfigured ? 'Configured' : 'Not set'}
                </span>
                <span className={`pill ${billingData?.razorpay.plansConfigured.proMonthly ? 'active' : ''}`}>
                  Pro Monthly: {billingData?.razorpay.plansConfigured.proMonthly ? 'Ready' : 'Unset'}
                </span>
                <span className={`pill ${billingData?.razorpay.plansConfigured.proAnnual ? 'active' : ''}`}>
                  Pro Annual: {billingData?.razorpay.plansConfigured.proAnnual ? 'Ready' : 'Unset'}
                </span>
                <span className={`pill ${billingData?.razorpay.plansConfigured.teamMonthly ? 'active' : ''}`}>
                  Team Monthly: {billingData?.razorpay.plansConfigured.teamMonthly ? 'Ready' : 'Unset'}
                </span>
                <span className={`pill ${billingData?.razorpay.plansConfigured.teamAnnual ? 'active' : ''}`}>
                  Team Annual: {billingData?.razorpay.plansConfigured.teamAnnual ? 'Ready' : 'Unset'}
                </span>
              </div>
            </div>

            <div className="kpis" style={{ marginBottom: 16 }}>
              <div className="kpi">
                <div className="kpi-label">Total Paid Revenue</div>
                <div className="kpi-val">${((billingData?.totalRevenueCents ?? 0) / 100).toFixed(2)}</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Active Subscriptions</div>
                <div className="kpi-val">{billingData?.activeSubscriptions ?? 0}</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Paid Top-Up Orders</div>
                <div className="kpi-val">{billingData?.paidOrdersCount ?? 0}</div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3>Subscriptions</h3>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th>Subscription ID</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {(billingData?.subscriptions ?? []).map((s) => (
                    <tr key={s.id}>
                      <td>{s.userEmail}</td>
                      <td><span className="pill">{s.planId.toUpperCase()}</span></td>
                      <td><span className={`pill ${s.status === 'active' ? 'active' : ''}`}>{s.status}</span></td>
                      <td className="mono">{s.externalId}</td>
                      <td className="muted">{new Date(s.updatedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {(!billingData || billingData.subscriptions.length === 0) && (
                    <tr><td colSpan={5} className="muted">No subscriptions yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-header">
                <h3>Razorpay Top-Up Orders</h3>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Order ID</th>
                    <th>Payment ID</th>
                    <th>Amount</th>
                    <th>Credits</th>
                    <th>Status</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {(billingData?.orders ?? []).map((o) => (
                    <tr key={o.id}>
                      <td>{o.userEmail}</td>
                      <td className="mono">{o.razorpayOrderId}</td>
                      <td className="mono">{o.razorpayPaymentId || '—'}</td>
                      <td>${(o.amountCents / 100).toFixed(2)} {o.currency}</td>
                      <td>{Math.round(o.creditsMicros / 1000).toLocaleString()}</td>
                      <td><span className={`pill ${o.status === 'paid' ? 'active' : ''}`}>{o.status}</span></td>
                      <td className="muted">{new Date(o.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {(!billingData || billingData.orders.length === 0) && (
                    <tr><td colSpan={7} className="muted">No Razorpay orders yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-header">
                <h3>Payment Invoices</h3>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Payment / Invoice ID</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {(billingData?.invoices ?? []).map((inv) => (
                    <tr key={inv.id}>
                      <td>{inv.userEmail}</td>
                      <td className="mono">{inv.invoiceId}</td>
                      <td>${(inv.amountPaidCents / 100).toFixed(2)} {inv.currency.toUpperCase()}</td>
                      <td><span className={`pill ${inv.status === 'paid' ? 'active' : ''}`}>{inv.status}</span></td>
                      <td className="muted">{new Date(inv.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {(!billingData || billingData.invoices.length === 0) && (
                    <tr><td colSpan={5} className="muted">No invoices recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'leads' && (
          <div className="card">
            <div className="card-header">
              <h3>Early Access &amp; Contact Leads</h3>
              <select
                value={leadFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setLeadFilter(val);
                  void loadLeads(val || undefined);
                }}
              >
                <option value="">All statuses</option>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="invited">Invited</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Topic</th>
                  <th>Name / Company</th>
                  <th>Work Email</th>
                  <th>Use Case</th>
                  <th>Status &amp; Notes</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td><span className="pill">{lead.topic}</span></td>
                    <td>
                      <div><strong>{lead.name}</strong></div>
                      <div className="muted">{lead.company || '—'}</div>
                    </td>
                    <td>{lead.workEmail}</td>
                    <td style={{ maxWidth: 280, whiteSpace: 'pre-wrap' }}>{lead.useCase}</td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <select
                          defaultValue={lead.status}
                          onChange={async (e) => {
                            await apiJson(`/admin/leads/${lead.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: e.target.value }),
                            });
                            await loadLeads(leadFilter || undefined);
                          }}
                        >
                          <option value="new">new</option>
                          <option value="contacted">contacted</option>
                          <option value="invited">invited</option>
                          <option value="archived">archived</option>
                        </select>
                        <input
                          defaultValue={lead.notes}
                          placeholder="Notes..."
                          onBlur={async (e) => {
                            if (e.target.value === lead.notes) return;
                            await apiJson(`/admin/leads/${lead.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ notes: e.target.value }),
                            });
                            await loadLeads(leadFilter || undefined);
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
                {leads.length === 0 && <tr><td colSpan={5} className="muted">No leads found.</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'invites' && (
          <>
            <div className="card">
              <div className="card-header">
                <h3>Invite-Only Access Policy</h3>
                <span className={`pill ${requireInviteCode ? 'active' : 'analyst'}`}>
                  {requireInviteCode ? 'Invite Required' : 'Open Registration'}
                </span>
              </div>
              <form className="row" onSubmit={saveInvitePolicy}>
                <label className="row" style={{ fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={requireInviteCode}
                    disabled={!canSuper}
                    onChange={(e) => setRequireInviteCode(e.target.checked)}
                  />
                  Require valid invite code on signup
                </label>
                <label className="row" style={{ fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={tieStarterCreditsToInvite}
                    disabled={!canSuper}
                    onChange={(e) => setTieStarterCreditsToInvite(e.target.checked)}
                  />
                  Tie starter credits strictly to invite redemption
                </label>
                {canSuper && <button type="submit" className="btn btn-primary">Save Invite Policy</button>}
              </form>
              {invitePolicy && (
                <div className="muted" style={{ marginTop: 8 }}>
                  Updated by: {invitePolicy.updatedBy || 'env-default'}
                  {invitePolicy.updatedAt ? ` at ${invitePolicy.updatedAt}` : ''}
                </div>
              )}
            </div>

            {canSuper && (
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Create Invite Code</h3>
                <form className="row" onSubmit={createInvite}>
                  <input placeholder="Custom code (optional)" value={newInvCode} onChange={(e) => setNewInvCode(e.target.value)} />
                  <input placeholder="Note (e.g. YC Batch)" value={newInvNote} onChange={(e) => setNewInvNote(e.target.value)} style={{ minWidth: 200 }} />
                  <input type="number" min={1} placeholder="Max uses" value={newInvMaxUses} onChange={(e) => setNewInvMaxUses(e.target.value)} style={{ width: 110 }} />
                  <input type="number" min={0} step={10000} placeholder="Starter micros (optional)" value={newInvCredits} onChange={(e) => setNewInvCredits(e.target.value)} style={{ width: 180 }} />
                  <input type="datetime-local" value={newInvExpires} onChange={(e) => setNewInvExpires(e.target.value)} title="Expires at (optional)" />
                  <button type="submit" className="btn btn-primary">Generate Invite</button>
                </form>
                {createdInvitePlaintext && (
                  <div style={{ marginTop: 12, padding: 12, borderRadius: 8, border: '1px solid var(--accent)', background: 'var(--surface-2)' }}>
                    <div className="muted">New Invite Code (shown once — copy now):</div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{createdInvitePlaintext}</div>
                  </div>
                )}
              </div>
            )}

            <div className="card">
              <div className="card-header">
                <h3>Invite Codes &amp; Redemptions</h3>
                <span className="muted">{invites.length} invites</span>
              </div>
              <table>
                <thead>
                  <tr><th>Prefix</th><th>Note</th><th>Uses</th><th>Starter Micros</th><th>Status</th><th>Redeemed By</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {invites.map((inv) => {
                    const isRevoked = Boolean(inv.revokedAt);
                    const isExpired = Boolean(inv.expiresAt && Date.parse(inv.expiresAt) <= Date.now());
                    return (
                      <tr key={inv.id}>
                        <td className="mono">{inv.codePrefix}...</td>
                        <td>{inv.note || '—'}</td>
                        <td>{inv.usesCount} / {inv.maxUses ?? '∞'}</td>
                        <td>{inv.starterCreditsMicros != null ? inv.starterCreditsMicros.toLocaleString() : 'default'}</td>
                        <td>
                          <span className={`pill ${isRevoked ? 'revoked' : isExpired ? 'deprecated' : 'active'}`}>
                            {isRevoked ? 'revoked' : isExpired ? 'expired' : 'active'}
                          </span>
                        </td>
                        <td>
                          {inv.redemptions.length === 0 ? (
                            <span className="muted">None</span>
                          ) : (
                            inv.redemptions.map((r) => (
                              <div key={r.userId} className="mono">{r.email || r.userId} ({r.redeemedAt})</div>
                            ))
                          )}
                        </td>
                        <td>
                          {canSuper && !isRevoked && (
                            <button className="btn btn-danger" onClick={() => void revokeInvite(inv.id)}>Revoke</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {invites.length === 0 && <tr><td colSpan={7} className="muted">No invite codes created yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'sessions' && (
          <>
            <div className="card">
              <div className="card-header">
                <h3>Active &amp; Historical User Sessions</h3>
              </div>
              <div className="filter-bar">
                <input placeholder="Filter by User UUID..." value={sessUserId} onChange={(e) => setSessUserId(e.target.value)} style={{ minWidth: 260 }} />
                <label className="row" style={{ fontSize: 13 }}>
                  <input type="checkbox" checked={sessActiveOnly} onChange={(e) => setSessActiveOnly(e.target.checked)} />
                  Active only
                </label>
                <button className="btn btn-blue" onClick={() => void loadSessionsAndSignIns()}>Filter Sessions</button>
              </div>
              <table>
                <thead><tr><th>User</th><th>Device</th><th>IP</th><th>Last Seen</th><th>Expires</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td>{s.userEmail}</td>
                      <td>{s.deviceName} <span className="muted">({s.userAgent})</span></td>
                      <td className="mono">{s.ipAddress}</td>
                      <td className="mono">{s.lastSeenAt}</td>
                      <td className="mono">{s.expiresAt}</td>
                      <td><span className={`pill ${s.revokedAt ? 'revoked' : 'active'}`}>{s.revokedAt ? 'revoked' : 'active'}</span></td>
                      <td>
                        {canSupport && !s.revokedAt && (
                          <button className="btn btn-danger" onClick={() => void revokeSession(s.id)}>Revoke</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-header">
                <h3>Sign-In Events</h3>
                <a
                  className="btn"
                  href={`/admin/export/sign-ins.csv${buildQuery({ q: signInQ, success: signInSuccess, method: signInMethod, from: signInFrom, to: signInTo })}`}
                >
                  Export Sign-Ins CSV
                </a>
              </div>
              <div className="filter-bar">
                <input placeholder="Search email..." value={signInQ} onChange={(e) => setSignInQ(e.target.value)} />
                <select value={signInSuccess} onChange={(e) => setSignInSuccess(e.target.value)}>
                  <option value="">All outcomes</option>
                  <option value="true">Succeeded</option>
                  <option value="false">Failed</option>
                </select>
                <input placeholder="Method (password, pkce...)" value={signInMethod} onChange={(e) => setSignInMethod(e.target.value)} />
                <input type="date" value={signInFrom} onChange={(e) => setSignInFrom(e.target.value)} />
                <input type="date" value={signInTo} onChange={(e) => setSignInTo(e.target.value)} />
                <button className="btn btn-blue" onClick={() => void loadSessionsAndSignIns()}>Filter Sign-Ins</button>
              </div>
              <table>
                <thead><tr><th>Time</th><th>Email</th><th>Method</th><th>Outcome</th><th>Failure Reason</th><th>IP</th><th>Client</th></tr></thead>
                <tbody>
                  {signIns.map((si) => (
                    <tr key={si.id}>
                      <td className="mono">{si.createdAt}</td>
                      <td>{si.emailAttempted}</td>
                      <td>{si.method}</td>
                      <td><span className={`pill ${si.success ? 'succeeded' : 'failed'}`}>{si.success ? 'ok' : 'failed'}</span></td>
                      <td className="muted">{si.failureReason || '—'}</td>
                      <td className="mono">{si.ipTruncated}</td>
                      <td className="muted">{si.userAgentCoarse}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'devices' && (
          <>
            <div className="card">
              <div className="card-header">
                <h3>Registered Devices</h3>
                <a
                  className="btn"
                  href={`/admin/export/devices.csv${buildQuery({ os: devOs, appVersion: devVersion, q: devQ })}`}
                >
                  Export Devices CSV
                </a>
              </div>
              <div className="filter-bar">
                <input placeholder="Search device ID / email..." value={devQ} onChange={(e) => setDevQ(e.target.value)} />
                <input placeholder="OS (win32, darwin...)" value={devOs} onChange={(e) => setDevOs(e.target.value)} />
                <input placeholder="App version..." value={devVersion} onChange={(e) => setDevVersion(e.target.value)} />
                <button className="btn btn-blue" onClick={() => void loadDevicesAndInstalls()}>Filter Devices</button>
              </div>
              <table>
                <thead><tr><th>Device ID</th><th>User</th><th>OS</th><th>Arch</th><th>Version</th><th>First Seen</th><th>Last Seen</th></tr></thead>
                <tbody>
                  {devices.map((d) => (
                    <tr key={d.id}>
                      <td className="mono">{d.deviceId}</td>
                      <td>{d.userEmail || d.userId || 'unlinked'}</td>
                      <td>{d.os} {d.osVersion}</td>
                      <td>{d.arch}</td>
                      <td>{d.appVersion}</td>
                      <td className="mono">{d.firstSeenAt}</td>
                      <td className="mono">{d.lastSeenAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-header">
                <h3>Install Events</h3>
                <a
                  className="btn"
                  href={`/admin/export/installs.csv${buildQuery({ os: instOs, appVersion: instVersion, linkedOnly: instLinkedOnly ? 'true' : undefined })}`}
                >
                  Export Installs CSV
                </a>
              </div>
              <div className="filter-bar">
                <input placeholder="OS..." value={instOs} onChange={(e) => setInstOs(e.target.value)} />
                <input placeholder="App version..." value={instVersion} onChange={(e) => setInstVersion(e.target.value)} />
                <label className="row" style={{ fontSize: 13 }}>
                  <input type="checkbox" checked={instLinkedOnly} onChange={(e) => setInstLinkedOnly(e.target.checked)} />
                  Linked to user/download only
                </label>
                <button className="btn btn-blue" onClick={() => void loadDevicesAndInstalls()}>Filter Installs</button>
              </div>
              <table>
                <thead><tr><th>Time</th><th>Device ID</th><th>User</th><th>OS</th><th>Version</th><th>Campaign</th><th>IP</th></tr></thead>
                <tbody>
                  {installs.map((i) => (
                    <tr key={i.id}>
                      <td className="mono">{i.createdAt}</td>
                      <td className="mono">{i.deviceId}</td>
                      <td>{i.userEmail || i.userId || 'anon'}</td>
                      <td>{i.os}</td>
                      <td>{i.appVersion}</td>
                      <td>{i.campaign || '—'}</td>
                      <td className="mono">{i.ipTruncated}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'releases' && (
          <>
            {canSuper && (
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Publish Update (Pushes to Desktop App)</h3>
                <p className="muted" style={{ marginTop: 0, marginBottom: 12 }}>
                  Enter the new version and installer link (<code>https://...exe</code> for Windows). Running CactusClaw desktop apps will download it automatically and show <strong>Restart to update →</strong>.
                </p>
                <form onSubmit={publishRelease}>
                  <div className="row" style={{ marginBottom: 10 }}>
                    <input placeholder="Version (e.g. 2026.12.22)" value={relVersion} onChange={(e) => setRelVersion(e.target.value)} required />
                    <select value={relPlatform} onChange={(e) => setRelPlatform(e.target.value as 'win32' | 'darwin' | 'linux' | 'all')}>
                      <option value="win32">win32</option>
                      <option value="darwin">darwin</option>
                      <option value="linux">linux</option>
                      <option value="all">all</option>
                    </select>
                    <input placeholder="Installer Download URL (https://...exe)" value={relDownloadUrl} onChange={(e) => setRelDownloadUrl(e.target.value)} style={{ minWidth: 320, flex: 1 }} required />
                    <button type="submit" className="btn btn-primary">Send Update</button>
                  </div>
                  <div className="row" style={{ marginBottom: 8 }}>
                    <textarea
                      placeholder="What's new (one bullet per line, optional)"
                      value={relNotes}
                      onChange={(e) => setRelNotes(e.target.value)}
                      rows={2}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #d1d5db)', fontFamily: 'inherit' }}
                    />
                  </div>
                  <div>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 12, padding: '4px 10px' }}
                      onClick={() => setShowRelAdvanced((v) => !v)}
                    >
                      {showRelAdvanced ? 'Hide optional SHA-256 hashes' : 'Advanced: optional SHA-256 hashes'}
                    </button>
                    {showRelAdvanced && (
                      <div className="row" style={{ marginTop: 10 }}>
                        <input placeholder="Build SHA-256 (64 hex, optional)" value={relBuildHash} onChange={(e) => setRelBuildHash(e.target.value)} style={{ minWidth: 240 }} />
                        <input placeholder="ASAR SHA-256 (64 hex, optional)" value={relAsarHash} onChange={(e) => setRelAsarHash(e.target.value)} style={{ minWidth: 240 }} />
                        <input placeholder="Installer SHA-256 (64 hex, optional)" value={relSha256} onChange={(e) => setRelSha256(e.target.value)} style={{ minWidth: 240 }} />
                      </div>
                    )}
                  </div>
                </form>
              </div>
            )}

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Client Releases</h3>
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
                        {canSuper && (
                          <>
                            <button className="btn btn-primary" onClick={() => void toggleReleaseStatus(r.id, 'active')}>Activate</button>
                            <button className="btn" onClick={() => void toggleReleaseStatus(r.id, 'deprecated')}>Deprecate</button>
                            <button className="btn btn-danger" onClick={() => void toggleReleaseStatus(r.id, 'revoked')}>Revoke</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-header">
                <h3>Download Events</h3>
                <a
                  className="btn"
                  href={`/admin/export/downloads.csv${buildQuery({ platform: dlPlatform, version: dlVersion, campaign: dlCampaign, from: dlFrom, to: dlTo })}`}
                >
                  Export Downloads CSV
                </a>
              </div>
              <div className="filter-bar">
                <input placeholder="Platform (win32, darwin...)" value={dlPlatform} onChange={(e) => setDlPlatform(e.target.value)} />
                <input placeholder="Version..." value={dlVersion} onChange={(e) => setDlVersion(e.target.value)} />
                <input placeholder="Campaign..." value={dlCampaign} onChange={(e) => setDlCampaign(e.target.value)} />
                <input type="date" value={dlFrom} onChange={(e) => setDlFrom(e.target.value)} />
                <input type="date" value={dlTo} onChange={(e) => setDlTo(e.target.value)} />
                <button className="btn btn-blue" onClick={() => void loadReleasesAndDownloads()}>Filter Downloads</button>
              </div>
              <table>
                <thead><tr><th>Time</th><th>Version</th><th>Platform</th><th>Campaign</th><th>Linked User</th><th>IP</th><th>Client</th></tr></thead>
                <tbody>
                  {downloads.map((d) => (
                    <tr key={d.id}>
                      <td className="mono">{d.createdAt}</td>
                      <td>{d.version}</td>
                      <td>{d.platform}</td>
                      <td>{d.campaign || '—'}</td>
                      <td>{d.linkedUserEmail || d.linkedUserId || '—'}</td>
                      <td className="mono">{d.ipTruncated}</td>
                      <td className="muted">{d.userAgentCoarse}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'usage' && (
          <div className="card">
            <div className="card-header">
              <h3>AI Proxy Usage Log</h3>
              <a
                className="btn"
                href={`/admin/export/usage.csv${buildQuery({ userId: usageUserId, provider: usageProvider, model: usageModel, from: usageFrom, to: usageTo })}`}
              >
                Export Usage CSV
              </a>
            </div>
            <div className="filter-bar">
              <input placeholder="User UUID..." value={usageUserId} onChange={(e) => setUsageUserId(e.target.value)} style={{ minWidth: 230 }} />
              <input placeholder="Provider (anthropic, openai...)" value={usageProvider} onChange={(e) => setUsageProvider(e.target.value)} />
              <input placeholder="Model..." value={usageModel} onChange={(e) => setUsageModel(e.target.value)} />
              <input type="date" value={usageFrom} onChange={(e) => setUsageFrom(e.target.value)} />
              <input type="date" value={usageTo} onChange={(e) => setUsageTo(e.target.value)} />
              <button className="btn btn-blue" onClick={() => void loadUsage()}>Filter Usage</button>
            </div>
            <table>
              <thead><tr><th>Time</th><th>User</th><th>Plan</th><th>Provider</th><th>Model</th><th>Tokens (In / Out)</th><th>Cost</th><th>Flags</th></tr></thead>
              <tbody>
                {usageRows.map((u) => (
                  <tr key={u.id}>
                    <td className="mono">{u.createdAt}</td>
                    <td>{u.userEmail || u.userId}</td>
                    <td><span className="pill">{u.planId}</span></td>
                    <td>{u.provider}</td>
                    <td className="mono">{u.model}</td>
                    <td>{u.inputTokens.toLocaleString()} / {u.outputTokens.toLocaleString()}</td>
                    <td>${(u.costCents / 100).toFixed(4)}</td>
                    <td>
                      {u.estimated && <span className="pill deprecated">est</span>}{' '}
                      {u.aborted && <span className="pill revoked">aborted</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'security' && (
          <>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Tamper &amp; Client Integrity Logs</h3>
              <table>
                <thead><tr><th>Time</th><th>User</th><th>IP</th><th>Device</th><th>Version</th><th>Reason</th><th>Path</th></tr></thead>
                <tbody>
                  {tamperLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="mono">{l.createdAt}</td>
                      <td>{l.userId || 'anon'}</td>
                      <td className="mono">{l.ipAddress}</td>
                      <td className="mono">{l.deviceId}</td>
                      <td>{l.clientVersion}</td>
                      <td>{l.reason}</td>
                      <td className="mono">{l.path}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Sanitized Client Error Reports</h3>
              <table>
                <thead><tr><th>Time</th><th>Version</th><th>Platform</th><th>Error</th><th>Message</th></tr></thead>
                <tbody>
                  {errors.map((e) => (
                    <tr key={e.id}>
                      <td className="mono">{e.createdAt}</td>
                      <td>{e.appVersion}</td>
                      <td>{e.platform}</td>
                      <td>{e.errorName}</td>
                      <td>{e.errorMessage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'audit' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Admin Audit Logs</h3>
            <table>
              <thead><tr><th>Time</th><th>Admin</th><th>Role</th><th>Action</th><th>Target</th><th>IP (Truncated)</th></tr></thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="mono">{l.createdAt}</td>
                    <td>{l.adminEmail}</td>
                    <td><span className={`pill ${l.adminRole ?? 'super_admin'}`}>{l.adminRole ?? 'super_admin'}</span></td>
                    <td className="mono">{l.action}</td>
                    <td className="mono">{l.targetUserId || '—'}</td>
                    <td className="mono">{l.ipAddress}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
