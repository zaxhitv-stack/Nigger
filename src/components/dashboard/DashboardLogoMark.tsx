import { useState } from 'react';

interface DashboardLogoMarkProps {
  size?: 'sm' | 'md';
  className?: string;
}

export function DashboardLogoMark({
  size = 'md',
  className = '',
}: DashboardLogoMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const sizeClass = size === 'sm' ? 'h-9 w-9' : 'h-10 w-10';

  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 dark:border-zinc-800/90 dark:bg-[#18181b] ${sizeClass} ${className}`}
    >
      {!imgFailed ? (
        <img
          src="/assets/aistudio/image_8e7a5089.png"
          alt="rulf.pro"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full scale-[1.55] object-cover"
        />
      ) : (
        <span className="font-display text-sm font-bold text-[#e5c16c]">R</span>
      )}
    </span>
  );
}
