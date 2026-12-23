export type EmailProviderKind = 'disabled' | 'resend' | 'postmark' | 'ses' | 'smtp';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface TransactionalMailer {
  readonly provider: EmailProviderKind;
  readonly configured: boolean;
  sendVerificationEmail(email: string, token: string): Promise<void>;
  sendPasswordResetEmail(email: string, token: string): Promise<void>;
}

export interface MailerLogger {
  info?: (msg: string, meta?: Record<string, unknown>) => void;
  warn: (msg: string, meta?: Record<string, unknown>) => void;
  error: (msg: string, meta?: Record<string, unknown>) => void;
}

export interface MailerConfig {
  provider?: EmailProviderKind;
  from?: string;
  apiKey?: string;
  publicWebOrigin?: string;
  sandboxMode?: boolean;
  domainVerified?: boolean;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  maxRetries?: number;
  logger?: MailerLogger;
  transport?: (message: EmailMessage) => Promise<void>;
  onSandboxMessage?: (message: EmailMessage & { sandboxReason: string }) => void;
}

export class ResendDeliveryError extends Error {
  readonly status: number | null;
  readonly retryable: boolean;
  readonly attempts: number;

  constructor(message: string, opts: { status: number | null; retryable: boolean; attempts: number }) {
    super(message);
    this.name = 'ResendDeliveryError';
    this.status = opts.status;
    this.retryable = opts.retryable;
    this.attempts = opts.attempts;
  }
}

function normalizeOrigin(origin: string | undefined): string {
  const trimmed = (origin ?? '').trim().replace(/\/+$/, '');
  return trimmed || 'http://127.0.0.1:3000';
}

function redactEmailDomainOnly(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '[redacted]';
  return `***@${email.slice(at + 1)}`;
}

export function buildEmailVerificationLink(publicWebOrigin: string | undefined, token: string): string {
  const base = normalizeOrigin(publicWebOrigin);
  return `${base}/portal?verify_token=${encodeURIComponent(token)}`;
}

export function buildPasswordResetLink(publicWebOrigin: string | undefined, token: string): string {
  const base = normalizeOrigin(publicWebOrigin);
  return `${base}/portal?reset_token=${encodeURIComponent(token)}`;
}

export function buildVerificationEmailContent(email: string, verifyUrl: string): EmailMessage {
  return {
    to: email,
    subject: 'Verify your CactusClaw email address',
    text: `Verify your CactusClaw account by opening this link (valid for 24 hours):\n${verifyUrl}\n\nIf you did not create an account, you can ignore this email.`,
    html: `<p>Verify your CactusClaw account by clicking the link below (valid for 24 hours):</p><p><a href="${verifyUrl}">Verify Email Address</a></p><p>If you did not create an account, you can ignore this email.</p>`,
  };
}

export function buildPasswordResetEmailContent(email: string, resetUrl: string): EmailMessage {
  return {
    to: email,
    subject: 'Reset your CactusClaw password',
    text: `Reset your CactusClaw password by opening this single-use link (valid for 1 hour):\n${resetUrl}\n\nIf you did not request a password reset, you can ignore this email.`,
    html: `<p>Reset your CactusClaw password by clicking this single-use link (valid for 1 hour):</p><p><a href="${resetUrl}">Reset Password</a></p><p>If you did not request a password reset, you can ignore this email.</p>`,
  };
}

export class UnconfiguredMailer implements TransactionalMailer {
  readonly provider: EmailProviderKind = 'disabled';
  readonly configured = false;
  private readonly publicWebOrigin: string;
  private readonly reason: string;
  private readonly logger: MailerLogger;

  constructor(opts: {
    publicWebOrigin?: string;
    reason?: string;
    logger?: MailerLogger;
  } = {}) {
    this.publicWebOrigin = normalizeOrigin(opts.publicWebOrigin);
    this.reason = opts.reason ?? 'EMAIL_PROVIDER is not configured (set EMAIL_PROVIDER, EMAIL_FROM, EMAIL_API_KEY, EMAIL_SANDBOX_MODE=false, and EMAIL_DOMAIN_VERIFIED=true to enable live delivery)';
    this.logger = opts.logger ?? {
      warn: (msg, meta) => console.warn(JSON.stringify({ level: 'warn', msg, ...meta })),
      error: (msg, meta) => console.error(JSON.stringify({ level: 'error', msg, ...meta })),
    };
  }

