import { useState } from 'react';
import { formatLogTileBadge, type LogProduct } from '../../lib/buyLogs';

interface LogCardBannerProps {
  cardLabel: string;
  accentColor: string;
  labelColor: string;
  imageUrl?: string;
  watermarkPrefix?: string;
  watermarkSuffix?: string;
  compact?: boolean;
}

const TOPO_PATTERN_URL = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='260' viewBox='0 0 360 260' fill='none'>
    <path d='M-20 40C40 10 90 70 150 40C210 10 260 65 380 25' stroke='#ffffff' stroke-opacity='0.09' stroke-width='1.1'/>
    <path d='M-20 62C35 28 92 92 156 58C218 24 272 88 380 48' stroke='#ffffff' stroke-opacity='0.08' stroke-width='1.1'/>
    <path d='M-20 88C45 55 98 118 164 82C228 46 286 112 380 74' stroke='#ffffff' stroke-opacity='0.075' stroke-width='1.1'/>
    <path d='M-20 116C50 86 106 142 174 108C236 76 292 136 380 102' stroke='#ffffff' stroke-opacity='0.07' stroke-width='1.1'/>
    <path d='M-20 144C54 114 118 168 184 134C246 102 302 162 380 130' stroke='#ffffff' stroke-opacity='0.07' stroke-width='1.1'/>
    <path d='M-20 174C60 142 126 196 192 162C258 128 310 186 380 158' stroke='#ffffff' stroke-opacity='0.065' stroke-width='1.1'/>
    <path d='M-20 206C68 172 136 226 204 192C268 158 320 212 380 188' stroke='#ffffff' stroke-opacity='0.06' stroke-width='1.1'/>
    <ellipse cx='82' cy='62' rx='46' ry='28' stroke='#ffffff' stroke-opacity='0.08' stroke-width='1'/>
    <ellipse cx='82' cy='62' rx='26' ry='15' stroke='#ffffff' stroke-opacity='0.09' stroke-width='1'/>
    <ellipse cx='268' cy='102' rx='54' ry='32' stroke='#ffffff' stroke-opacity='0.075' stroke-width='1'/>
    <ellipse cx='268' cy='102' rx='30' ry='17' stroke='#ffffff' stroke-opacity='0.085' stroke-width='1'/>
    <ellipse cx='164' cy='182' rx='60' ry='30' stroke='#ffffff' stroke-opacity='0.07' stroke-width='1'/>
    <ellipse cx='164' cy='182' rx='32' ry='15' stroke='#ffffff' stroke-opacity='0.08' stroke-width='1'/>
    <ellipse cx='316' cy='46' rx='28' ry='16' stroke='#ffffff' stroke-opacity='0.07' stroke-width='1'/>
  </svg>`
)}")`;

function safeHex(hex: string | undefined, fallback: string): string {
  return typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback;
}

export function LogCardBanner({
  cardLabel,
  accentColor,
  labelColor,
  imageUrl,
  watermarkPrefix = 'rulf',
  watermarkSuffix = '.pro',
  compact = false,
}: LogCardBannerProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const accent = safeHex(accentColor, '#2563eb');
  const textHex = safeHex(labelColor, '#ffffff');
  const showImage = Boolean(imageUrl && /^https?:\/\//i.test(imageUrl) && !imgFailed);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg bg-[#050608] ${
        compact ? 'aspect-[16/10]' : 'aspect-[16/11]'
      }`}
    >
      {/* Topographic contour pattern */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-95"
        style={{ backgroundImage: TOPO_PATTERN_URL }}
      />

      {/* Bottom accent ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%]"
        style={{
          background: `radial-gradient(ellipse 85% 90% at 50% 108%, ${accent}78 0%, ${accent}22 45%, transparent 78%)`,
        }}
      />

      {/* Subtle top vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/55 to-transparent"
      />

      {/* Center artwork / bold glowing label */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-5 pb-6 pt-4 text-center">
        {showImage ? (
          <img
            src={imageUrl}
            alt={cardLabel}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`max-w-[78%] object-contain drop-shadow-[0_0_22px_rgba(255,255,255,0.28)] ${
              compact ? 'max-h-[58%]' : 'max-h-[56%]'
            }`}
          />
        ) : (
          <span
            className={`select-none font-display font-black uppercase leading-none tracking-[0.04em] ${
              compact ? 'text-[26px]' : 'text-[clamp(30px,5.8vw,46px)]'
            }`}
            style={{
              color: textHex,
              textShadow: `0 0 22px ${accent}80, 0 0 10px ${textHex}66`,
            }}
          >
            {cardLabel || 'PRODUCT'}
          </span>
        )}
      </div>

      {/* Dual-tone watermark inside bottom of banner */}
      {(watermarkPrefix || watermarkSuffix) && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 z-10 flex items-center justify-center font-display font-bold tracking-tight ${
            compact ? 'bottom-3 text-[13px]' : 'bottom-4 text-[17px] sm:text-[19px]'
          }`}
          style={{ textShadow: '0 2px 12px rgba(0,0,0,0.85)' }}
        >
          <span className="text-[#3b82f6]">{watermarkPrefix}</span>
          <span className="text-white">{watermarkSuffix}</span>
        </div>
      )}

      {/* Bright accent bottom edge bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[3px]"
        style={{
          backgroundColor: accent,
          boxShadow: `0 0 14px ${accent}`,
        }}
      />
    </div>
  );
}

interface LogTileSurfaceProps {
  product: Pick<
    LogProduct,
    'cardLabel' | 'accentColor' | 'labelColor' | 'imageUrl' | 'badgeText' | 'price' | 'pricePrefix' | 'stock'
  >;
  compact?: boolean;
}

export function LogTileSurface({ product, compact = false }: LogTileSurfaceProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const bgHex = safeHex(product.accentColor, '#1f7a38');
  const fgHex = safeHex(product.labelColor, '#ffffff');
  const showImage = Boolean(
    product.imageUrl && /^https?:\/\//i.test(product.imageUrl) && !imgFailed
  );
  const badge = formatLogTileBadge(product);
  const soldOut = product.stock <= 0;

  return (
    <div
      className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-black/15 px-4 text-center shadow-sm transition-transform duration-150 ${
        compact ? 'aspect-[16/10]' : 'aspect-[4/3] sm:aspect-[16/10]'
      } ${soldOut ? 'opacity-65' : ''}`}
      style={{
        backgroundColor: bgHex,
        backgroundImage:
          'linear-gradient(180deg, rgba(255,255,255,0.09) 0%, rgba(0,0,0,0.14) 100%)',
      }}
    >
      {/* Top-right price pill matching reference screenshot */}
      <span
        className={`absolute top-2 right-2 z-10 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-tight text-white shadow-sm tabular-nums ${
          soldOut ? 'bg-zinc-900/90' : 'bg-[#ff0018]'
        }`}
      >
        {badge}
      </span>

      {showImage ? (
        <img
          src={product.imageUrl}
          alt={product.cardLabel}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="max-h-[58%] max-w-[78%] object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.28)]"
        />
      ) : (
        <span
          className={`select-none font-display font-extrabold leading-tight tracking-tight ${
            compact ? 'text-[20px]' : 'text-[22px] sm:text-[26px]'
          }`}
          style={{
            color: fgHex,
            textShadow:
              fgHex.toLowerCase() === '#ffffff' || fgHex.toLowerCase() === '#f8fafc'
                ? '0 2px 10px rgba(0,0,0,0.28)'
                : 'none',
          }}
        >
          {product.cardLabel || 'Item'}
        </span>
      )}
    </div>
  );
}
