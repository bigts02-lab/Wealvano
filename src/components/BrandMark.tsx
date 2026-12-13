import { useStore } from '../context/StoreContext';
import type { BrandDisplayMode } from '../types/store';

interface BrandMarkProps {
  inverted?: boolean;
  showEmblem?: boolean;
  isHeader?: boolean;
  mode?: BrandDisplayMode;
  logoUrl?: string;
  brandName?: string;
  className?: string;
}

export function BrandMark({
  inverted = false,
  showEmblem = true,
  isHeader = false,
  mode,
  logoUrl,
  brandName,
  className = '',
}: BrandMarkProps) {
  const { siteSettings } = useStore();

  const resolvedMode: BrandDisplayMode = mode || siteSettings.brandDisplayMode || (showEmblem ? 'both' : 'name');
  const resolvedLogoUrl = logoUrl !== undefined ? logoUrl : siteSettings.brandLogoUrl;
  const useCustomHeaderName = !isHeader || siteSettings.applyStoreNameToHeader !== false;
  const resolvedName =
    brandName !== undefined
      ? brandName || 'WEALVANO'
      : useCustomHeaderName
        ? (siteSettings.storeName || 'WEALVANO').trim() || 'WEALVANO'
        : 'WEALVANO';

  const displayLogo = resolvedMode === 'logo' || resolvedMode === 'both';
  const displayName = resolvedMode === 'name' || resolvedMode === 'both';

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${
        inverted ? 'text-white' : 'text-neutral-950 dark:text-white'
      } ${className}`}
    >
      {displayLogo &&
        (resolvedLogoUrl ? (
          <img
            src={resolvedLogoUrl}
            alt={displayName ? '' : resolvedName}
            className="h-6 sm:h-7 w-auto max-w-[120px] object-contain shrink-0"
          />
        ) : (
          <svg
            width="22"
            height="22"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="1.5"
              y="1.5"
              width="29"
              height="29"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <path
              d="M7 9.5L11.8 22.5L16 12.2L20.2 22.5L25 9.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
          </svg>
        ))}
      {displayName && (
        <span className="font-editorial text-[1.45rem] sm:text-[1.65rem] font-medium tracking-[0.26em] uppercase leading-none">
          {resolvedName}
        </span>
      )}
    </span>
  );
}