  async sendVerificationEmail(_email: string, token: string): Promise<void> {
    void buildEmailVerificationLink(this.publicWebOrigin, token);
    this.logger.warn('[Mailer] Verification email not sent: email delivery is unconfigured', {
      reason: this.reason,
    });
  }

  async sendPasswordResetEmail(_email: string, token: string): Promise<void> {
    void buildPasswordResetLink(this.publicWebOrigin, token);
    this.logger.warn('[Mailer] Password reset email not sent: email delivery is unconfigured', {
      reason: this.reason,
    });
  }
}

export class PluggableTransactionalMailer implements TransactionalMailer {
  readonly provider: EmailProviderKind;
  readonly configured = true;
  private readonly publicWebOrigin: string;
  private readonly transport: (message: EmailMessage) => Promise<void>;

  constructor(opts: {
    provider: Exclude<EmailProviderKind, 'disabled'>;
    publicWebOrigin?: string;
    transport: (message: EmailMessage) => Promise<void>;
  }) {
    this.provider = opts.provider;
    this.publicWebOrigin = normalizeOrigin(opts.publicWebOrigin);
    this.transport = opts.transport;
  }

  async sendVerificationEmail(email: string, token: string): Promise<void> {
    const link = buildEmailVerificationLink(this.publicWebOrigin, token);
    await this.transport(buildVerificationEmailContent(email, link));
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const link = buildPasswordResetLink(this.publicWebOrigin, token);
    await this.transport(buildPasswordResetEmailContent(email, link));
  }
}

export interface ResendMailerOptions {
  apiKey: string;
  from: string;
  publicWebOrigin?: string;
  sandboxMode?: boolean;
  domainVerified?: boolean;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  maxRetries?: number;
  logger?: MailerLogger;
  onSandboxMessage?: (message: EmailMessage & { sandboxReason: string }) => void;
}

export class ResendMailer implements TransactionalMailer {
  readonly provider: EmailProviderKind = 'resend';
  readonly configured = true;
  private readonly apiKey: string;
  private readonly from: string;
  private readonly publicWebOrigin: string;
  private readonly sandboxMode: boolean;
  private readonly domainVerified: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly maxRetries: number;
  private readonly logger: MailerLogger;
  private readonly onSandboxMessage?: (message: EmailMessage & { sandboxReason: string }) => void;

  constructor(opts: ResendMailerOptions) {
    this.apiKey = opts.apiKey;
    this.from = opts.from;
    this.publicWebOrigin = normalizeOrigin(opts.publicWebOrigin);
    this.sandboxMode = opts.sandboxMode ?? true;
    this.domainVerified = opts.domainVerified ?? false;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.sleepImpl = opts.sleepImpl ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.maxRetries = opts.maxRetries ?? 2;
    this.onSandboxMessage = opts.onSandboxMessage;
    this.logger = opts.logger ?? {
      info: (msg, meta) => console.info(JSON.stringify({ level: 'info', msg, ...meta })),
      warn: (msg, meta) => console.warn(JSON.stringify({ level: 'warn', msg, ...meta })),
      error: (msg, meta) => console.error(JSON.stringify({ level: 'error', msg, ...meta })),
    };
  }

  private get isLiveDeliveryEnabled(): boolean {
    return !this.sandboxMode && this.domainVerified;
  }

