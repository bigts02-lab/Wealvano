import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { ADMIN_EMAIL, db } from '../../firebase';
import { DEFAULT_SITE_SETTINGS, DEFAULT_SOCIAL_LINKS } from '../../data/catalogSeed';
import type { SiteSettings, SocialLink, SocialPlatform } from '../../types/store';
import { buildFirestoreSiteSettingsPayload } from '../../utils/commerce';
import { logAdminAction } from './AdminShared';

const PLATFORM_OPTIONS: Array<{ id: SocialPlatform; label: string; sampleUrl: string }> = [
  { id: 'instagram', label: 'Instagram', sampleUrl: 'https://instagram.com/wealvano' },
  { id: 'tiktok', label: 'TikTok', sampleUrl: 'https://tiktok.com/@wealvano' },
  { id: 'facebook', label: 'Facebook', sampleUrl: 'https://facebook.com/wealvano' },
  { id: 'x', label: 'X (Twitter)', sampleUrl: 'https://x.com/wealvano' },
  { id: 'pinterest', label: 'Pinterest', sampleUrl: 'https://pinterest.com/wealvano' },
  { id: 'youtube', label: 'YouTube', sampleUrl: 'https://youtube.com/@wealvano' },
  { id: 'linkedin', label: 'LinkedIn', sampleUrl: 'https://linkedin.com/company/wealvano' },
  { id: 'threads', label: 'Threads', sampleUrl: 'https://threads.net/@wealvano' },
  { id: 'whatsapp', label: 'WhatsApp', sampleUrl: 'https://wa.me/447000000000' },
  { id: 'snapchat', label: 'Snapchat', sampleUrl: 'https://snapchat.com/add/wealvano' },
  { id: 'custom', label: 'Custom Link', sampleUrl: 'https://wealvano.com' },
];

