import type { RoutePath } from '../lib/validation';

interface LegalPageProps {
  onNavigate: (path: RoutePath) => void;
}

const PRIVACY_SECTIONS = [
  {
    heading: '1. Information We Collect',
    body: 'We collect information that you provide directly to us, such as when you create an account, update your recovery email, or contact us for support.',
  },
  {
    heading: '2. How We Use Your Information',
    body: 'We use the information we collect to provide, maintain, and improve our services, manage account access, and communicate with you.',
  },
  {
    heading: '3. Information Sharing',
    body: 'We do not sell, trade, or rent your personal information to third parties. We may share your information only in certain limited circumstances as described in this policy.',
  },
  {
    heading: '4. Data Security',
    body: 'We implement appropriate technical and organizational measures, including salted password hashing and session expiration controls, to protect your personal information against unauthorized access, alteration, disclosure, or destruction.',
  },
  {
    heading: '5. Your Rights',
    body: 'You have the right to access, update, or delete your personal information at any time directly from your account settings.',
  },
  {
    heading: '6. Cookies and Tracking',
    body: 'We use essential cookies to keep you signed in and protect account forms. You can manage cookie preferences in your browser settings.',
  },
  {
    heading: '7. Changes to This Policy',
    body: 'We may update our Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy on this page.',
  },
];

export function PrivacyPolicyPage({ onNavigate }: LegalPageProps) {
  return (
    <main className="mx-auto w-full max-w-[540px] flex-1 px-6 pt-3 pb-10">
      <header className="mb-5">
        <h1 className="font-display text-[28px] font-bold tracking-[-0.015em] text-white">
          Privacy Policy
        </h1>
        <p className="mt-1 text-xs text-zinc-400">Last updated: 12/23/2026</p>
      </header>

      <div className="space-y-3.5">
        {PRIVACY_SECTIONS.map((section) => (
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
