import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { SITE_CONFIG } from '@/lib/siteConfig';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.siteUrl),
  title: 'CactusClaw — Your AI Assistant for Everyday Office Work',
  description:
    'Describe the task. CactusClaw builds the spreadsheet, slide deck, or research summary on your computer, and you review it before it goes anywhere.',
  openGraph: {
    title: 'CactusClaw — Your AI Assistant for Everyday Office Work',
    description:
      'Build spreadsheets, slide decks, and sourced research summaries on your computer, reviewed by you before sharing.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="marketing-site min-h-screen flex flex-col text-[#44506A] selection:bg-[#EAF2FF] selection:text-[#0F1B33]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-[12px] focus:bg-[#2F6FED] focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#2F6FED] focus:ring-offset-2"
        >
          Skip to main content
        </a>
        <Navbar />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