  private async dispatch(message: EmailMessage): Promise<void> {
    if (!this.isLiveDeliveryEnabled) {
      const sandboxReason = this.sandboxMode
        ? 'EMAIL_SANDBOX_MODE is enabled'
        : 'EMAIL_DOMAIN_VERIFIED is false';
      const logFn = this.logger.info ?? this.logger.warn;
      logFn('[ResendMailer] Sandbox mode active; external Resend API call suppressed', {
        event: 'email_sandbox_suppressed',
        provider: 'resend',
        sandboxMode: this.sandboxMode,
        domainVerified: this.domainVerified,
        sandboxReason,
        subject: message.subject,
        recipientDomain: redactEmailDomainOnly(message.to),
      });
      this.onSandboxMessage?.({ ...message, sandboxReason });
      return;
    }

    const maxAttempts = this.maxRetries + 1;
    let lastStatus: number | null = null;
    let lastErrorMessage = 'unknown_error';

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const resp = await this.fetchImpl('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${this.apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            from: this.from,
            to: [message.to],
            subject: message.subject,
            text: message.text,
            html: message.html,
          }),
          signal: AbortSignal.timeout(10_000),
        });

        if (resp.ok) {
          return;
        }

        lastStatus = resp.status;
        const bodyText = await resp.text().catch(() => '');
        const retryable = resp.status === 429 || resp.status >= 500;

        if (!retryable) {
          this.logger.error('[ResendMailer] Non-retryable bounce/rejection from Resend', {
            event: 'email_bounce_or_rejected',
            provider: 'resend',
            status: resp.status,
            retryable: false,
            recipientDomain: redactEmailDomainOnly(message.to),
            detail: bodyText.slice(0, 200),
          });
          throw new ResendDeliveryError(`Resend rejected email (HTTP ${resp.status})`, {
            status: resp.status,
            retryable: false,
            attempts: attempt + 1,
          });
        }

        lastErrorMessage = `HTTP ${resp.status}`;
        if (attempt < this.maxRetries) {
          const retryAfterSec = Number(resp.headers.get('retry-after'));
          const delayMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(Math.round(retryAfterSec * 1000), 5000)
            : Math.min(250 * 2 ** attempt, 5000);
          await this.sleepImpl(delayMs);
          continue;
        }
      } catch (err) {
        if (err instanceof ResendDeliveryError) throw err;
        lastErrorMessage = err instanceof Error ? err.message : String(err);
        if (attempt < this.maxRetries) {
          await this.sleepImpl(Math.min(250 * 2 ** attempt, 5000));
          continue;
        }
      }
    }

    this.logger.error('[ResendMailer] Email delivery exhausted retries', {
      event: 'email_delivery_exhausted',
      provider: 'resend',
      status: lastStatus,
      attempts: maxAttempts,
      retryable: true,
      recipientDomain: redactEmailDomainOnly(message.to),
      detail: lastErrorMessage.slice(0, 200),
    });
    throw new ResendDeliveryError(`Resend delivery failed after ${maxAttempts} attempt(s): ${lastErrorMessage}`, {
      status: lastStatus,
      retryable: true,
      attempts: maxAttempts,
    });
  }

  async sendVerificationEmail(email: string, token: string): Promise<void> {
    const link = buildEmailVerificationLink(this.publicWebOrigin, token);
    await this.dispatch(buildVerificationEmailContent(email, link));
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const link = buildPasswordResetLink(this.publicWebOrigin, token);
    await this.dispatch(buildPasswordResetEmailContent(email, link));
  }
}

export function createAuthMailer(config: MailerConfig): TransactionalMailer {
  const provider = config.provider ?? 'disabled';
  if (provider === 'disabled') {
    return new UnconfiguredMailer({
      publicWebOrigin: config.publicWebOrigin,
      reason: 'EMAIL_PROVIDER is disabled',
      logger: config.logger,
    });
  }

  const missing: string[] = [];
  if (!config.from?.trim()) missing.push('EMAIL_FROM');
  if (!config.apiKey?.trim()) missing.push('EMAIL_API_KEY');
  if (missing.length > 0) {
    const reason = `EMAIL_PROVIDER=${provider} requires ${missing.join(', ')}`;
    config.logger?.error('[Mailer] Incomplete email provider configuration', { provider, missing });
    return new UnconfiguredMailer({
      publicWebOrigin: config.publicWebOrigin,
      reason,
      logger: config.logger,
    });
  }

  if (config.transport) {
    return new PluggableTransactionalMailer({
      provider,
      publicWebOrigin: config.publicWebOrigin,
      transport: config.transport,
    });
  }

  if (provider === 'resend') {
    return new ResendMailer({
      apiKey: config.apiKey!.trim(),
      from: config.from!.trim(),
      publicWebOrigin: config.publicWebOrigin,
      sandboxMode: config.sandboxMode ?? true,
      domainVerified: config.domainVerified ?? false,
      fetchImpl: config.fetchImpl,
      sleepImpl: config.sleepImpl,
      maxRetries: config.maxRetries,
      logger: config.logger,
      onSandboxMessage: config.onSandboxMessage,
    });
  }

  return new PluggableTransactionalMailer({
    provider,
    publicWebOrigin: config.publicWebOrigin,
    transport: async () => {
      throw new Error(`[Mailer] EMAIL_PROVIDER=${provider} transport adapter is not installed yet`);
    },
  });
}
