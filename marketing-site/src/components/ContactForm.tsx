'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/siteConfig';

type Topic = 'early-access' | 'pro' | 'team' | 'custom' | 'dpa' | 'support';

const TOPIC_LABELS: Record<Topic, string> = {
  'early-access': 'Request early access',
  pro: 'Request Pro upgrade',
  team: 'Team plan inquiry',
  custom: 'Custom workflows inquiry',
  dpa: 'Request Data Processing Addendum (DPA)',
  support: 'Support or security question',
};

export function ContactForm({ defaultTopic = 'early-access' }: { defaultTopic?: Topic }) {
  const [topic, setTopic] = useState<Topic>(defaultTopic);

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('topic');
    if (raw === 'pro' || raw === 'team' || raw === 'custom' || raw === 'dpa' || raw === 'support' || raw === 'early-access') {
      setTopic(raw);
    }
  }, []);
  const [name, setName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [company, setCompany] = useState('');
  const [useCase, setUseCase] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError('');
    setPending(true);
    try {
      const apiBase = SITE_CONFIG.apiBaseUrl || '';
      const resp = await fetch(`${apiBase}/v1/public/leads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          topic,
          name,
          workEmail,
          company,
          useCase,
          website,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { message?: string };
      if (!resp.ok) {
        setError(data.message || 'Could not submit your request. Please check your details and try again.');
        return;
      }
      setSubmitted(true);
    } catch {
      setError('Could not reach the server. Please try again in a moment.');
    } finally {
      setPending(false);
    }
  }

  if (submitted) {
    return (
      <div className="rounded-[12px] border border-[#2CC5B4] bg-[#E6F8F4] p-8">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#0F1B33]" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <h2 className="text-[20px] font-bold text-[#0F1B33]">Request received</h2>
            <p className="mt-2 text-[15px] leading-[1.6] text-[#44506A]">
              Thank you, {name}. Your request has been saved and our team will follow up at <strong>{workEmail}</strong>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-[12px] border border-[#E3E9F3] bg-[#FFFFFF] p-8 shadow-[0_8px_24px_rgba(15,27,51,0.05)]">
      <div>
        <label htmlFor="contact-topic" className="block text-[14px] font-semibold text-[#0F1B33]">
          How can we help?
        </label>
        <select
          id="contact-topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value as Topic)}
          className="mt-1.5 w-full rounded-[10px] border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2.5 text-[15px] text-[#0F1B33] focus:border-[#2F6FED] focus:outline-none focus:ring-2 focus:ring-[#2F6FED]/20"
        >
          {Object.entries(TOPIC_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="block text-[14px] font-semibold text-[#0F1B33]">
            Full name
          </label>
          <input
            id="contact-name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Doe"
            className="mt-1.5 w-full rounded-[10px] border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2.5 text-[15px] text-[#0F1B33] focus:border-[#2F6FED] focus:outline-none focus:ring-2 focus:ring-[#2F6FED]/20"
          />
        </div>

        <div>
          <label htmlFor="contact-email" className="block text-[14px] font-semibold text-[#0F1B33]">
            Work email
          </label>
          <input
            id="contact-email"
            type="email"
            required
            value={workEmail}
            onChange={(e) => setWorkEmail(e.target.value)}
            placeholder="jane@company.com"
            className="mt-1.5 w-full rounded-[10px] border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2.5 text-[15px] text-[#0F1B33] focus:border-[#2F6FED] focus:outline-none focus:ring-2 focus:ring-[#2F6FED]/20"
          />
        </div>
      </div>

      <div>
        <label htmlFor="contact-company" className="block text-[14px] font-semibold text-[#0F1B33]">
          Company
        </label>
        <input
          id="contact-company"
          type="text"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Acme Inc."
          className="mt-1.5 w-full rounded-[10px] border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2.5 text-[15px] text-[#0F1B33] focus:border-[#2F6FED] focus:outline-none focus:ring-2 focus:ring-[#2F6FED]/20"
        />
      </div>

      <div>
        <label htmlFor="contact-usecase" className="block text-[14px] font-semibold text-[#0F1B33]">
          What do you want to do with CactusClaw?
        </label>
        <textarea
          id="contact-usecase"
          required
          minLength={10}
          rows={4}
          value={useCase}
          onChange={(e) => setUseCase(e.target.value)}
          placeholder="Tell us about your spreadsheets, slide decks, research, or file workflows..."
          className="mt-1.5 w-full rounded-[10px] border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2.5 text-[15px] text-[#0F1B33] focus:border-[#2F6FED] focus:outline-none focus:ring-2 focus:ring-[#2F6FED]/20"
        />
      </div>

      {/* Honeypot field hidden from human users */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {error && (
        <p className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[14px] text-[#C53030]" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-[48px] w-full items-center justify-center rounded-[12px] bg-[#2F6FED] px-6 text-[15px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#2459C7] disabled:opacity-60"
      >
        {pending ? 'Submitting…' : 'Submit request'}
      </button>
    </form>
  );
}