export function AdminSocialsTab({
  user,
  siteSettings,
  onRefreshCatalog,
  showToast,
}: {
  user: User;
  siteSettings: SiteSettings;
  onRefreshCatalog: () => Promise<void>;
  showToast: (msg: string) => void;
}) {
  const actorEmail = user.email || ADMIN_EMAIL;

  const [links, setLinks] = useState<SocialLink[]>(() =>
    (siteSettings.socialLinks && siteSettings.socialLinks.length > 0
      ? siteSettings.socialLinks
      : DEFAULT_SOCIAL_LINKS
    )
      .slice()
      .sort((a, b) => a.displayOrder - b.displayOrder)
  );
  const [saving, setSaving] = useState(false);

  const [draft, setDraft] = useState<{
    id: string | null;
    platform: SocialPlatform;
    label: string;
    handle: string;
    url: string;
    enabled: boolean;
  }>({
    id: null,
    platform: 'instagram',
    label: 'Instagram',
    handle: '@wealvano',
    url: 'https://instagram.com/wealvano',
    enabled: true,
  });

  useEffect(() => {
    const incoming =
      siteSettings.socialLinks && siteSettings.socialLinks.length > 0
        ? siteSettings.socialLinks
        : DEFAULT_SOCIAL_LINKS;
    setLinks(incoming.slice().sort((a, b) => a.displayOrder - b.displayOrder));
  }, [siteSettings.socialLinks]);

  const persistLinks = async (nextLinks: SocialLink[], actionSummary: string) => {
    setSaving(true);
    try {
      const normalized = nextLinks.slice(0, 15).map((item, idx) => ({
        id: item.id,
        platform: item.platform,
        label: item.label.trim().slice(0, 40) || item.platform,
        handle: item.handle.trim().slice(0, 60),
        url: item.url.trim().slice(0, 300),
        enabled: item.enabled,
        displayOrder: idx + 1,
      }));
      const payload = buildFirestoreSiteSettingsPayload(
        siteSettings,
        { socialLinks: normalized },
        DEFAULT_SITE_SETTINGS
      );
      await setDoc(doc(db, 'siteSettings', 'main'), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        actorEmail,
        action: 'socials.updated',
        entityType: 'siteSettings',
        entityId: 'main',
        summary: actionSummary,
      });
      setLinks(normalized);
      await onRefreshCatalog();
      showToast('Social media channels saved');
    } catch (err) {
      console.error('Failed to save social links:', err);
      showToast('Could not save social media channels');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = draft.url.trim();
    if (!cleanedUrl || !/^https?:\/\//i.test(cleanedUrl)) {
      showToast('Enter a full URL starting with https:// or http://');
      return;
    }

    if (draft.id) {
      const next = links.map((l) =>
        l.id === draft.id
          ? {
              ...l,
              platform: draft.platform,
              label: draft.label.trim() || draft.platform,
              handle: draft.handle.trim(),
              url: cleanedUrl,
              enabled: draft.enabled,
            }
          : l
      );
      await persistLinks(next, `Updated social link: ${draft.label || draft.platform}`);
    } else {
      if (links.length >= 15) {
        showToast('Maximum of 15 social media links reached');
        return;
      }
      const next: SocialLink[] = [
        ...links,
        {
          id: `soc-${draft.platform}-${Date.now().toString(36)}`,
          platform: draft.platform,
          label: draft.label.trim() || draft.platform,
          handle: draft.handle.trim(),
          url: cleanedUrl,
          enabled: draft.enabled,
          displayOrder: links.length + 1,
        },
      ];
      await persistLinks(next, `Added social link: ${draft.label || draft.platform}`);
    }

    setDraft({
      id: null,
      platform: 'instagram',
      label: 'Instagram',
      handle: '@wealvano',
      url: 'https://instagram.com/wealvano',
      enabled: true,
    });
  };

  const moveItem = async (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= links.length) return;
    const copy = links.slice();
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    await persistLinks(copy, `Reordered social channels`);
  };

  const toggleItem = async (id: string) => {
    const next = links.map((l) => (l.id === id ? { ...l, enabled: !l.enabled } : l));
    await persistLinks(next, `Toggled visibility of social channel ${id}`);
  };

  const deleteItem = async (id: string) => {
    const next = links.filter((l) => l.id !== id);
    await persistLinks(next, `Removed social channel ${id}`);
  };

  const enabledCount = links.filter((l) => l.enabled).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-neutral-500">
            Storefront Social Presence
          </p>
          <h2 className="font-editorial text-2xl sm:text-3xl mt-1">Social Media Links Manager</h2>
          <p className="text-xs text-neutral-500 mt-1">
            Manage up to 15 official social channels shown in the Footer, Contact page, and mobile drawer ({enabledCount} active).
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void persistLinks(DEFAULT_SOCIAL_LINKS, 'Restored default social channels')}
          className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs uppercase tracking-[0.14em] hover:border-neutral-950 dark:hover:border-white disabled:opacity-50 transition-colors"
        >
          Restore Recommended 8 Channels
        </button>
      </div>

      {/* Add / Edit Social Link Form */}
      <form
        onSubmit={handleSubmitLink}
        className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-4 shadow-xs"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-editorial text-xl">
            {draft.id ? 'Edit Social Channel' : 'Add Social Media Link'}
          </h3>
          {draft.id && (
            <button
              type="button"
              onClick={() =>
                setDraft({
                  id: null,
                  platform: 'instagram',
                  label: 'Instagram',
                  handle: '@wealvano',
                  url: 'https://instagram.com/wealvano',
                  enabled: true,
                })
              }
              className="text-xs uppercase tracking-[0.12em] text-neutral-500 underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="soc-platform" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Platform
            </label>
            <select
              id="soc-platform"
              value={draft.platform}
              onChange={(e) => {
                const plat = e.target.value as SocialPlatform;
                const found = PLATFORM_OPTIONS.find((o) => o.id === plat);
                setDraft({
                  ...draft,
                  platform: plat,
                  label: found?.label || draft.label,
                  url: draft.id ? draft.url : found?.sampleUrl || draft.url,
                });
              }}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            >
              {PLATFORM_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="soc-label" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Display Label
            </label>
            <input
              id="soc-label"
              type="text"
              required
              maxLength={40}
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              placeholder="Instagram"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label htmlFor="soc-handle" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Handle / Subtitle
            </label>
            <input
              id="soc-handle"
              type="text"
              maxLength={60}
              value={draft.handle}
              onChange={(e) => setDraft({ ...draft, handle: e.target.value })}
              placeholder="@wealvano"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label htmlFor="soc-url" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Destination URL
            </label>
            <input
              id="soc-url"
              type="url"
              required
              value={draft.url}
              onChange={(e) => setDraft({ ...draft, url: e.target.value })}
              placeholder="https://instagram.com/wealvano"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em]">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            />
            <span>Visible on Storefront</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs tracking-[0.16em] uppercase font-medium disabled:opacity-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : draft.id ? 'Update Channel' : 'Add Social Channel'}</span>
          </button>
        </div>
      </form>

      {/* Channel List */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden shadow-xs">
        {links.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">
            No social channels configured yet. Add one above or restore the default 8 channels.
          </p>
        ) : (
          links.map((item, idx) => (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/60">
                    #{idx + 1} · {item.platform}
                  </span>
                  <span className="font-medium text-sm">{item.label}</span>
                  {item.handle && <span className="text-neutral-500">{item.handle}</span>}
                  <span
                    className={`text-[10px] uppercase tracking-[0.12em] font-medium ${
                      item.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400'
                    }`}
                  >
                    {item.enabled ? 'Active' : 'Hidden'}
                  </span>
                </div>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-neutral-500 hover:text-neutral-950 dark:hover:text-white truncate max-w-full"
                >
                  <span className="truncate">{item.url}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={saving || idx === 0}
                  onClick={() => void moveItem(idx, -1)}
                  aria-label={`Move ${item.label} up`}
                  className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 transition-colors"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={saving || idx === links.length - 1}
                  onClick={() => void moveItem(idx, 1)}
                  aria-label={`Move ${item.label} down`}
                  className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 transition-colors"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      id: item.id,
                      platform: item.platform,
                      label: item.label,
                      handle: item.handle,
                      url: item.url,
                      enabled: item.enabled,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 uppercase tracking-[0.12em] transition-colors"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void toggleItem(item.id)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 uppercase tracking-[0.12em] transition-colors"
                >
                  {item.enabled ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void deleteItem(item.id)}
                  aria-label={`Delete ${item.label}`}
                  className="p-1.5 rounded-lg text-red-600 dark:text-red-400 border border-neutral-200 dark:border-neutral-700 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
