import { useEffect, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { formatCurrency } from '../../lib/dashboardNav';
import {
  formatSingleOrderExportText,
  truncateOrderId,
  type CardOrder,
  type PurchasedCard,
} from '../../lib/orders';

interface OrderDetailsModalProps {
  order: CardOrder;
  onClose: () => void;
}

function formatModalDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function downloadTextFile(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

interface CopyFieldButtonProps {
  value: string;
  label: string;
  copiedKey: string | null;
  fieldKey: string;
  onCopy: (fieldKey: string, value: string) => void;
}

function CopyFieldButton({
  value,
  label,
  copiedKey,
  fieldKey,
  onCopy,
}: CopyFieldButtonProps) {
  if (!value) return null;
  const isCopied = copiedKey === fieldKey;
  return (
    <button
      type="button"
      onClick={() => onCopy(fieldKey, value)}
      aria-label={isCopied ? `${label} copied` : `Copy ${label}`}
      title={isCopied ? 'Copied' : `Copy ${label}`}
      className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
    >
      {isCopied ? (
        <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

interface CardFieldProps {
  label: string;
  value: string;
  fieldKey: string;
  copiedKey: string | null;
  onCopy: (fieldKey: string, value: string) => void;
  copyable?: boolean;
}

function CardField({
  label,
  value,
  fieldKey,
  copiedKey,
  onCopy,
  copyable = true,
}: CardFieldProps) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <div className="mt-0.5 flex items-start justify-between gap-1.5">
        <p className="min-w-0 break-words text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100">
          {value || '—'}
        </p>
        {copyable && value && (
          <CopyFieldButton
            value={value}
            label={label}
            copiedKey={copiedKey}
            fieldKey={fieldKey}
            onCopy={onCopy}
          />
        )}
      </div>
    </div>
  );
}

function renderCardBlock(
  card: PurchasedCard,
  index: number,
  copiedKey: string | null,
  onCopy: (fieldKey: string, value: string) => void
) {
  const badgeText = [card.brand, card.type].filter(Boolean).join(' ') || 'CARD';

  return (
    <div
      key={`${card.cardNumber}-${index}`}
      className="rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#141418]"
    >
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-display text-[13.5px] font-semibold text-zinc-950 dark:text-white">
          Card #{index + 1}
        </h4>
        <span className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-zinc-700 dark:border-zinc-700 dark:bg-[#1d1d22] dark:text-zinc-300">
          {badgeText}
        </span>
      </div>

      {/* Highlighted Card Number Box */}
      <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-blue-500/40 bg-blue-50/60 px-3.5 py-2.5 dark:border-blue-500/35 dark:bg-blue-950/20">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Card Number
          </p>
          <p className="mt-0.5 font-mono text-[14px] font-semibold tracking-wide text-blue-700 dark:text-blue-400">
            {card.cardNumber}
          </p>
        </div>
        <CopyFieldButton
          value={card.cardNumber}
          label="Card Number"
          copiedKey={copiedKey}
          fieldKey={`card-${index}-number`}
          onCopy={onCopy}
        />
      </div>

      {/* Detailed Metadata Grid */}
      <div className="mt-3.5 grid grid-cols-3 gap-x-3 gap-y-3">
        <CardField
          label="CVV"
          value={card.cvv}
          fieldKey={`card-${index}-cvv`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />
        <CardField
          label="Expiry"
          value={card.expiry}
          fieldKey={`card-${index}-expiry`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />
        <CardField
          label="Name"
          value={card.name}
          fieldKey={`card-${index}-name`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />

        <CardField
          label="Email"
          value={card.email}
          fieldKey={`card-${index}-email`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />
        <CardField
          label="Phone"
          value={card.phone}
          fieldKey={`card-${index}-phone`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />
        <CardField
          label="Address"
          value={card.address}
          fieldKey={`card-${index}-address`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />

        <CardField
          label="City"
          value={card.city}
          fieldKey={`card-${index}-city`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />
        <CardField
          label="State"
          value={card.state}
          fieldKey={`card-${index}-state`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />
        <CardField
          label="ZIP"
          value={card.zip}
          fieldKey={`card-${index}-zip`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />

        <CardField
          label="BIN"
          value={card.bin}
          fieldKey={`card-${index}-bin`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />
        <CardField
          label="Brand"
          value={card.brand}
          fieldKey={`card-${index}-brand`}
          copiedKey={copiedKey}
          onCopy={onCopy}
          copyable={false}
        />
        <CardField
          label="Type"
          value={card.type}
          fieldKey={`card-${index}-type`}
          copiedKey={copiedKey}
          onCopy={onCopy}
          copyable={false}
        />

        <CardField
          label="Level"
          value={card.level}
          fieldKey={`card-${index}-level`}
          copiedKey={copiedKey}
          onCopy={onCopy}
          copyable={false}
        />
        <CardField
          label="Issuer"
          value={card.issuer}
          fieldKey={`card-${index}-issuer`}
          copiedKey={copiedKey}
          onCopy={onCopy}
          copyable={false}
        />
        <CardField
          label="Country"
          value={card.country}
          fieldKey={`card-${index}-country`}
          copiedKey={copiedKey}
          onCopy={onCopy}
          copyable={false}
        />

        <CardField
          label="IP Address"
          value={card.ipAddress}
          fieldKey={`card-${index}-ip`}
          copiedKey={copiedKey}
          onCopy={onCopy}
        />
      </div>
    </div>
  );
}

export function OrderDetailsModal({ order, onClose }: OrderDetailsModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleCopy = async (fieldKey: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(fieldKey);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === fieldKey ? null : current));
      }, 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const handleExportOrder = () => {
    const content = formatSingleOrderExportText(order);
    if (!content) return;
    downloadTextFile(`order-${order.id}.txt`, content);
  };

  const primaryBrand = order.cards[0]?.brand || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-details-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-[460px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#111114]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0">
            <h2
              id="order-details-modal-title"
              className="font-display text-[17px] font-bold text-zinc-950 dark:text-white"
            >
              Order Details
            </h2>
            <p className="mt-0.5 truncate text-[12.5px] text-zinc-500 dark:text-zinc-400">
              Cards from{' '}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {order.baseName}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order details"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="rulf-scrollbar flex-1 overflow-y-auto px-5 pb-5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleExportOrder}
              disabled={order.cards.length === 0}
              className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[12.5px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap dark:border-zinc-700 dark:bg-[#18181c] dark:text-zinc-100 dark:hover:bg-[#222228]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export This Order</span>
            </button>
          </div>

          {/* Summary Box */}
          <div className="mt-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#141418]">
            <div className="grid grid-cols-3 gap-3 text-[12px]">
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Order ID:
                </p>
                <div className="mt-1 flex items-center gap-1">
                  <span className="truncate font-mono font-medium text-zinc-900 dark:text-zinc-100">
                    {truncateOrderId(order.id)}
                  </span>
                  <CopyFieldButton
                    value={order.id}
                    label="Order ID"
                    copiedKey={copiedKey}
                    fieldKey="summary-order-id"
                    onCopy={handleCopy}
                  />
                </div>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Base Name:
                </p>
                <p className="mt-1 break-words font-semibold text-zinc-900 dark:text-zinc-100">
                  {order.baseName}
                </p>
              </div>

              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Quantity:
                </p>
                <p className="mt-1 font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {order.quantity} cards
                </p>
              </div>
            </div>

            <div className="mt-3.5">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Purchased BINs:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {order.bins.length > 0 ? (
                  order.bins.map((bin) => (
                    <span
                      key={bin}
                      className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11.5px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-[#1c1c21] dark:text-zinc-200"
                    >
                      {primaryBrand ? `${bin} · ${primaryBrand}` : bin}
                    </span>
                  ))
                ) : (
                  <span className="text-[12px] text-zinc-500 dark:text-zinc-400">
                    —
                  </span>
                )}
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-3 text-[12px] sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Price per Card:
                </p>
                <p className="mt-1 font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {formatCurrency(order.pricePerCard)}
                </p>
              </div>

              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Total Amount:
                </p>
                <p className="mt-1 text-[13.5px] font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatCurrency(order.totalAmount)}
                </p>
              </div>

              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Status:
                </p>
                <span className="mt-1 inline-flex items-center rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950">
                  {order.status}
                </span>
              </div>

              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Refund Policy:
                </p>
                <span className="mt-1 inline-flex items-center rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-[#1c1c21] dark:text-zinc-200">
                  {order.refundPolicy}
                </span>
              </div>
            </div>

            <div className="mt-3.5">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Date:
              </p>
              <p className="mt-0.5 tabular-nums text-[12px] font-medium text-zinc-800 dark:text-zinc-200">
                {formatModalDate(order.createdAt)}
              </p>
            </div>
          </div>

          {/* Cards List */}
          <div className="mt-4">
            <h3 className="font-display text-[13.5px] font-semibold text-zinc-950 dark:text-white">
              Cards ({order.cards.length}):
            </h3>

            {order.cards.length === 0 ? (
              <p className="mt-2 rounded-lg border border-zinc-200/80 bg-zinc-50 p-4 text-center text-[12.5px] text-zinc-500 dark:border-zinc-800 dark:bg-[#141418] dark:text-zinc-400">
                No card details recorded for this order.
              </p>
            ) : (
              <div className="mt-2.5 space-y-3">
                {order.cards.map((card, idx) =>
                  renderCardBlock(card, idx, copiedKey, handleCopy)
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
