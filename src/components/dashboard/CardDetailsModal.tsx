import { useEffect } from 'react';
import { Check, X, ShoppingCart } from 'lucide-react';
import { formatCurrency } from '../../lib/dashboardNav';
import type { CardListing } from '../../lib/buyCards';

interface CardDetailsModalProps {
  card: CardListing;
  onClose: () => void;
  onBuyCard: (cardId: string) => void;
}

export function CardDetailsModal({
  card,
  onClose,
  onBuyCard,
}: CardDetailsModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const featureRow = (label: string, available: boolean) => (
    <div className="flex items-center justify-between py-2 border-b border-zinc-100 dark:border-zinc-800/80 last:border-b-0">
      <span className="text-[13px] font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </span>
      <span
        className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold ${
          available
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-zinc-400 dark:text-zinc-500'
        }`}
      >
        {available ? (
          <>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Available</span>
          </>
        ) : (
          <>
            <X className="h-3.5 w-3.5 text-red-500 dark:text-red-400" aria-hidden="true" />
            <span className="text-red-500 dark:text-red-400">Not Available</span>
          </>
        )}
      </span>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-details-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#111114]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h2
              id="card-details-modal-title"
              className="font-display text-[18px] font-bold text-zinc-950 dark:text-white"
            >
              Card Information
            </h2>
            <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
              Detailed information about this card
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close card details"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="rulf-scrollbar flex-1 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-[#16161b]">
            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Card Number:
              </p>
              <p className="mt-0.5 font-mono text-[13.5px] font-semibold text-blue-600 dark:text-blue-400">
                •••• {card.last4}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                BIN:
              </p>
              <p className="mt-0.5 font-mono text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                {card.bin}
              </p>
            </div>

            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                City:
              </p>
              <p className="mt-0.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                {card.city || '—'}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                State:
              </p>
              <p className="mt-0.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                {card.state || '—'}
              </p>
            </div>

            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                ZIP:
              </p>
              <p className="mt-0.5 font-mono text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                {card.zip || '—'}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Brand:
              </p>
              <p className="mt-0.5 text-[13px] font-semibold uppercase text-zinc-900 dark:text-zinc-100">
                {card.brand || '—'}
              </p>
            </div>

            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Type:
              </p>
              <p className="mt-0.5 text-[13px] font-semibold uppercase text-zinc-900 dark:text-zinc-100">
                {card.type || '—'}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Level:
              </p>
              <p className="mt-0.5 text-[13px] font-semibold uppercase text-zinc-900 dark:text-zinc-100">
                {card.level || '—'}
              </p>
            </div>

            <div className="col-span-2">
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Issuer:
              </p>
              <p className="mt-0.5 text-[13px] font-semibold uppercase text-zinc-900 dark:text-zinc-100">
                {card.issuer || '—'}
              </p>
            </div>

            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Country:
              </p>
              <p className="mt-0.5 text-[13px] font-semibold uppercase text-zinc-900 dark:text-zinc-100">
                {card.country || 'USA'}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Price:
              </p>
              <p className="mt-0.5 text-[13.5px] font-bold tabular-nums text-zinc-950 dark:text-white">
                {formatCurrency(card.pricePerCard)}
              </p>
            </div>

            <div className="col-span-2">
              <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
                Base:
              </p>
              <p className="mt-0.5 text-[13px] font-semibold text-zinc-950 dark:text-white">
                {card.baseName}
              </p>
            </div>
          </div>

          {/* Available Features Section */}
          <div className="mt-5">
            <h3 className="font-display text-[14px] font-bold text-zinc-950 dark:text-white mb-2">
              Available Features
            </h3>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 px-4 py-1 dark:border-zinc-800 dark:bg-[#16161b]">
              {featureRow('Email Address', card.hasEmail)}
              {featureRow('Full Name', card.hasName)}
              {featureRow('Phone Number', card.hasPhone)}
              {featureRow('Full Address', card.hasFullAddress)}
              {featureRow('Date of Birth', card.hasDob)}
              {featureRow('SSN', card.hasSsn)}
              {featureRow('IP Address', card.hasIpAddress)}
              {featureRow('User Agent', card.hasUserAgent)}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-[#141418]">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-4 py-2 text-[13px] font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1c1c21] dark:text-zinc-200 dark:hover:bg-[#25252b]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onBuyCard(card.id);
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            <span>Buy This Card</span>
          </button>
        </div>
      </div>
    </div>
  );
}
