import { useState, type FormEvent } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { formatAdminDate, type AdminAnnouncementRecord } from '../../lib/admin';
import {
  adminCreateAnnouncement,
  adminDeleteAnnouncement,
  adminToggleAnnouncement,
} from '../../lib/adminFirebase';

interface AdminAnnouncementsTabProps {
  announcements: AdminAnnouncementRecord[];
  onChange: (next: AdminAnnouncementRecord[]) => void;
}

export function AdminAnnouncementsTab({
  announcements,
  onChange,
}: AdminAnnouncementsTabProps) {
  const [message, setMessage] = useState('');
  const [link, setLink] = useState('');
  const [bannerColor, setBannerColor] = useState('#be123c');
  const [showImmediately, setShowImmediately] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const created = await adminCreateAnnouncement({
        message,
        link,
        bannerColor,
        active: showImmediately,
      });
      onChange([created, ...announcements]);
      setMessage('');
      setLink('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save announcement.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: AdminAnnouncementRecord) => {
    setError(null);
    setBusyId(item.id);
    try {
      await adminToggleAnnouncement(item.id, !item.active);
      onChange(
        announcements.map((a) =>
          a.id === item.id
            ? { ...a, active: !item.active, updatedAt: new Date().toISOString() }
            : a
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update announcement.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setBusyId(id);
    try {
      await adminDeleteAnnouncement(id);
      onChange(announcements.filter((a) => a.id !== id));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete announcement.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const validHex = /^#[0-9a-fA-F]{6}$/.test(bannerColor)
    ? bannerColor
    : '#be123c';

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
          Add announcement
        </h2>
        <p className="mt-0.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
          Publishes live to the top dashboard banner and the Home Announcements card.
        </p>

        <div className="mt-4 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <label
                htmlFor="admin-announce-message"
                className="font-medium text-zinc-600 dark:text-zinc-400"
              >
                Message
              </label>
              <span className="tabular-nums text-zinc-400 dark:text-zinc-500">
                {message.length}/300
              </span>
            </div>
            <textarea
              id="admin-announce-message"
              rows={3}
              maxLength={300}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a concise announcement for members..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-[13px] text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div>
              <label
                htmlFor="admin-announce-link"
                className="mb-1.5 block text-[12px] font-medium text-zinc-600 dark:text-zinc-400"
              >
                Link (optional)
              </label>
              <input
                id="admin-announce-link"
                type="text"
                maxLength={300}
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://... or /dashboard"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="admin-announce-color-hex"
                className="mb-1.5 block text-[12px] font-medium text-zinc-600 dark:text-zinc-400"
              >
                Banner color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={validHex}
                  onChange={(e) => setBannerColor(e.target.value)}
                  aria-label="Pick banner color"
                  className="h-9 w-11 cursor-pointer rounded-md border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-700"
                />
                <input
                  id="admin-announce-color-hex"
                  type="text"
                  maxLength={7}
                  value={bannerColor}
                  onChange={(e) => setBannerColor(e.target.value)}
                  className="h-9 w-24 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 font-mono text-[12.5px] text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                />
              </div>
            </div>
          </div>

          {message.trim() && (
            <div>
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Preview
              </p>
              <div
                className="rounded-lg px-4 py-2.5 text-center text-[13px] font-medium text-white"
                style={{ backgroundColor: validHex }}
              >
                {message.trim()}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13px] text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={showImmediately}
                onChange={(e) => setShowImmediately(e.target.checked)}
                className="h-4 w-4 accent-rose-600"
              />
              <span>Show immediately</span>
            </label>

            <button
              type="submit"
              disabled={saving || !message.trim()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white hover:bg-rose-600 disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Add announcement</span>
            </button>
          </div>

          {error && (
            <p className="text-[12.5px] font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
        <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
          <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
            Saved announcements ({announcements.length})
          </h3>
        </div>
        {announcements.length === 0 ? (
          <div className="px-6 py-10 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
            No announcements saved yet.
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {announcements.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: item.bannerColor }}
                      aria-hidden="true"
                    />
                    <p className="truncate text-[13.5px] font-medium text-zinc-950 dark:text-white">
                      {item.message}
                    </p>
                  </div>
                  <p className="mt-1 text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                    {item.active ? 'Visible' : 'Hidden'} ·{' '}
                    {formatAdminDate(item.createdAt)}
                    {item.link ? ` · ${item.link}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleToggle(item)}
                    className="h-8 cursor-pointer rounded-md border border-zinc-200 px-3 text-[12px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-[#1f1f25]"
                  >
                    {item.active ? 'Hide' : 'Show'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleDelete(item.id)}
                    aria-label="Delete announcement"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-zinc-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-zinc-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
