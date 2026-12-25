import type { RoutePath } from '../lib/validation';

interface LegalPageProps {
  onNavigate: (path: RoutePath) => void;
}

const TOS_SECTIONS = [
  {
    heading: '1. Acceptance of Terms',
    body: 'By accessing and using rulf.pro, you accept and agree to be bound by the terms and provisions of this agreement.',
  },
  {
    heading: '2. Use License',
    body: 'Permission is granted to temporarily access the materials on rulf.pro for personal, non-commercial transitory viewing only.',
  },
  {
    heading: '3. User Account',
    body: 'You are responsible for maintaining the confidentiality of your account and password. You agree to accept responsibility for all activities that occur under your account.',
  },
  {
    heading: '4. Prohibited Uses',
    body: 'You may not use our service in any way that causes, or may cause, damage to the service or impairment of the availability or accessibility of the service.',
  },
  {
    heading: '5. Limitation of Liability',
    body: 'In no event shall rulf.pro or its suppliers be liable for any damages arising out of the use or inability to use the materials on our service.',
  },
  {
    heading: '6. Changes to Terms',
    body: 'We reserve the right to revise these terms of service at any time without notice. By using this service you are agreeing to be bound by the then current version of these terms of service.',
  },
];

export function TermsOfServicePage({ onNavigate }: LegalPageProps) {
  return (
    <main className="mx-auto w-full max-w-[540px] flex-1 px-6 pt-3 pb-10">
      <header className="mb-5">
        <h1 className="font-display text-[28px] font-bold tracking-[-0.015em] text-white">
          Terms of Service
        </h1>
        <p className="mt-1 text-xs text-zinc-400">Last updated: 12/23/2026</p>
      </header>

      <div className="space-y-4">
        {TOS_SECTIONS.map((section) => (
          <section key={section.heading}>
            <h2 className="font-display text-[16px] font-semibold tracking-tight text-zinc-100">
              {section.heading}
            </h2>
            <p className="mt-1 text-[13.5px] leading-snug text-zinc-400">
              {section.body}
            </p>
          </section>
        ))}
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        <a
          href="/auth/register"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/auth/register');
          }}
          className="inline-flex h-10 items-center justify-center rounded-md bg-zinc-200 px-4 text-[13px] font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c]"
        >
          Back to Register
        </a>
        <a
          href="/auth/login"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/auth/login');
          }}
          className="inline-flex h-10 items-center justify-center rounded-md border border-zinc-800 bg-[#111113] px-4 text-[13px] font-semibold text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c]"
        >
          Back to Login
        </a>
      </div>
    </main>
  );
}
