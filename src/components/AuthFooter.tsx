import type { RoutePath } from '../lib/validation';

interface AuthFooterProps {
  onNavigate: (path: RoutePath) => void;
}

export function AuthFooter({ onNavigate }: AuthFooterProps) {
  return (
    <footer className="mt-auto w-full px-6 pb-7 pt-12">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <div className="h-px w-full bg-zinc-800/70" />
        <nav
          aria-label="Legal links"
          className="flex items-center gap-2 text-xs text-zinc-400"
        >
          <a
            href="/auth/terms"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/auth/terms');
            }}
            className="transition-colors hover:text-zinc-200 hover:underline underline-offset-4 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c]"
          >
            Privacy Policy
          </a>
          <span aria-hidden="true" className="text-zinc-600">
            •
          </span>
          <a
            href="/auth/tos"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/auth/tos');
            }}
            className="transition-colors hover:text-zinc-200 hover:underline underline-offset-4 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c]"
          >
            Terms of Service
          </a>
        </nav>
      </div>
    </footer>
  );
}
