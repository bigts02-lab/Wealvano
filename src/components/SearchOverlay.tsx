import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from './ResilientImage';

export function SearchOverlay() {
  const {
    searchOpen,
    setSearchOpen,
    visibleProducts,
    navigate,
    activeStoreName,
    getProductRegionPricing,
    formatStoreAmount,
  } = useStore();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
    }
  }, [searchOpen]);

  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? visibleProducts
        .filter((p) =>
          `${p.name} ${p.sku} ${p.category} ${p.subcategory}`.toLowerCase().includes(trimmed)
        )
        .slice(0, 6)
    : visibleProducts.filter((p) => p.featured).slice(0, 4);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    navigate(trimmed ? `/shop?search=${encodeURIComponent(query.trim())}` : '/shop');
  };

  return (
    <AnimatePresence>
      {searchOpen && (
        <div className="fixed inset-0 z-50">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSearchOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
          />

          <motion.div
            role="dialog"
            aria-label={`Search ${activeStoreName} catalog`}
            initial={{ y: '-100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '-100%', opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative bg-white text-neutral-950 border-b border-neutral-200 px-6 sm:px-10 py-8 shadow-xl"
          >
            <div className="max-w-[1160px] mx-auto">
              <form onSubmit={handleSubmit} className="flex items-center gap-4 border-b border-neutral-900 pb-3">
                <Search className="w-5 h-5 text-neutral-500 shrink-0" strokeWidth={1.5} />
                <label htmlFor="global-search-input" className="sr-only">
                  Search products
                </label>
                <input
                  id="global-search-input"
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search coats, tailoring, dresses, women, men, girls, boys..."
                  className="w-full text-base sm:text-lg bg-transparent outline-none placeholder:text-neutral-400"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search text"
                    className="text-xs tracking-[0.15em] uppercase text-neutral-500 hover:text-neutral-950 px-2 py-1"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center"
                >
                  <X className="w-5 h-5" strokeWidth={1.5} />
                </button>
              </form>

              <div className="mt-6">
                <div className="flex items-center justify-between mb-4">
                  <p className="text-[11px] tracking-[0.2em] uppercase text-neutral-500">
                    {trimmed ? `Results for "${query.trim()}"` : 'Selected Pieces'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      navigate(trimmed ? `/shop?search=${encodeURIComponent(query.trim())}` : '/shop');
                    }}
                    className="text-xs tracking-[0.14em] uppercase underline underline-offset-4 hover:text-neutral-600"
                  >
                    View in Shop
                  </button>
                </div>

                {matches.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-8">
                    No matching pieces found. Try browsing our full collection in the Shop.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
                    {matches.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/product/${p.slug}`);
                        }}
                        className="text-left group"
                      >
                        <div className="aspect-[3/4] bg-[#F4F4F4] overflow-hidden mb-2.5">
                          <ResilientImage
                            src={p.images[0]}
                            alt={p.name}
                            loading="eager"
                            fallbackLabel={p.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                        <p className="text-xs uppercase tracking-[0.12em] text-neutral-500">
                          {p.category}
                        </p>
                        <p className="text-sm font-medium text-neutral-950 truncate mt-0.5">
                          {p.name}
                        </p>
                        <p className="text-xs text-neutral-700 tabular-nums mt-0.5">
                          {formatStoreAmount(getProductRegionPricing(p).effectivePrice)}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
