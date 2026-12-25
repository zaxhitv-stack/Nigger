import { useState } from 'react';
import type { RoutePath } from '../lib/validation';

interface BrandHeaderProps {
  onNavigate: (path: RoutePath) => void;
  targetPath?: RoutePath;
  compact?: boolean;
}

export function BrandHeader({
  onNavigate,
  targetPath = '/auth/login',
  compact = false,
}: BrandHeaderProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <header
      className={`flex justify-center ${
        compact ? 'pt-7 pb-4' : 'pt-10 pb-6 sm:pt-12'
      }`}
    >
      <a
        href={targetPath}
        onClick={(e) => {
          e.preventDefault();
          onNavigate(targetPath);
        }}
        className="group inline-flex items-center gap-3 rounded-lg px-2 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5c16c]"
        aria-label="rulf.pro home"
      >
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#08080a]">
          {!imgFailed ? (
            <img
              src="/assets/aistudio/image_8e7a5089.png"
              alt="rulf.pro logo"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full scale-[1.6] object-cover transition-transform duration-200 group-hover:scale-[1.66]"
            />
          ) : (
            <span className="font-display text-lg font-bold text-[#e5c16c]">
              R
            </span>
          )}
        </span>
        <span className="font-display text-lg font-semibold tracking-tight text-zinc-100 whitespace-nowrap">
          rulf.pro
        </span>
      </a>
    </header>
  );
}
