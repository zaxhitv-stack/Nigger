import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ImagePlus,
  Info,
  Send,
  X,
} from 'lucide-react';
import type { DashboardSectionId } from '../../lib/dashboardNav';
import { createSupportTicket } from '../../lib/firebase';
import {
  TICKET_ISSUE_TYPES,
  TICKET_MAX_IMAGES,
  TICKET_MESSAGE_MAX_LENGTH,
  TICKET_PURCHASE_TYPES,
  TICKET_SUBJECT_MAX_LENGTH,
  validateProofFile,
  validateTicketSubmission,
  type ProofImageAttachment,
  type TicketIssueType,
  type TicketPurchaseType,
} from '../../lib/tickets';
import type { RoutePath } from '../../lib/validation';

interface CreateTicketPageProps {
  userId: string;
  onSelectSection: (section: DashboardSectionId) => void;
  onTicketCreated: (ticketId: string) => void;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

export function CreateTicketPage({
  userId,
  onSelectSection,
  onTicketCreated,
  onNavigateLegal,
}: CreateTicketPageProps) {
  const [issueType, setIssueType] = useState<TicketIssueType>('Other');
  const [relatedPurchase, setRelatedPurchase] =
    useState<TicketPurchaseType>('Card Order');
  const [orderRef, setOrderRef] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState<ProofImageAttachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = TICKET_MAX_IMAGES - attachments.length;
    if (remaining <= 0) {
      setError(`You can attach up to ${TICKET_MAX_IMAGES} proof images.`);
      return;
    }

    const nextItems: ProofImageAttachment[] = [];
    for (const file of files.slice(0, remaining)) {
      const check = validateProofFile(file);
      if (!check.valid) {
        setError(check.message);
        return;
      }
      nextItems.push({
        name: file.name,
        size: file.size,
        type: file.type,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (files.length > remaining) {
      setError(`Only the first ${remaining} image(s) were added (max ${TICKET_MAX_IMAGES}).`);
    }

    setAttachments((prev) => [...prev, ...nextItems]);
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const canSubmit =
    validateTicketSubmission({ subject, message }).valid && !submitting;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const check = validateTicketSubmission({ subject, message });
    if (!check.valid) {
      setError(check.message);
      return;
    }

    setSubmitting(true);
    try {
      const created = await createSupportTicket({
        uid: userId,
        issueType,
        relatedPurchase,
        orderRef,
        subject,
        message,
        proofNames: attachments.map((item) => item.name),
      });
      for (const item of attachments) {
        URL.revokeObjectURL(item.previewUrl);
      }
      onTicketCreated(created.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create your support ticket right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-7">
      <div>
        {/* Outer Page Header */}
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
            Create Support Ticket
          </h1>
          <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
            Create a new support ticket
          </p>
        </div>

        {/* Centered Form Column */}
        <div className="mx-auto mt-6 w-full max-w-[760px] space-y-4">
          {/* Subheader Row */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => onSelectSection('my-tickets')}
                aria-label="Back to my tickets"
                className="mt-0.5 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-300 dark:hover:bg-[#1d1d22] dark:hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <div>
                <h2 className="font-display text-[20px] font-bold tracking-tight text-zinc-950 dark:text-white">
                  Create Support Ticket
                </h2>
                <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                  Describe the issue and attach screenshots if you have proof. For support updates, join Telegram.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectSection('community')}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-[13px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 whitespace-nowrap shrink-0 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:bg-[#1d1d22]"
            >
              <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Join Telegram</span>
            </button>
          </div>

          {/* Red Important Rate-Limit Banner */}
          <div
            role="note"
            className="flex items-center gap-2.5 rounded-xl border border-red-500/40 bg-red-50/70 px-4 py-3 text-[13px] text-red-700 dark:border-red-500/35 dark:bg-red-950/20 dark:text-red-400"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <span className="font-semibold">Important:</span> You can only create 5 tickets in 24 hours. If you abuse this system, you will be banned immediately.
            </p>
          </div>

          {/* Neutral Info Banner */}
          <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200/80 bg-white px-4 py-3.5 text-[13px] leading-relaxed text-zinc-600 dark:border-zinc-800/80 dark:bg-[#111114] dark:text-zinc-300">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400"
              aria-hidden="true"
            />
            <p>
              Dead-card tickets may be auto-checked live. A live / valid card is <span className="font-semibold text-zinc-900 dark:text-white">not</span> refunded. Screenshots of 3DS / ID Check are <span className="font-semibold text-zinc-900 dark:text-white">not</span> proof of a decline. Deposit issues are sent to admins for manual review. Images: JPEG / PNG / WEBP / GIF only, max 3, ~2.5MB each.
            </p>
          </div>

          {/* Ticket Information Form Card */}
          <section
            aria-label="Ticket information form"
            className="rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
          >
            <div>
              <h3 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                Ticket Information
              </h3>
              <p className="mt-0.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                Choose the issue type, add details, and optionally upload proof images.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700 dark:bg-red-950/30 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="ticket-issue-type"
                  className="block text-[13px] font-medium text-zinc-900 dark:text-zinc-200"
                >
                  Issue type *
                </label>
                <select
                  id="ticket-issue-type"
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value as TicketIssueType)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
                >
                  {TICKET_ISSUE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ticket-related-purchase"
                  className="block text-[13px] font-medium text-zinc-900 dark:text-zinc-200"
                >
                  Related purchase
                </label>
                <select
                  id="ticket-related-purchase"
                  value={relatedPurchase}
                  onChange={(e) =>
                    setRelatedPurchase(e.target.value as TicketPurchaseType)
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
                >
                  {TICKET_PURCHASE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {relatedPurchase !== 'None' && (
                <div>
                  <label
                    htmlFor="ticket-select-order"
                    className="block text-[13px] font-medium text-zinc-900 dark:text-zinc-200"
                  >
                    Select Order
                  </label>
                  <select
                    id="ticket-select-order"
                    value={orderRef}
                    onChange={(e) => setOrderRef(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
                  >
                    <option value="">Select an order</option>
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="ticket-subject"
                  className="block text-[13px] font-medium text-zinc-900 dark:text-zinc-200"
                >
                  Subject *
                </label>
                <input
                  id="ticket-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Card not working"
                  maxLength={TICKET_SUBJECT_MAX_LENGTH}
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
                />
                <p className="mt-1 text-[11.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {subject.length}/{TICKET_SUBJECT_MAX_LENGTH} characters
                </p>
              </div>

              <div>
                <label
                  htmlFor="ticket-message"
                  className="block text-[13px] font-medium text-zinc-900 dark:text-zinc-200"
                >
                  Message *
                </label>
                <textarea
                  id="ticket-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe the issue you're experiencing in detail..."
                  maxLength={TICKET_MESSAGE_MAX_LENGTH}
                  className="mt-1.5 w-full resize-y rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
                />
              </div>

              <div>
                <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-200">
                  Proof images (optional)
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={attachments.length >= TICKET_MAX_IMAGES}
                    className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 text-[12.5px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-100 dark:hover:bg-[#222228]"
                  >
                    <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Add images ({attachments.length}/{TICKET_MAX_IMAGES})
                    </span>
                  </button>
                  <span className="text-[12px] text-zinc-500 dark:text-zinc-400">
                    JPEG / PNG / WEBP / GIF only · max 3 · ~2.5MB each
                  </span>
                </div>

                {attachments.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {attachments.map((item, idx) => (
                      <div
                        key={`${item.name}-${idx}`}
                        className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-1.5 pr-2 dark:border-zinc-800 dark:bg-[#18181c]"
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.name}
                          className="h-8 w-8 rounded object-cover"
                        />
                        <span className="max-w-[140px] truncate text-[12px] text-zinc-700 dark:text-zinc-300">
                          {item.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(idx)}
                          aria-label={`Remove ${item.name}`}
                          className="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => onSelectSection('my-tickets')}
                  className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-4 text-[13px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-200 dark:hover:bg-[#222228]"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`inline-flex h-9 items-center justify-center rounded-lg px-4 text-[13px] font-semibold transition-colors whitespace-nowrap ${
                    canSubmit
                      ? 'cursor-pointer bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
                      : 'cursor-not-allowed bg-zinc-300 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-400'
                  }`}
                >
                  {submitting ? 'Creating...' : 'Create Ticket'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>

      {/* Compact Dashboard Footer */}
      <footer className="mt-10 border-t border-zinc-200/80 pt-6 pb-4 text-center dark:border-zinc-800/80">
        <div className="flex items-center justify-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
          <button
            type="button"
            onClick={() => onNavigateLegal('/auth/terms')}
            className="cursor-pointer transition-colors hover:text-zinc-950 dark:hover:text-zinc-100"
          >
            Privacy Policy
          </button>
          <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
            •
          </span>
          <button
            type="button"
            onClick={() => onNavigateLegal('/auth/tos')}
            className="cursor-pointer transition-colors hover:text-zinc-950 dark:hover:text-zinc-100"
          >
            Terms of Service
          </button>
        </div>
        <p className="mt-2 text-[11.5px] text-zinc-400 dark:text-zinc-500">
          © {new Date().getFullYear()} rulf.pro. All rights reserved.
        </p>
      </footer>
    </div>
  );
}
