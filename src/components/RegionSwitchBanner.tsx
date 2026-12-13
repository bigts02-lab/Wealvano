import { Globe, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { STORE_REGIONS } from '../utils/currency';

export function RegionSwitchBanner() {
  const {
    route,
    storeRegion,
    detectedRegion,
    regionMismatchDismissed,
    consent,
    setStoreRegion,
    dismissRegionMismatch,
  } = useStore();

  const pathname = route.split('?')[0];
  if (pathname === '/admin' || pathname === '/checkout') return null;
  if (!detectedRegion || detectedRegion === storeRegion || regionMismatchDismissed) {
    return null;
  }

  const targetMeta = STORE_REGIONS[detectedRegion];
  const currentMeta = STORE_REGIONS[storeRegion];
  const mobileTopOffset = consent === 'pending' ? 'top-20 bottom-auto sm:top-auto sm:bottom-4' : 'bottom-4';

  return (
    <div
      role="region"
      aria-label="Regional store notice"
      className={`fixed ${mobileTopOffset} left-4 right-4 sm:right-auto sm:max-w-md z-40 bg-neutral-950 text-white border border-white/15 p-4 shadow-2xl`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Globe className="w-4 h-4 text-neutral-300 shrink-0 mt-0.5" strokeWidth={1.6} />
          <div className="space-y-1">
            <p className="text-[11px] tracking-[0.16em] uppercase text-white font-medium">
              Shopping from {targetMeta.shortLabel}?
            </p>
            <p className="text-xs text-neutral-300 leading-relaxed">
              You are viewing the <span className="text-white">{currentMeta.label}</span> ({currentMeta.symbol}). Switch to the{' '}
              <span className="text-white">{targetMeta.label}</span> to shop in {targetMeta.currency} ({targetMeta.symbol}).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissRegionMismatch}
          aria-label="Dismiss store region prompt"
          className="text-neutral-400 hover:text-white p-1 -mt-1 -mr-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStoreRegion(detectedRegion, true)}
          className="px-4 py-2 bg-white text-neutral-950 text-[10px] tracking-[0.18em] uppercase font-medium hover:bg-neutral-200 transition-colors"
        >
          Switch to {targetMeta.label} ({targetMeta.symbol})
        </button>
        <button
          type="button"
          onClick={dismissRegionMismatch}
          className="px-3 py-2 border border-white/25 text-neutral-200 text-[10px] tracking-[0.16em] uppercase hover:border-white hover:text-white transition-colors"
        >
          Stay on {currentMeta.shortLabel} ({currentMeta.symbol})
        </button>
      </div>
    </div>
  );
}
