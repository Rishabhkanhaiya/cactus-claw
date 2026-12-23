import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { ROLE_USE_CASES, WORKFLOW_USE_CASES } from '../../marketing-site/src/lib/useCasesData';

import '../../shared/design-tokens.css';
import './auth.css';

export function PortalBrandMark() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#101419' }}>
      <svg width="25" height="25" viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path
          d="M14 24V7a2.5 2.5 0 0 1 5 0v5m-5 7h-2.5A5.5 5.5 0 0 1 6 13.5v-2a2 2 0 0 1 4 0v2a1.5 1.5 0 0 0 1.5 1.5H14"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M14 19h2.5a7.5 7.5 0 0 0 7.5-7.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
      <span style={{ fontSize: 17, fontWeight: 500, letterSpacing: '-0.025em', color: '#101419' }}>
        CactusClaw
      </span>
    </span>
  );
}

export function PortalHeader({
  signedInUser,
  onSignOut,
}: {
  signedInUser?: { name: string; email: string } | null;
  onSignOut?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const useCasesDetailsRef = useRef<HTMLDetailsElement>(null);
  const resourcesDetailsRef = useRef<HTMLDetailsElement>(null);

  function syncMegaMenuState() {
    const ucOpen = Boolean(useCasesDetailsRef.current?.open);
    const resOpen = Boolean(resourcesDetailsRef.current?.open);
    setMegaMenuOpen(ucOpen || resOpen);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`site-header${scrolled || megaMenuOpen ? ' scrolled' : ''}`}>
      <div className="site-header-inner">
        <div className="site-header-left">
          <a className="auth-brand" href="/" aria-label="CactusClaw home">
            <PortalBrandMark />
          </a>
          <nav aria-label="Primary navigation" className="site-nav">
            <a href="/product" className="site-nav-link">Product</a>

            <details
              ref={useCasesDetailsRef}
              className="site-nav-details"
              onToggle={(event) => {
                if (event.currentTarget.open && resourcesDetailsRef.current) {
                  resourcesDetailsRef.current.open = false;
                }
                syncMegaMenuState();
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') {
                  if (resourcesDetailsRef.current) resourcesDetailsRef.current.open = false;
                  event.currentTarget.open = true;
                  syncMegaMenuState();
                }
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) {
                  event.currentTarget.open = false;
                  syncMegaMenuState();
                }
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  event.currentTarget.open = false;
                  syncMegaMenuState();
                }
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                syncMegaMenuState();
                event.currentTarget.querySelector('summary')?.focus();
              }}
            >
              <summary className="site-nav-summary">
                <span>Use cases</span>
                <svg className="site-nav-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <div className="site-megamenu">
                <div className="site-megamenu-grid">
                  <div className="site-megamenu-cta">
                    <p className="site-megamenu-headline">Built for<br />every team</p>
                    <div className="site-megamenu-actions">
                      <a href="/use-cases" className="site-megamenu-btn-dark">See overview</a>
                      <a href="/docs/your-first-task" className="site-megamenu-btn-light">Quickstart docs</a>
                    </div>
                  </div>
                  <div className="site-megamenu-col">
                    <p className="site-megamenu-label">Workflow use cases</p>
                    <ul className="site-megamenu-list">
                      {WORKFLOW_USE_CASES.map((item) => (
                        <li key={item.slug}>
                          <a href={`/use-cases/${item.slug}`}>{item.menuTitle}</a>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="site-megamenu-col">
                    <p className="site-megamenu-label">Teams &amp; roles</p>
                    <ul className="site-megamenu-list">
                      {ROLE_USE_CASES.map((item) => (
                        <li key={item.slug}>
                          <a href={`/use-cases/${item.slug}`}>{item.menuTitle}</a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </details>

            <a href="/pricing" className="site-nav-link">Pricing</a>
            <a href="/enterprise" className="site-nav-link">Enterprise</a>

            <details
              ref={resourcesDetailsRef}
              className="site-nav-details"
              onToggle={(event) => {
                if (event.currentTarget.open && useCasesDetailsRef.current) {
                  useCasesDetailsRef.current.open = false;
                }
                syncMegaMenuState();
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') {
                  if (useCasesDetailsRef.current) useCasesDetailsRef.current.open = false;
                  event.currentTarget.open = true;
                  syncMegaMenuState();
                }
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) {
                  event.currentTarget.open = false;
                  syncMegaMenuState();
                }
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  event.currentTarget.open = false;
                  syncMegaMenuState();
                }
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                syncMegaMenuState();
                event.currentTarget.querySelector('summary')?.focus();
              }}
            >
              <summary className="site-nav-summary">
                <span>Resources</span>
                <svg className="site-nav-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <div className="site-megamenu">
                <div className="site-resources-grid">
                  <p className="site-megamenu-headline" style={{ maxWidth: '20ch' }}>
                    Find a guide or see what’s new.
                  </p>
                  <ul className="site-resources-list">
                    <li>
                      <a href="/docs" className="site-resources-link">
                        <span>
                          <strong>Documentation</strong>
                          <small>Installation, first tasks, and workflow guides.</small>
                        </span>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M7 7h10v10" /><path d="M7 17 17 7" />
                        </svg>
                      </a>
                    </li>
                    <li>
                      <a href="/releases" className="site-resources-link">
                        <span>
                          <strong>Changelog</strong>
                          <small>Release notes and desktop updates.</small>
                        </span>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M7 7h10v10" /><path d="M7 17 17 7" />
                        </svg>
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            </details>
          </nav>
        </div>
        <div className="site-header-cta">
          {signedInUser ? (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                aria-expanded={menuOpen}
                className="btn"
                style={{ height: 44, padding: '0 14px', borderRadius: 10, gap: 10 }}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span className="portal-avatar" style={{ width: 28, height: 28, fontSize: 12, borderRadius: 999 }}>
                  {signedInUser.name.slice(0, 1).toUpperCase()}
                </span>
                <span>{signedInUser.name}</span>
              </button>
              {menuOpen && (
                <div className="portal-account-menu">
                  <a href="/portal" onClick={() => setMenuOpen(false)}>Portal</a>
                  <a href="/download" onClick={() => setMenuOpen(false)}>Download</a>
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="portal-menu-signout"
                    >
                      Sign out
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <a href="/portal#/login" className="btn site-signin-btn">
                <span>Sign in</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 7h10v10" /><path d="M7 17 17 7" />
                </svg>
              </a>
              <a href="/download" className="btn site-cta-btn">
                <span>Download</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" />
                </svg>
              </a>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export function PortalFooter() {
  return (
    <footer className="site-footer">
      <div className="site-container">
        <div className="site-footer-grid">
          <div className="site-footer-brand">
            <a className="auth-brand" href="/"><PortalBrandMark /></a>
            <p className="site-footer-desc">
              Desktop AI assistant for spreadsheets, presentations, sourced research, and everyday office tasks — reviewed by you before anything goes anywhere.
            </p>
            <p className="site-footer-contact">
              Questions or support: <a href="/contact">Contact us</a>
            </p>
          </div>
          <div>
            <h3>Product</h3>
            <ul>
              <li><a href="/product">Product</a></li>
              <li><a href="/pricing">Pricing</a></li>
              <li><a href="/download">Download</a></li>
              <li><a href="/releases">Release Notes</a></li>
            </ul>
          </div>
          <div>
            <h3>Resources</h3>
            <ul>
              <li><a href="/docs">Documentation</a></li>
              <li><a href="/security">Security &amp; Privacy</a></li>
              <li><a href="/contact">Contact &amp; Support</a></li>
              <li><a href="/portal#/login">Customer Portal</a></li>
            </ul>
          </div>
          <div>
            <h3>Legal</h3>
            <ul>
              <li><a href="/legal/terms">Terms of Service</a></li>
              <li><a href="/legal/privacy">Privacy Policy</a></li>
              <li><a href="/legal/acceptable-use">Acceptable Use Policy</a></li>
              <li><a href="/legal/subprocessors">Subprocessors</a></li>
              <li><a href="/legal/dpa">Data Processing Addendum</a></li>
            </ul>
          </div>
        </div>
        <div className="site-footer-bottom">
          <span>© {new Date().getFullYear()} CactusClaw. Early access.</span>
          <span>Windows desktop • Human review required</span>
        </div>
      </div>
    </footer>
  );
}

interface AuthScreenProps {
  title: string;
  description: string;
  desktop?: boolean;
  children?: ReactNode;
}

export function AuthScreen({ title, description, desktop, children }: AuthScreenProps) {
  return (
    <div className="auth-screen">
      <PortalHeader />

      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-heading">
          <h1 id="auth-heading">{title}</h1>
          <p className="auth-description">{description}</p>
          {desktop && (
            <div className="auth-desktop-note">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="12" rx="2" />
                <path d="M12 16v4m-4 0h8" />
              </svg>
              You’ll return to the desktop app after signing in.
            </div>
          )}
          {children}
        </section>
      </main>

      <PortalFooter />
    </div>
  );
}

type AuthFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
};

export function AuthField({ id, label, hint, type = 'text', ...props }: AuthFieldProps) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-input-wrap">
        <input id={id} type={isPassword && visible ? 'text' : type} {...props} />
        {isPassword && (
          <button
            type="button"
            className="auth-toggle"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {hint && <p className="auth-hint">{hint}</p>}
    </div>
  );
}
