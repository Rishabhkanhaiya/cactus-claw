-- Defense in depth: enable Row Level Security on all tables inside cactusclaw
-- so Supabase Data API (anon/authenticated) cannot access rows without explicit policies,
-- while direct backend connections running as table owner / BYPASSRLS continue normally.

ALTER TABLE cactusclaw.schema_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.oauth_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.verification_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.pkce_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.user_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.billing_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.billing_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.error_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.client_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.tamper_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.usage_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.pilot_report_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.pilot_report_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.pilot_report_worker_health ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.sign_in_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.download_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.install_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.invite_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.invite_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.admin_backup_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.admin_2fa_recovery_requests ENABLE ROW LEVEL SECURITY;
