import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bot,
  Calendar,
  Eye,
  Lock,
  MessageSquare,
  Package,
  Plus,
  Send,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import type { DashboardSectionId } from '../../lib/dashboardNav';
import {
  closeSupportTicket,
  loadTicketMessages,
  loadUserTickets,
  sendTicketReply,
} from '../../lib/firebase';
import {
  filterAndSortTickets,
  type SupportTicket,
  type SupportTicketMessage,
  type TicketStatus,
} from '../../lib/tickets';
import type { RoutePath } from '../../lib/validation';

interface TicketsPageProps {
  userId: string;
  initialTicketId?: string | null;
  onClearInitialTicket?: () => void;
  onSelectSection: (section: DashboardSectionId) => void;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

function formatDateTime(iso: string): string {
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

function formatMessageTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatMessageDateGroup(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function shortPurchaseTypeLabel(purchase: SupportTicket['relatedPurchase']): string {
  if (purchase === 'Card Order' || purchase === 'Log Order') return 'Order';
  return purchase;
}

export function TicketsPage({
  userId,
  initialTicketId = null,
  onClearInitialTicket,
  onSelectSection,
  onNavigateLegal,
}: TicketsPageProps) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    initialTicketId
  );

  // Detail view state
  const [messages, setMessages] = useState<SupportTicketMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [closingTicket, setClosingTicket] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTicketId) {
      setSelectedTicketId(initialTicketId);
    }
  }, [initialTicketId]);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await loadUserTickets(userId);
      setTickets(list);
    } catch {
      setError('Unable to load your support tickets right now.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void fetchTickets();
  }, [fetchTickets]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) ?? null,
    [tickets, selectedTicketId]
  );

  useEffect(() => {
    if (!selectedTicket) {
      setMessages([]);
      return;
    }
    let active = true;
    setMessagesLoading(true);
    setDetailError(null);
    loadTicketMessages(selectedTicket.id)
      .then((list) => {
        if (active) setMessages(list);
      })
      .catch(() => {
        if (active) setDetailError('Unable to load conversation messages.');
      })
      .finally(() => {
        if (active) setMessagesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedTicket]);

  const filteredTickets = useMemo(
    () => filterAndSortTickets(tickets, statusFilter),
    [tickets, statusFilter]
  );

  const handleBackToList = () => {
    setSelectedTicketId(null);
    setReplyBody('');
    setDetailError(null);
    onClearInitialTicket?.();
  };

  const handleSendReply = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim() || sendingReply) return;

    setSendingReply(true);
    setDetailError(null);
    try {
      const updated = await sendTicketReply({
        uid: userId,
        ticket: selectedTicket,
        body: replyBody,
      });
      setReplyBody('');
      setTickets((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      const nextMessages = await loadTicketMessages(updated.id);
      setMessages(nextMessages);
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Unable to send reply.'
      );
    } finally {
      setSendingReply(false);
    }
  };

  const handleCloseTicket = async () => {
    if (!selectedTicket || selectedTicket.status === 'closed' || closingTicket) {
      return;
    }
    setClosingTicket(true);
    setDetailError(null);
    try {
      const updated = await closeSupportTicket(userId, selectedTicket.id);
      setTickets((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Unable to close ticket.'
      );
    } finally {
      setClosingTicket(false);
    }
  };

  // Detail View (Screenshot 2)
  if (selectedTicket) {
    let lastDateGroup = '';

    return (
      <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-7">
        <div>
          {/* Top Header */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={handleBackToList}
                aria-label="Back to support tickets"
                className="mt-0.5 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-300 dark:hover:bg-[#1d1d22] dark:hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <div>
                <h1 className="font-display text-[24px] font-bold tracking-tight text-zinc-950 dark:text-white">
                  {selectedTicket.subject}
                </h1>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11.5px] font-medium capitalize ${
                      selectedTicket.status === 'open'
                        ? 'border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300'
                        : 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-400'
                    }`}
                  >
                    {selectedTicket.status}
                  </span>
                  <span className="text-[12.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {selectedTicket.issueType}
                  </span>
                </div>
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

          {/* 2-Column Conversation & Sidebar Info */}
          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
            {/* Conversation Card */}
            <section
              aria-label="Ticket conversation"
              className="flex flex-col rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
            >
              <div>
                <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                  Conversation
                </h2>
                <p className="mt-0.5 text-[12.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {messages.length} {messages.length === 1 ? 'message' : 'messages'}
                </p>
              </div>

              <div className="mt-5 flex-1 space-y-5">
                {messagesLoading ? (
                  <p className="py-8 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
                    Loading conversation...
                  </p>
                ) : messages.length === 0 ? (
                  <p className="py-8 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
                    No messages recorded for this ticket yet.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const dateGroup = formatMessageDateGroup(msg.createdAt);
                    const showDateHeader = dateGroup && dateGroup !== lastDateGroup;
                    if (showDateHeader) {
                      lastDateGroup = dateGroup;
                    }
                    const isUser = msg.senderRole === 'user';
                    const isAdmin = msg.senderRole === 'admin';

                    return (
                      <div key={msg.id} className="space-y-3">
                        {showDateHeader && (
                          <div className="flex justify-center">
                            <span className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-0.5 text-[11.5px] text-zinc-500 dark:border-zinc-800 dark:bg-[#17171b] dark:text-zinc-400">
                              {dateGroup}
                            </span>
                          </div>
                        )}

                        {isUser ? (
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                              <UserIcon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 max-w-[78%]">
                              <div className="flex items-center gap-2 text-[11.5px]">
                                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                  You
                                </span>
                                <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                                  {formatMessageTime(msg.createdAt)}
                                </span>
                              </div>
                              <div className="mt-1 inline-block rounded-xl bg-blue-600 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white">
                                <p className="whitespace-pre-wrap break-words">
                                  {msg.body}
                                </p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-end gap-3">
                            <div className="min-w-0 max-w-[78%] text-right">
                              <div className="flex items-center justify-end gap-2 text-[11.5px]">
                                <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
                                  {formatMessageTime(msg.createdAt)}
                                </span>
                                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                  {isAdmin ? 'Admin' : 'System'}
                                </span>
                              </div>
                              <div className="mt-1 inline-block rounded-xl border border-zinc-200/80 bg-zinc-100 px-3.5 py-2.5 text-left text-[13.5px] leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-[#1a1a1f] dark:text-zinc-200">
                                <p className="whitespace-pre-wrap break-words">
                                  {msg.body}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                isAdmin
                                  ? 'bg-purple-600 text-white'
                                  : 'border border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-[#1f1f24] dark:text-zinc-300'
                              }`}
                            >
                              {isAdmin ? (
                                <Shield className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Bot className="h-4 w-4" aria-hidden="true" />
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {detailError && (
                <p
                  role="alert"
                  className="mt-4 text-[12.5px] font-medium text-red-600 dark:text-red-400"
                >
                  {detailError}
                </p>
              )}

              {selectedTicket.status === 'open' ? (
                <form
                  onSubmit={handleSendReply}
                  className="mt-6 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80"
                >
                  <label htmlFor="ticket-reply-input" className="sr-only">
                    Reply to ticket
                  </label>
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                    <textarea
                      id="ticket-reply-input"
                      rows={2}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write a reply..."
                      maxLength={2000}
                      className="min-h-[44px] flex-1 resize-y rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
                    />
                    <button
                      type="submit"
                      disabled={!replyBody.trim() || sendingReply}
                      className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{sendingReply ? 'Sending...' : 'Send Reply'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-6 flex items-center gap-2 border-t border-zinc-200/80 pt-4 text-[12.5px] text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>This ticket is closed.</span>
                </div>
              )}
            </section>

            {/* Right Sidebar Cards */}
            <div className="space-y-4">
              <section
                aria-label="Order information"
                className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]"
              >
                <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                  Order Information
                </h2>

                <dl className="mt-4 divide-y divide-zinc-200/70 text-[13px] dark:divide-zinc-800/70">
                  <div className="pb-3">
                    <dt className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                      Related Purchase
                    </dt>
                    <dd className="mt-1 flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                      <Package
                        className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400"
                        aria-hidden="true"
                      />
                      <span>{selectedTicket.relatedPurchase}</span>
                    </dd>
                  </div>

                  <div className="py-3">
                    <dt className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                      Order Reference
                    </dt>
                    <dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                      {selectedTicket.orderRef || '—'}
                    </dd>
                  </div>

                  <div className="pt-3">
                    <dt className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                      Proof Attachments
                    </dt>
                    <dd className="mt-1 text-zinc-700 dark:text-zinc-300">
                      {selectedTicket.proofNames.length > 0
                        ? selectedTicket.proofNames.join(', ')
                        : 'None'}
                    </dd>
                  </div>
                </dl>
              </section>

              <section
                aria-label="Ticket details"
                className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]"
              >
                <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                  Ticket Details
                </h2>

                <dl className="mt-4 space-y-3 text-[13px]">
                  <div>
                    <dt className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                      Created
                    </dt>
                    <dd className="mt-1 flex items-center gap-2 tabular-nums text-zinc-800 dark:text-zinc-200">
                      <Calendar
                        className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400"
                        aria-hidden="true"
                      />
                      <span>{formatDateTime(selectedTicket.createdAt)}</span>
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                      Last Updated
                    </dt>
                    <dd className="mt-1 flex items-center gap-2 tabular-nums text-zinc-800 dark:text-zinc-200">
                      <Calendar
                        className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400"
                        aria-hidden="true"
                      />
                      <span>{formatDateTime(selectedTicket.updatedAt)}</span>
                    </dd>
                  </div>

                  {selectedTicket.closedAt && (
                    <div>
                      <dt className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                        Closed
                      </dt>
                      <dd className="mt-1 flex items-center gap-2 tabular-nums text-zinc-800 dark:text-zinc-200">
                        <Calendar
                          className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400"
                          aria-hidden="true"
                        />
                        <span>{formatDateTime(selectedTicket.closedAt)}</span>
                      </dd>
                    </div>
                  )}
                </dl>

                {selectedTicket.status === 'open' && (
                  <div className="mt-5 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
                    <button
                      type="button"
                      onClick={() => void handleCloseTicket()}
                      disabled={closingTicket}
                      className="inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-200 dark:hover:bg-[#222228]"
                    >
                      {closingTicket ? 'Closing...' : 'Close Ticket'}
                    </button>
                  </div>
                )}
              </section>
            </div>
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

  // List View (Screenshot 1: My Support Tickets)
  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-7">
      <div>
        {/* Page Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
              My Support Tickets
            </h1>
            <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
              View and track all your support tickets
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectSection('community')}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-[13px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 whitespace-nowrap shrink-0 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:bg-[#1d1d22]"
            >
              <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Join Telegram</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('create-ticket')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Create Ticket</span>
            </button>
          </div>
        </div>

        {/* Tickets Table Card */}
        <section
          aria-label="Support tickets"
          className="mt-6 rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                Tickets
              </h2>
              <p className="mt-0.5 text-[12.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
                {filteredTickets.length}{' '}
                {filteredTickets.length === 1 ? 'ticket' : 'tickets'} total
              </p>
            </div>

            <div>
              <label htmlFor="ticket-status-filter" className="sr-only">
                Filter tickets by status
              </label>
              <select
                id="ticket-status-filter"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | TicketStatus)
                }
                className="h-9 cursor-pointer rounded-lg border border-zinc-200 bg-zinc-50 px-3 pr-8 text-[13px] font-medium text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
              >
                <option value="all">All Status</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-200/80 text-[12.5px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                  <th scope="col" className="py-3 pr-4 font-medium">
                    Subject
                  </th>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    Type
                  </th>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    Purchase
                  </th>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    Status
                  </th>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    Messages
                  </th>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    Created
                  </th>
                  <th scope="col" className="py-3 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-[13px] text-zinc-500 dark:text-zinc-400"
                    >
                      Loading tickets...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-[13px] font-medium text-red-600 dark:text-red-400"
                    >
                      {error}
                    </td>
                  </tr>
                ) : filteredTickets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center">
                      <p className="text-[13.5px] font-medium text-zinc-700 dark:text-zinc-300">
                        No support tickets yet
                      </p>
                      <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                        Need help with your account or an order? Create a ticket to reach support.
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectSection('create-ticket')}
                        className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Create Ticket</span>
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredTickets.map((ticket) => (
                    <tr
                      key={ticket.id}
                      className="border-b border-zinc-200/60 text-[13.5px] transition-colors last:border-b-0 hover:bg-zinc-50/90 dark:border-zinc-800/60 dark:hover:bg-[#16161b]"
                    >
                      <td className="max-w-[200px] truncate py-3.5 pr-4 font-medium text-zinc-950 dark:text-white">
                        {ticket.subject}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11.5px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-300">
                          {shortPurchaseTypeLabel(ticket.relatedPurchase)}
                        </span>
                      </td>
                      <td className="max-w-[180px] truncate py-3.5 pr-4 text-zinc-700 dark:text-zinc-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Package
                            className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {ticket.orderRef || ticket.relatedPurchase}
                          </span>
                        </span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11.5px] font-medium capitalize ${
                            ticket.status === 'open'
                              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-400'
                          }`}
                        >
                          {ticket.status}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 tabular-nums text-zinc-700 dark:text-zinc-300">
                        <span className="inline-flex items-center gap-1.5">
                          <MessageSquare
                            className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400"
                            aria-hidden="true"
                          />
                          <span>{ticket.messageCount}</span>
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 tabular-nums text-zinc-700 dark:text-zinc-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar
                            className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400"
                            aria-hidden="true"
                          />
                          <span>{formatDateTime(ticket.createdAt)}</span>
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedTicketId(ticket.id)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-200 dark:hover:bg-[#1f1f24] dark:hover:text-white"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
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
