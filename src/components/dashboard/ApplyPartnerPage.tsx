import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  KeyRound,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  Store,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  loadPartnerApplicationMessages,
  loadUserPartnerApplications,
  sendPartnerApplicationMessage,
  submitPartnerApplication,
} from '../../lib/firebase';
import {
  PARTNER_APPLICATION_MESSAGE_MAX_LENGTH,
  PARTNER_CHAT_MAX_IMAGES,
  PARTNER_CHAT_MESSAGE_MAX_LENGTH,
  getRoleEligibility,
  validateApplicationMessage,
  validatePartnerImageFile,
  type PartnerApplication,
  type PartnerApplicationMessage,
  type PartnerRole,
} from '../../lib/partnerApplications';
import type { RoutePath } from '../../lib/validation';

interface ApplyPartnerPageProps {
  userId: string;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

interface DraftChatImage {
  name: string;
  previewUrl: string;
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
  });
}

function statusBadgeClasses(status: PartnerApplication['status']): string {
  if (status === 'approved') {
    return 'border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300';
  }
  if (status === 'rejected') {
    return 'border-red-500/40 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300';
  }
  return 'border-amber-500/40 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300';
}

export function ApplyPartnerPage({
  userId,
  onNavigateLegal,
}: ApplyPartnerPageProps) {
  const [applications, setApplications] = useState<PartnerApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Separate role forms
  const [sellerMessage, setSellerMessage] = useState('');
  const [resellerMessage, setResellerMessage] = useState('');
  const [submittingRole, setSubmittingRole] = useState<PartnerRole | null>(null);
  const [sellerError, setSellerError] = useState<string | null>(null);
  const [sellerSuccess, setSellerSuccess] = useState<string | null>(null);
  const [resellerError, setResellerError] = useState<string | null>(null);
  const [resellerSuccess, setResellerSuccess] = useState<string | null>(null);

  // Pending chat drawer state
  const [activeChatAppId, setActiveChatAppId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<PartnerApplicationMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatBody, setChatBody] = useState('');
  const [chatImages, setChatImages] = useState<DraftChatImage[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [sendingChat, setSendingChat] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      imageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const fetchApplications = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);
      try {
        const list = await loadUserPartnerApplications(userId);
        setApplications(list);
      } catch {
        setLoadError('Unable to load your applications right now.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    void fetchApplications(false);
  }, [fetchApplications]);

  const sellerEligibility = useMemo(
    () => getRoleEligibility(applications, 'seller'),
    [applications]
  );
  const resellerEligibility = useMemo(
    () => getRoleEligibility(applications, 'reseller'),
    [applications]
  );

  const activeChatApplication = useMemo(
    () => applications.find((app) => app.id === activeChatAppId) ?? null,
    [applications, activeChatAppId]
  );

  useEffect(() => {
    if (!activeChatApplication) {
      setChatMessages([]);
      return;
    }
    let active = true;
    setChatLoading(true);
    setChatError(null);
    loadPartnerApplicationMessages(activeChatApplication.id)
      .then((list) => {
        if (active) setChatMessages(list);
      })
      .catch(() => {
        if (active) setChatError('Unable to load application chat.');
      })
      .finally(() => {
        if (active) setChatLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeChatApplication]);

  const handleApply = async (
    e: FormEvent<HTMLFormElement>,
    role: PartnerRole
  ) => {
    e.preventDefault();
    const rawMessage = role === 'seller' ? sellerMessage : resellerMessage;
    const setError = role === 'seller' ? setSellerError : setResellerError;
    const setSuccess = role === 'seller' ? setSellerSuccess : setResellerSuccess;
    const eligibility =
      role === 'seller' ? sellerEligibility : resellerEligibility;

    setError(null);
    setSuccess(null);

    if (!eligibility.allowed) {
      setError(
        eligibility.blockedReason ??
          `You cannot submit another ${role} application right now.`
      );
      return;
    }

    const msgCheck = validateApplicationMessage(rawMessage);
    if (!msgCheck.valid) {
      setError(msgCheck.message);
      return;
    }

    setSubmittingRole(role);
    try {
      const created = await submitPartnerApplication({
        uid: userId,
        role,
        message: msgCheck.normalized,
      });
      setApplications((prev) => [created, ...prev]);
      if (role === 'seller') {
        setSellerMessage('');
      } else {
        setResellerMessage('');
      }
      setSuccess(
        `${role === 'seller' ? 'Seller' : 'Reseller'} application submitted and is now pending review.`
      );
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to submit application right now.'
      );
    } finally {
      setSubmittingRole(null);
    }
  };

  const handleToggleChat = (appId: string) => {
    setChatError(null);
    setChatBody('');
    setChatImages((prev) => {
      prev.forEach((img) => URL.revokeObjectURL(img.previewUrl));
      imageUrlsRef.current = [];
      return [];
    });
    setActiveChatAppId((prev) => (prev === appId ? null : appId));
  };

  const handlePickChatImages = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setChatError(null);
    const availableSlots = PARTNER_CHAT_MAX_IMAGES - chatImages.length;
    if (availableSlots <= 0) {
      setChatError(
        `You can attach up to ${PARTNER_CHAT_MAX_IMAGES} images per message.`
      );
      return;
    }

    const next: DraftChatImage[] = [];
    for (const file of files.slice(0, availableSlots)) {
      const check = validatePartnerImageFile(file);
      if (!check.valid) {
        setChatError(check.message);
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      imageUrlsRef.current.push(previewUrl);
      next.push({ name: file.name, previewUrl });
    }

    if (next.length > 0) {
      setChatImages((prev) => [...prev, ...next]);
    }
  };

  const handleRemoveChatImage = (index: number) => {
    setChatImages((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        imageUrlsRef.current = imageUrlsRef.current.filter(
          (url) => url !== target.previewUrl
        );
      }
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleSendChat = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeChatApplication || sendingChat) return;

    const attachmentNames = chatImages.map((img) => img.name);
    if (!chatBody.trim() && attachmentNames.length === 0) {
      setChatError('Enter a message or attach an image before sending.');
      return;
    }

    setSendingChat(true);
    setChatError(null);
    try {
      const updated = await sendPartnerApplicationMessage({
        uid: userId,
        application: activeChatApplication,
        body: chatBody,
        attachmentNames,
      });
      setChatBody('');
      setChatImages((prev) => {
        prev.forEach((img) => URL.revokeObjectURL(img.previewUrl));
        imageUrlsRef.current = [];
        return [];
      });
      setApplications((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      const nextMsgs = await loadPartnerApplicationMessages(updated.id);
      setChatMessages(nextMsgs);
    } catch (err) {
      setChatError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to send message right now.'
      );
    } finally {
      setSendingChat(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-7">
      <div className="mx-auto w-full max-w-[820px]">
        {/* Header */}
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
            Seller &amp; Reseller
          </h1>
          <p className="mt-1 text-[13.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            Apply below. An admin must approve before you can stock cards or use the reseller API. You can apply for both roles separately.
          </p>
        </div>

        {/* Role Application Cards */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Seller Card */}
          <section
            aria-label="Apply as Seller"
            className="flex flex-col rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
          >
            <div className="flex items-center gap-2">
              <Store
                className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300"
                aria-hidden="true"
              />
              <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                Seller
              </h2>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              Stock card bases, earn from sales, withdraw seller balance. Uses the Seller Panel after approval.
            </p>

            <p className="mt-4 text-[12.5px] text-zinc-500 dark:text-zinc-400">
              Status:{' '}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {sellerEligibility.statusLabel}
              </span>
            </p>

            <form
              onSubmit={(e) => void handleApply(e, 'seller')}
              className="mt-4 flex flex-1 flex-col"
              noValidate
            >
              <label
                htmlFor="seller-application-message"
                className="block text-[12.5px] font-medium text-zinc-900 dark:text-zinc-200"
              >
                Message (optional)
              </label>
              <textarea
                id="seller-application-message"
                rows={3}
                value={sellerMessage}
                onChange={(e) => {
                  setSellerMessage(e.target.value);
                  if (sellerError) setSellerError(null);
                  if (sellerSuccess) setSellerSuccess(null);
                }}
                disabled={!sellerEligibility.allowed || submittingRole === 'seller'}
                maxLength={PARTNER_APPLICATION_MESSAGE_MAX_LENGTH}
                placeholder="e.g. I want to stock US bases"
                className="mt-1.5 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
              />

              {sellerError && (
                <p
                  role="alert"
                  className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-medium text-red-600 dark:text-red-400"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{sellerError}</span>
                </p>
              )}

              {sellerSuccess && (
                <p
                  role="status"
                  className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-600 dark:text-emerald-400"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{sellerSuccess}</span>
                </p>
              )}

              <div className="mt-4">
                <button
                  type="submit"
                  disabled={!sellerEligibility.allowed || submittingRole === 'seller'}
                  className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                >
                  {submittingRole === 'seller'
                    ? 'Submitting...'
                    : 'Apply as Seller'}
                </button>
              </div>
            </form>
          </section>

          {/* Reseller Card */}
          <section
            aria-label="Apply as Reseller"
            className="flex flex-col rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
          >
            <div className="flex items-center gap-2">
              <KeyRound
                className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300"
                aria-hidden="true"
              />
              <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                Reseller
              </h2>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              Upload cards directly from rulf.pro onto your own platform.
            </p>

            <p className="mt-4 text-[12.5px] text-zinc-500 dark:text-zinc-400">
              Status:{' '}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {resellerEligibility.statusLabel}
              </span>
            </p>

            <form
              onSubmit={(e) => void handleApply(e, 'reseller')}
              className="mt-4 flex flex-1 flex-col"
              noValidate
            >
              <label
                htmlFor="reseller-application-message"
                className="block text-[12.5px] font-medium text-zinc-900 dark:text-zinc-200"
              >
                Message (optional)
              </label>
              <textarea
                id="reseller-application-message"
                rows={3}
                value={resellerMessage}
                onChange={(e) => {
                  setResellerMessage(e.target.value);
                  if (resellerError) setResellerError(null);
                  if (resellerSuccess) setResellerSuccess(null);
                }}
                disabled={
                  !resellerEligibility.allowed || submittingRole === 'reseller'
                }
                maxLength={PARTNER_APPLICATION_MESSAGE_MAX_LENGTH}
                placeholder="e.g. Building an integration for my shop"
                className="mt-1.5 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
              />

              {resellerError && (
                <p
                  role="alert"
                  className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-medium text-red-600 dark:text-red-400"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{resellerError}</span>
                </p>
              )}

              {resellerSuccess && (
                <p
                  role="status"
                  className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-600 dark:text-emerald-400"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{resellerSuccess}</span>
                </p>
              )}

              <div className="mt-4">
                <button
                  type="submit"
                  disabled={
                    !resellerEligibility.allowed || submittingRole === 'reseller'
                  }
                  className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                >
                  {submittingRole === 'reseller'
                    ? 'Submitting...'
                    : 'Apply as Reseller'}
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* How it works Card */}
        <section
          aria-label="How it works"
          className="mt-4 rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
            How it works
          </h2>
          <ol className="mt-3.5 space-y-2.5 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400">
            <li>
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                1. Apply
              </strong>{' '}
              - submit seller and/or reseller. A pending application blocks a second apply of the same type.
            </li>
            <li>
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                2. Chat while pending
              </strong>{' '}
              - open Chat on your application to talk with admin (text + images). Chat closes after approve/reject.
            </li>
            <li>
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                3. Wait for admin
              </strong>{' '}
              - they approve or reject. After reject you can apply again.
            </li>
            <li>
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                4. Seller approved
              </strong>{' '}
              - Seller Panel unlocks (create bases, stock cards, withdraw).
            </li>
            <li>
              <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                5. Reseller approved
              </strong>{' '}
              - you get an API key (shown once on approve / rotate). Use{' '}
              <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-zinc-900 dark:bg-[#1c1c21] dark:text-zinc-100">
                X-API-Key
              </code>{' '}
              against{' '}
              <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-zinc-900 dark:bg-[#1c1c21] dark:text-zinc-100">
                /api/public/reseller/v1
              </code>
              . Balance is the same wallet as the site.
            </li>
          </ol>
        </section>

        {/* Your applications Card */}
        <section
          aria-label="Your applications"
          className="mt-4 rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          <div>
            <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
              Your applications
            </h2>
            <p className="mt-0.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
              Newest first
            </p>
          </div>

          <div className="mt-4">
            {loading ? (
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                Loading applications...
              </p>
            ) : loadError ? (
              <p
                role="alert"
                className="text-[13px] font-medium text-red-600 dark:text-red-400"
              >
                {loadError}
              </p>
            ) : applications.length === 0 ? (
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                No applications yet.
              </p>
            ) : (
              <div className="space-y-3">
                {applications.map((app) => {
                  const isChatOpen = activeChatAppId === app.id;
                  const canChat = app.status === 'pending';

                  return (
                    <div
                      key={app.id}
                      className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800/80 dark:bg-[#141418]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-display text-[13.5px] font-semibold capitalize text-zinc-950 dark:text-white">
                            {app.role}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11.5px] font-medium capitalize ${statusBadgeClasses(app.status)}`}
                          >
                            {app.status}
                          </span>
                          <span className="text-[12px] tabular-nums text-zinc-500 dark:text-zinc-400">
                            {formatDateTime(app.createdAt)}
                          </span>
                        </div>

                        {canChat ? (
                          <button
                            type="button"
                            onClick={() => handleToggleChat(app.id)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-[12.5px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:bg-[#1c1c21] dark:text-zinc-100 dark:hover:bg-[#26262c]"
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {isChatOpen
                                ? 'Close Chat'
                                : app.messageCount > 0
                                  ? `Chat (${app.messageCount})`
                                  : 'Chat'}
                            </span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Chat closed</span>
                          </span>
                        )}
                      </div>

                      {app.message && (
                        <p className="mt-2 whitespace-pre-wrap break-words text-[12.5px] text-zinc-600 dark:text-zinc-300">
                          {app.message}
                        </p>
                      )}

                      {isChatOpen && canChat && (
                        <div className="mt-3.5 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800/80">
                          <div className="space-y-3">
                            {chatLoading ? (
                              <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                                Loading chat...
                              </p>
                            ) : chatMessages.length === 0 ? (
                              <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
                                No messages yet. Send a note or verification screenshots for admin review.
                              </p>
                            ) : (
                              chatMessages.map((msg) => {
                                const isUser = msg.senderRole === 'user';
                                return (
                                  <div
                                    key={msg.id}
                                    className={`flex items-start gap-2.5 ${
                                      isUser ? '' : 'justify-end'
                                    }`}
                                  >
                                    {isUser && (
                                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                                        <UserIcon
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      </span>
                                    )}
                                    <div
                                      className={`max-w-[82%] ${
                                        isUser ? '' : 'text-right'
                                      }`}
                                    >
                                      <div
                                        className={`flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 ${
                                          isUser ? '' : 'justify-end'
                                        }`}
                                      >
                                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                                          {isUser ? 'You' : 'Admin'}
                                        </span>
                                        <span className="tabular-nums">
                                          {formatDateTime(msg.createdAt)}
                                        </span>
                                      </div>
                                      <div
                                        className={`mt-1 inline-block rounded-lg px-3 py-2 text-left text-[12.5px] ${
                                          isUser
                                            ? 'bg-blue-600 text-white'
                                            : 'border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-700 dark:bg-[#1c1c21] dark:text-zinc-200'
                                        }`}
                                      >
                                        {msg.body && (
                                          <p className="whitespace-pre-wrap break-words">
                                            {msg.body}
                                          </p>
                                        )}
                                        {msg.attachmentNames.length > 0 && (
                                          <p
                                            className={`text-[11.5px] ${
                                              msg.body ? 'mt-1.5 opacity-90' : ''
                                            }`}
                                          >
                                            Images: {msg.attachmentNames.join(', ')}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    {!isUser && (
                                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-purple-600 text-white">
                                        <Shield
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      </span>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>

                          {chatError && (
                            <p
                              role="alert"
                              className="mt-3 text-[12px] font-medium text-red-600 dark:text-red-400"
                            >
                              {chatError}
                            </p>
                          )}

                          <form
                            onSubmit={(e) => void handleSendChat(e)}
                            className="mt-3.5 space-y-2.5"
                          >
                            {chatImages.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {chatImages.map((img, idx) => (
                                  <div
                                    key={`${img.name}-${idx}`}
                                    className="relative flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white py-1 pr-1.5 pl-1.5 text-[11.5px] text-zinc-700 dark:border-zinc-700 dark:bg-[#1c1c21] dark:text-zinc-300"
                                  >
                                    <img
                                      src={img.previewUrl}
                                      alt={img.name}
                                      className="h-6 w-6 rounded object-cover"
                                    />
                                    <span className="max-w-[120px] truncate">
                                      {img.name}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveChatImage(idx)}
                                      aria-label={`Remove ${img.name}`}
                                      className="cursor-pointer rounded p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                    >
                                      <X className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="flex flex-wrap items-end gap-2">
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                multiple
                                onChange={handlePickChatImages}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={
                                  chatImages.length >= PARTNER_CHAT_MAX_IMAGES ||
                                  sendingChat
                                }
                                title="Attach images"
                                aria-label="Attach images"
                                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-[#1c1c21] dark:text-zinc-300 dark:hover:bg-[#26262c]"
                              >
                                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <input
                                type="text"
                                value={chatBody}
                                onChange={(e) => setChatBody(e.target.value)}
                                maxLength={PARTNER_CHAT_MESSAGE_MAX_LENGTH}
                                placeholder="Write a message to admin..."
                                className="h-9 min-w-[180px] flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-[#111114] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-500"
                              />
                              <button
                                type="submit"
                                disabled={
                                  sendingChat ||
                                  (!chatBody.trim() && chatImages.length === 0)
                                }
                                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                              >
                                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{sendingChat ? 'Sending...' : 'Send'}</span>
                              </button>
                            </div>
                          </form>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
            <button
              type="button"
              onClick={() => void fetchApplications(true)}
              disabled={loading || refreshing}
              className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[12.5px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-100 dark:hover:bg-[#222228]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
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
