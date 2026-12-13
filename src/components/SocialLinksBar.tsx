import { ArrowUpRight, Globe } from 'lucide-react';
import { DEFAULT_SOCIAL_LINKS } from '../data/catalogSeed';
import { useStore } from '../context/StoreContext';
import type { SocialLink, SocialPlatform } from '../types/store';

function PlatformIcon({ platform, className = 'w-4 h-4' }: { platform: SocialPlatform; className?: string }) {
  switch (platform) {
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <path d="M14 4v11.5a3.5 3.5 0 1 1-3-3.46" />
          <path d="M14 4c.8 2.5 2.7 4 5 4" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <path d="M15 3h-3a4 4 0 0 0-4 4v3H5v4h3v7h4v-7h3l1-4h-4V7a1 1 0 0 1 1-1h2V3z" />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <path d="M4 4l16 16" />
          <path d="M20 4L4 20" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M10 19l2-7.5" />
          <path d="M9.5 14c-.6-2.2.8-4.5 3-4.5 2 0 3.2 1.5 2.7 3.5-.4 1.6-1.8 2.2-2.7 1.7" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <rect x="2.5" y="5.5" width="19" height="13" rx="3.5" />
          <path d="M10 9.5l5 2.5-5 2.5v-5z" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M8 11v6" />
          <circle cx="8" cy="7.5" r="0.8" fill="currentColor" />
          <path d="M12 17v-6" />
          <path d="M12 13a2.5 2.5 0 0 1 5 0v4" />
        </svg>
      );
    case 'threads':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <path d="M19 10.5C18.5 6.5 15.8 4 12 4a8 8 0 1 0 5.5 13.8" />
          <path d="M15.5 12c0 2.2-1.5 3.8-3.5 3.8a3.2 3.2 0 0 1-3.2-3.2c0-2 1.6-3.3 3.6-3.3 2.3 0 3.6 1.5 3.4 4.2-.1 1.6.7 2.5 1.8 2.5 1.4 0 2.4-1.4 2.4-3.6" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <path d="M20 11.5a8 8 0 0 1-11.9 7L4 19.5l1.1-3.9A8 8 0 1 1 20 11.5z" />
          <path d="M9.5 9.5c.3 1.7 2.3 3.7 4 4l1.3-1 1.7.8c-.3 1.2-1.2 1.7-2.2 1.7-2.5 0-5.8-3.2-5.8-5.7 0-1 .5-1.9 1.7-2.2l.8 1.7-1.5.7z" />
        </svg>
      );
    case 'snapchat':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
          <path d="M12 4c-2.6 0-4.2 1.8-4.2 4.5v2.2c-.8.2-1.5.7-1.8 1.2.6.5 1.5.7 1.9.8-.4 1.5-1.6 2.8-3.4 3.4.9.6 2.1.8 3.2 1.3.7.4 1.2 1.6 2.3 1.6.9 0 1.4-.6 2-.6s1.1.6 2 .6c1.1 0 1.6-1.2 2.3-1.6 1.1-.5 2.3-.7 3.2-1.3-1.8-.6-3-1.9-3.4-3.4.4-.1 1.3-.3 1.9-.8-.3-.5-1-1-1.8-1.2V8.5C16.2 5.8 14.6 4 12 4z" />
        </svg>
      );
    default:
      return <Globe className={className} strokeWidth={1.5} />;
  }
}

export function SocialLinksBar({
  variant = 'dark',
  compact = false,
  className = '',
}: {
  variant?: 'dark' | 'light' | 'grid';
  compact?: boolean;
  className?: string;
}) {
  const { siteSettings } = useStore();
  const source: SocialLink[] =
    siteSettings.socialLinks && siteSettings.socialLinks.length > 0
      ? siteSettings.socialLinks
      : DEFAULT_SOCIAL_LINKS;

  const active = source
    .filter((l) => l.enabled && l.url)
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder);

  if (active.length === 0) return null;

  if (variant === 'grid') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3.5 ${className}`}>
        {active.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="group border border-neutral-200 px-4 py-3.5 flex items-center justify-between gap-3 hover:border-neutral-950 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-9 h-9 border border-neutral-200 flex items-center justify-center text-neutral-800 group-hover:bg-neutral-950 group-hover:text-white group-hover:border-neutral-950 transition-colors shrink-0">
                <PlatformIcon platform={item.platform} className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-neutral-950 truncate">
                  {item.label}
                </p>
                <p className="text-xs text-neutral-500 truncate">
                  {item.handle || item.url.replace(/^https?:\/\//, '')}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-neutral-400 group-hover:text-neutral-950 transition-colors shrink-0" />
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className={`flex flex-wrap items-center gap-x-5 gap-y-2.5 ${className}`}>
      {active.map((item) => (
        <a
          key={item.id}
          href={item.url}
          target="_blank"
          rel="noreferrer"
          aria-label={`${item.label}${item.handle ? ` (${item.handle})` : ''}`}
          className={`inline-flex items-center gap-1.5 transition-colors ${
            variant === 'dark'
              ? 'text-neutral-400 hover:text-white'
              : 'text-neutral-600 hover:text-neutral-950'
          }`}
        >
          <PlatformIcon platform={item.platform} className="w-3.5 h-3.5 shrink-0" />
          {!compact && <span className="text-xs tracking-wide">{item.label}</span>}
        </a>
      ))}
    </div>
  );
}
