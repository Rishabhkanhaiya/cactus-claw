export interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface LegalDocument {
  id: 'terms' | 'privacy' | 'acceptable-use' | 'subprocessors';
  title: string;
  effectiveDate: string;
  summary: string;
  sections: LegalSection[];
}

export const LEGAL_DOCUMENTS: Record<string, LegalDocument> = {
  'docs/legal/TERMS_OF_SERVICE.md': {
    id: 'terms',
    title: 'Terms of Service',
    effectiveDate: 'December 23, 2026',
    summary:
      'These Terms of Service govern your access to and use of CactusClaw Workspace, the CactusClaw Customer Portal, and related APIs provided by Trelio Tech.',
    sections: [
      {
        heading: '1. Acceptance of Terms',
        paragraphs: [
          'By downloading, installing, accessing, or using CactusClaw ("Service"), you agree to be bound by these Terms of Service ("Terms") and our Privacy Policy and Acceptable Use Policy. If you are using the Service on behalf of an organization, you represent that you have authority to bind that organization to these Terms.',
        ],
      },
      {
        heading: '2. Accounts & Eligibility',
        paragraphs: [
          'You must provide accurate account information and maintain the security of your login credentials and connected workspace sessions. You are responsible for all activity occurring under your account.',
          'You must be at least 18 years old (or the age of legal majority in your jurisdiction) to create an account or purchase a subscription.',
        ],
      },
      {
        heading: '3. Software License & Permitted Use',
        paragraphs: [
          'Subject to your compliance with these Terms, Trelio Tech grants you a limited, non-exclusive, non-transferable, revocable license to install and use the CactusClaw desktop application on supported Windows devices for your internal business or personal productivity.',
          'You agree not to reverse-engineer, decompile, circumvent usage caps, or resell access to the Service except as expressly permitted in writing.',
        ],
      },
      {
        heading: '4. Billing, Credits & Subscriptions',
        paragraphs: [
          'Paid plans, credit allowances, and billing intervals are managed through the Billing section of the Customer Portal (/portal#/billing). Usage is metered in credits against your plan’s monthly and rate limits.',
          'When a usage cap is reached, new AI task runs pause cleanly without automatic overage charges unless you upgrade your plan or purchase an additional credit pack where offered.',
        ],
      },
      {
        heading: '5. Customer Content & Human Review Responsibility',
        paragraphs: [
          'You retain all ownership rights to the local files on your computer and the outputs generated for you by CactusClaw.',
          'CactusClaw prepares drafts—including spreadsheets, formulas, presentations, research briefs, and file operations—for your inspection. You are solely responsible for reviewing calculations, citations, formatting, and file changes before relying on or sharing any output.',
        ],
      },
      {
        heading: '6. Disclaimers & Limitation of Liability',
        paragraphs: [
          'The Service is provided on an "as is" and "as available" basis. To the maximum extent permitted by applicable law, Trelio Tech disclaims all implied warranties of merchantability, fitness for a particular purpose, and non-infringement.',
          'To the maximum extent permitted by law, Trelio Tech’s aggregate liability arising out of or relating to the Service will not exceed the amounts paid by you for the Service in the twelve (12) months preceding the claim.',
        ],
      },
      {
        heading: '7. Termination & Account Deletion',
        paragraphs: [
          'You may stop using the Service and permanently delete your account at any time from the Customer Portal (/portal). We may suspend or terminate access if you materially breach these Terms or the Acceptable Use Policy.',
        ],
      },
      {
        heading: '8. Contact',
        paragraphs: [
          'Questions regarding these Terms may be sent to contact@treliotech.com or submitted through our Contact & Support page (/contact).',
        ],
      },
    ],
  },
  'docs/legal/PRIVACY_POLICY.md': {
    id: 'privacy',
    title: 'Privacy Policy',
    effectiveDate: 'December 23, 2026',
    summary:
      'This Privacy Policy explains how CactusClaw (operated by Trelio Tech) handles your account data, local workspace files, AI task requests, and optional third-party connectors.',
    sections: [
      {
        heading: '1. Local-First File Handling',
        paragraphs: [
          'CactusClaw runs locally on your Windows computer. Your source spreadsheets, documents, and generated deliverables stay in your local workspace folder.',
          'When you run an AI task, only the text and context required to fulfill that task are transmitted over encrypted HTTPS (TLS) through the CactusClaw service to the selected AI model provider.',
        ],
      },
      {
        heading: '2. Information We Collect & Store',
        paragraphs: [
          'We store only the account and operational metadata needed to authenticate you, enforce plan limits, and provide billing:',
        ],
        bullets: [
          'Account profile: your name, email address, and current plan tier.',
          'Usage ledger: credit balances, request timestamps, model identifiers, and cost totals. Prompt bodies are not stored in our database.',
          'Security & device records: sign-in events, session identifiers, and connected desktop device metadata.',
          'Billing records: subscription status and invoice references processed via our payment partner (Razorpay).',
        ],
      },
      {
        heading: '3. Google Workspace & Third-Party Connectors',
        paragraphs: [
          'Connecting Google Workspace or Marketplace connectors is optional. Google connectors request read-only permissions for the specific services you choose (such as Drive files, Docs, Sheets, Slides, or Calendar events), displayed during Google Sign-In.',
          'Authorization tokens are retained locally in your desktop environment to maintain the connection. You can disconnect at any time inside CactusClaw and revoke access from your Google Account’s third-party permissions page.',
        ],
      },
      {
        heading: '4. Your Privacy Rights (Export & Deletion)',
        paragraphs: [
          'You have full control over your account data. From the Customer Portal (/portal), you can export a machine-readable JSON copy of your account data or permanently delete your account and associated records at any time.',
        ],
      },
      {
        heading: '5. Subprocessors & Data Transfers',
        paragraphs: [
          'We work with vetted infrastructure and AI model providers listed on our Subprocessors page (/legal/subprocessors). Business customers requiring a Data Processing Addendum can request execution via /legal/dpa.',
        ],
      },
      {
        heading: '6. Contact',
        paragraphs: [
          'For privacy inquiries, data access requests, or connector questions, contact contact@treliotech.com.',
        ],
      },
    ],
  },
  'legal/acceptable-use.md': {
    id: 'acceptable-use',
    title: 'Acceptable Use Policy',
    effectiveDate: 'December 23, 2026',
    summary:
      'This Acceptable Use Policy sets the safety, security, and fair-use standards for all users of CactusClaw Workspace and its APIs.',
    sections: [
      {
        heading: '1. Lawful Use',
        paragraphs: [
          'You may use CactusClaw only for lawful personal or business workflows. You are responsible for ensuring that your use of the Service and any files you process comply with applicable local, national, and international laws.',
        ],
      },
      {
        heading: '2. Prohibited Activities',
        paragraphs: ['You agree not to use CactusClaw to:'],
        bullets: [
          'Violate applicable laws, regulations, or third-party intellectual property and privacy rights.',
          'Bypass or tamper with usage caps, credit accounting, rate limits, or authentication controls.',
          'Probe, scan, reverse-engineer, or disrupt CactusClaw APIs, infrastructure, or other users’ sessions.',
          'Automate spam, abusive scraping, malware distribution, or unauthorized access to third-party systems.',
          'Generate or distribute unlawful, deceptive, or harmful content in violation of underlying AI provider safety policies.',
        ],
      },
      {
        heading: '3. Enforcement & Reporting',
        paragraphs: [
          'We reserve the right to throttle, suspend, or terminate accounts that violate this Acceptable Use Policy or pose a security risk to the Service.',
          'To report abuse or a security concern, please contact contact@treliotech.com or submit details via /contact.',
        ],
      },
    ],
  },
  'legal/subprocessors.md': {
    id: 'subprocessors',
    title: 'Subprocessors',
    effectiveDate: 'December 23, 2026',
    summary:
      'CactusClaw uses the following third-party subprocessors to deliver AI task execution, cloud hosting, authentication, and payment processing.',
    sections: [
      {
        heading: '1. Current Subprocessors',
        paragraphs: [
          'Each subprocessor below is evaluated for security and data-protection practices and receives only the data required to perform its designated function:',
        ],
        table: {
          headers: ['Subprocessor', 'Purpose', 'Location'],
          rows: [
            ['Anthropic', 'AI task processing & draft generation', 'United States'],
            ['OpenAI', 'AI task processing & draft generation', 'United States'],
            ['Google (Gemini & OAuth)', 'AI task processing & optional Google Sign-In', 'United States'],
            ['Vercel', 'Web hosting, edge routing & serverless API compute', 'United States / Global Edge'],
            ['Razorpay', 'Subscription billing & payment processing', 'India / Global'],
          ],
        },
      },
      {
        heading: '2. Updates & Notifications',
        paragraphs: [
          'We update this list whenever we add or replace a subprocessor that handles customer data. Enterprise and DPA customers may subscribe to advance change notifications by contacting contact@treliotech.com.',
        ],
      },
    ],
  },
};
