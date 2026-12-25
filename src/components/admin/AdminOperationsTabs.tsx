import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Send, X } from 'lucide-react';
import {
  formatAdminDate,
  type AdminDeletionRequestRecord,
} from '../../lib/admin';
import {
  adminSendPartnerChatReply,
  adminSendTicketReply,
  adminUpdateDeletionRequestStatus,
  adminUpdatePartnerApplicationStatus,
  adminUpdateTicketStatus,
  loadPartnerApplicationMessages,
  loadTicketMessages,
} from '../../lib/firebase';
import type {
  PartnerApplication,
  PartnerApplicationMessage,
} from '../../lib/partnerApplications';
import type { SupportTicket, SupportTicketMessage } from '../../lib/tickets';

interface PartnerAppsAdminTabProps {
  applications: PartnerApplication[];
  onChange: (next: PartnerApplication[]) => void;
}

export function PartnerAppsAdminTab({
  applications,
  onChange,
}: PartnerAppsAdminTabProps) {
  const [filter, setFilter] = useState<
    'pending' | 'all' | 'approved' | 'rejected'
  >('pending');
  const [selectedApp, setSelectedApp] = useState<PartnerApplication | null>(null);
  const [messages, setMessages] = useState<PartnerApplicationMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [rejectionNote, setRejectionNote] = useState('');
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedApp) return;
    let active = true;
    setLoadingChat(true);
    setError(null);
    loadPartnerApplicationMessages(selectedApp.id)
      .then((list) => {
        if (active) setMessages(list);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load chat messages.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingChat(false);
      });
    return () => {
      active = false;
    };
  }, [selectedApp]);

  const pendingCount = applications.filter((a) => a.status === 'pending').length;
  const filtered =
    filter === 'all'
      ? applications
      : applications.filter((app) => app.status === filter);

  const handleDecision = async (
    app: PartnerApplication,
    status: 'approved' | 'rejected'
  ) => {
    setError(null);
    setBusyId(app.id);
    try {
      let currentApp = app;
      if (status === 'rejected' && rejectionNote.trim() && app.status === 'pending') {
        currentApp = await adminSendPartnerChatReply({
          application: app,
          body: rejectionNote.trim(),
        });
      }
      const updated = await adminUpdatePartnerApplicationStatus(
        currentApp.id,
        status
      );
      onChange(
        applications.map((item) => (item.id === app.id ? updated : item))
      );
      setSelectedApp(null);
      setRejectionNote('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update application.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setError(null);
    setSending(true);
    try {
      const updated = await adminSendPartnerChatReply({
        application: selectedApp,
        body: replyText,
      });
      onChange(
        applications.map((item) => (item.id === updated.id ? updated : item))
      );
      setSelectedApp(updated);
      setReplyText('');
      const refreshed = await loadPartnerApplicationMessages(updated.id);
      setMessages(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSending(false);
    }
  };

  const statusTone = (status: PartnerApplication['status']) => {
    if (status === 'approved') return 'text-emerald-600 dark:text-emerald-400';
    if (status === 'rejected') return 'text-rose-600 dark:text-rose-400';
    return 'text-amber-600 dark:text-amber-400';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
            Manage seller and reseller applications
          </p>
        </div>
        {pendingCount > 0 && (
          <span className="text-[12.5px] font-semibold text-amber-600 tabular-nums dark:text-amber-400">
            {pendingCount} pending
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['pending', 'all', 'approved', 'rejected'] as const).map((key) => {
          const active = filter === key;
          const label =
            key === 'pending' ? `pending (${pendingCount})` : key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-8 cursor-pointer rounded-md px-3 text-[12.5px] font-medium capitalize transition-colors whitespace-nowrap ${
                active
                  ? 'bg-rose-700 text-white dark:bg-rose-600'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-400 dark:hover:bg-[#18181d] dark:hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-[13.5px] text-zinc-500 dark:text-zinc-400">
            No {filter === 'all' ? '' : filter} applications found.
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {filtered.map((app) => (
              <li key={app.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedApp(app);
                    setRejectionNote('');
                    setError(null);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-[#16161b]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-[13.5px] font-semibold capitalize text-zinc-950 dark:text-white">
                      {app.role} Application{' '}
                      <span className="font-mono text-[12px] font-normal text-zinc-500 dark:text-zinc-400">
                        {app.ownerId.slice(0, 12)}
                      </span>
                    </p>
                    <p className="truncate text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      {app.message ? `${app.message.slice(0, 72)} · ` : ''}
                      {app.messageCount} msgs · {formatAdminDate(app.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[12.5px] font-semibold capitalize ${statusTone(
                      app.status
                    )}`}
                  >
                    {app.status}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Application Detail Modal */}
      {selectedApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Seller application details"
        >
          <div className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200/80 px-6 py-4 dark:border-zinc-800/80">
              <div>
                <h3 className="font-display text-[17px] font-bold capitalize text-zinc-950 dark:text-white">
                  {selectedApp.role} Application
                </h3>
                <p className="mt-0.5 text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                  UID: {selectedApp.ownerId} ·{' '}
                  <span className={`font-semibold capitalize ${statusTone(selectedApp.status)}`}>
                    {selectedApp.status}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                aria-label="Close application modal"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {selectedApp.message && (
                <div className="border-b border-zinc-200/70 pb-3 dark:border-zinc-800/70">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                    Application Note
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-[13px] text-zinc-800 dark:text-zinc-200">
                    {selectedApp.message}
                  </p>
                </div>
              )}

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                  Messages ({messages.length})
                </p>
                <div className="max-h-[220px] space-y-2 overflow-y-auto pr-1">
                  {loadingChat ? (
                    <div className="flex items-center justify-center py-6 text-zinc-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                  ) : messages.length === 0 ? (
                    <p className="py-4 text-center text-[12.5px] text-zinc-500 dark:text-zinc-400">
                      No chat messages yet.
                    </p>
                  ) : (
                    messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-lg px-3 py-2 text-[12.5px] ${
                          msg.senderRole === 'admin'
                            ? 'ml-6 bg-zinc-900 text-white dark:bg-zinc-200 dark:text-zinc-950'
                            : 'mr-6 border border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-800 dark:bg-[#18181d] dark:text-zinc-200'
                        }`}
                      >
                        <div className="mb-0.5 flex items-center justify-between text-[10.5px] opacity-70">
                          <span className="font-semibold uppercase">
                            {msg.senderRole === 'admin' ? 'Admin' : 'Applicant'}
                          </span>
                          <span>{formatAdminDate(msg.createdAt)}</span>
                        </div>
                        <p className="whitespace-pre-wrap">{msg.body}</p>
                      </div>
                    ))
                  )}
                </div>

                {selectedApp.status === 'pending' && (
                  <form onSubmit={handleReply} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Reply to applicant..."
                      className="h-9 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#18181c] dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-950 px-3 text-[12.5px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Send</span>
                    </button>
                  </form>
                )}
              </div>

              {selectedApp.status === 'pending' && (
                <div className="space-y-3 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
                  <div>
                    <label
                      htmlFor="admin-partner-reject-note"
                      className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Rejection reason (optional — sent to applicant chat)
                    </label>
                    <input
                      id="admin-partner-reject-note"
                      type="text"
                      value={rejectionNote}
                      onChange={(e) => setRejectionNote(e.target.value)}
                      placeholder="Add optional feedback before rejecting..."
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#18181c] dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={busyId === selectedApp.id}
                      onClick={() => void handleDecision(selectedApp, 'rejected')}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-4 text-[13px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === selectedApp.id}
                      onClick={() => void handleDecision(selectedApp, 'approved')}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-[13px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface TicketsAdminTabProps {
  tickets: SupportTicket[];
  onChange: (next: SupportTicket[]) => void;
}

export function TicketsAdminTab({ tickets, onChange }: TicketsAdminTabProps) {
  const [filter, setFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(
    null
  );
  const [messages, setMessages] = useState<SupportTicketMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedTicket) return;
    let active = true;
    setLoadingThread(true);
    setError(null);
    loadTicketMessages(selectedTicket.id)
      .then((list) => {
        if (active) setMessages(list);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load ticket thread.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingThread(false);
      });
    return () => {
      active = false;
    };
  }, [selectedTicket]);

  const openCount = tickets.filter((t) => t.status === 'open').length;
  const closedCount = tickets.filter((t) => t.status === 'closed').length;
  const filtered =
    filter === 'all'
      ? tickets
      : tickets.filter((ticket) => ticket.status === filter);

  const handleToggleStatus = async (ticket: SupportTicket) => {
    setError(null);
    setTogglingStatus(true);
    const nextStatus = ticket.status === 'open' ? 'closed' : 'open';
    try {
      const updated = await adminUpdateTicketStatus(ticket.id, nextStatus);
      onChange(
        tickets.map((item) => (item.id === updated.id ? updated : item))
      );
      if (selectedTicket?.id === updated.id) {
        setSelectedTicket(updated);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update ticket status.'
      );
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setError(null);
    setSending(true);
    try {
      const updated = await adminSendTicketReply({
        ticket: selectedTicket,
        body: replyText,
      });
      onChange(
        tickets.map((item) => (item.id === updated.id ? updated : item))
      );
      setSelectedTicket(updated);
      setReplyText('');
      const refreshed = await loadTicketMessages(updated.id);
      setMessages(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {(['all', 'open', 'closed'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-8 cursor-pointer rounded-md px-3 text-[12.5px] font-medium capitalize transition-colors whitespace-nowrap ${
                filter === key
                  ? 'bg-rose-700 text-white dark:bg-rose-600'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-400 dark:hover:bg-[#18181d] dark:hover:text-zinc-200'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
        <p className="text-[12.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
          {openCount} open · {closedCount} closed
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
            <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
              Tickets ({filtered.length})
            </h3>
          </div>
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-[13.5px] text-zinc-500 dark:text-zinc-400">
              No support tickets found.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {filtered.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => setSelectedTicket(ticket)}
                  className={`block w-full cursor-pointer p-4 text-left transition-colors ${
                    selectedTicket?.id === ticket.id
                      ? 'bg-rose-50/60 dark:bg-rose-500/10'
                      : 'hover:bg-zinc-50 dark:hover:bg-[#16161b]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-display text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                      {ticket.subject}
                    </p>
                    <span
                      className={`shrink-0 text-[11.5px] font-semibold capitalize ${
                        ticket.status === 'open'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {ticket.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-zinc-500 dark:text-zinc-400">
                    {ticket.issueType} · {ticket.relatedPurchase} ·{' '}
                    {ticket.messageCount} msgs
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums dark:text-zinc-500">
                    {ticket.ownerId.slice(0, 14)} · {formatAdminDate(ticket.updatedAt)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
            <h3 className="truncate font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
              {selectedTicket ? selectedTicket.subject : 'Ticket Thread'}
            </h3>
            {selectedTicket && (
              <button
                type="button"
                disabled={togglingStatus}
                onClick={() => void handleToggleStatus(selectedTicket)}
                className="h-7 shrink-0 cursor-pointer rounded-md border border-zinc-200 px-2.5 text-[12px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-[#1f1f25]"
              >
                {selectedTicket.status === 'open' ? 'Close' : 'Reopen'}
              </button>
            )}
          </div>

          {!selectedTicket ? (
            <div className="flex flex-1 items-center justify-center px-6 py-12 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
              Select a ticket to inspect the thread or send an admin reply.
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between p-4">
              <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
                {loadingThread ? (
                  <div className="flex items-center justify-center py-8 text-zinc-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg px-3 py-2 text-[13px] ${
                        msg.senderRole === 'admin'
                          ? 'ml-6 bg-zinc-900 text-white dark:bg-zinc-200 dark:text-zinc-950'
                          : msg.senderRole === 'system'
                            ? 'border border-dashed border-zinc-200 bg-zinc-50/70 text-zinc-500 dark:border-zinc-800 dark:bg-[#141418] dark:text-zinc-400'
                            : 'mr-6 border border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-800 dark:bg-[#18181d] dark:text-zinc-200'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between text-[11px] opacity-70">
                        <span className="font-semibold uppercase">
                          {msg.senderRole}
                        </span>
                        <span>{formatAdminDate(msg.createdAt)}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{msg.body}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendReply} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write an official reply..."
                  className="h-9 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#18181c] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 text-[12.5px] font-semibold text-white hover:bg-rose-600 disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reply</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface DeletionRequestsAdminTabProps {
  requests: AdminDeletionRequestRecord[];
  onChange: (next: AdminDeletionRequestRecord[]) => void;
}

export function DeletionRequestsAdminTab({
  requests,
  onChange,
}: DeletionRequestsAdminTabProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDecision = async (
    userId: string,
    status: 'approved' | 'rejected'
  ) => {
    setError(null);
    setBusyId(userId);
    try {
      await adminUpdateDeletionRequestStatus(userId, status);
      onChange(
        requests.map((item) =>
          item.userId === userId
            ? { ...item, status, updatedAt: new Date().toISOString() }
            : item
        )
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update deletion request.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
        <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
          <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
            Account Deletion Requests ({requests.length})
          </h3>
        </div>
        {requests.length === 0 ? (
          <div className="px-6 py-12 text-center text-[13.5px] text-zinc-500 dark:text-zinc-400">
            No account deletion requests queued.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11.5px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">User UID</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Requested</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {requests.map((row) => (
                  <tr
                    key={row.userId}
                    className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-[#16161b]"
                  >
                    <td className="px-4 py-3 font-medium text-zinc-950 dark:text-white">
                      {row.username}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-zinc-500 dark:text-zinc-400">
                      {row.userId}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-[12px] font-semibold capitalize ${
                          row.status === 'approved'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : row.status === 'rejected'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[12px] text-zinc-500 dark:text-zinc-400">
                      {formatAdminDate(row.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === row.userId || row.status === 'approved'}
                          onClick={() => void handleDecision(row.userId, 'approved')}
                          className="h-8 cursor-pointer rounded-md bg-emerald-600 px-2.5 text-[12px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 whitespace-nowrap"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === row.userId || row.status === 'rejected'}
                          onClick={() => void handleDecision(row.userId, 'rejected')}
                          className="h-8 cursor-pointer rounded-md border border-zinc-200 px-2.5 text-[12px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 whitespace-nowrap dark:border-zinc-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
