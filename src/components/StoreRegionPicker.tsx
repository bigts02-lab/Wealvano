import { Globe } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { STORE_REGION_LIST } from '../utils/currency';
import type { StoreRegionKey } from '../types/store';

interface StoreRegionPickerProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
  className?: string;
}

export function StoreRegionPicker({
  variant = 'light',
  compact = false,
  className = '',
}: StoreRegionPickerProps) {
  const { storeRegion, setStoreRegion, activeStore } = useStore();

  const isDark = variant === 'dark';

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <Globe
        className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}
        strokeWidth={1.6}
      />
      <label className="sr-only" htmlFor={`store-region-select-${variant}`}>
        Select regional store and currency
      </label>
      <select
        id={`store-region-select-${variant}`}
        value={storeRegion}
        onChange={(e) => setStoreRegion(e.target.value as StoreRegionKey, true)}
        aria-label="Storefront region and currency"
        className={`text-[11px] tracking-[0.12em] uppercase outline-none cursor-pointer transition-colors ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
        } ${
          isDark
            ? 'bg-neutral-900 border border-neutral-700 text-neutral-100 hover:border-neutral-500'
            : 'bg-white border border-neutral-300 text-neutral-950 hover:border-neutral-950'
        }`}
      >
        {STORE_REGION_LIST.map((r) => (
          <option key={r.region} value={r.region}>
            {r.label} ({r.currency} {r.symbol})
          </option>
        ))}
      </select>
      {!compact && (
        <span
          className={`text-[10px] tracking-[0.16em] uppercase hidden sm:inline ${
            isDark ? 'text-neutral-500' : 'text-neutral-400'
          }`}
        >
          {activeStore.currency}
        </span>
      )}
    </div>
  );
}
