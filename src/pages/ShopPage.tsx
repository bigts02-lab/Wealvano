import { useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { CategoryKey } from '../types/store';
import { filterAndSortProducts, type ShopFilterState } from '../utils/commerce';
import { ProductCard } from '../components/ProductCard';
import { PromoBannerSlider } from '../components/PromoBannerSlider';
import { StoreRegionPicker } from '../components/StoreRegionPicker';

export function ShopPage() {
  const {
    visibleProducts,
    categories,
    activeCategories,
    route,
    navigate,
    activeStoreName,
    formatFromGbp,
    getProductRegionPricing,
  } = useStore();

  const urlParams = useMemo(() => {
    const idx = route.indexOf('?');
    return new URLSearchParams(idx >= 0 ? route.slice(idx + 1) : '');
  }, [route]);

  const initialCategory = (urlParams.get('category') || 'all') as ShopFilterState['category'];
  const initialSearch = urlParams.get('search') || '';

  const [category, setCategory] = useState<ShopFilterState['category']>(initialCategory);
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch);
  const [size, setSize] = useState<string>('all');
  const [color, setColor] = useState<string>('all');
  const [availability, setAvailability] = useState<'all' | 'in_stock'>('all');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<ShopFilterState['sortBy']>('newest');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const cat = (urlParams.get('category') || 'all') as ShopFilterState['category'];
    const q = urlParams.get('search') || '';
    setCategory(cat);
    setSearchQuery(q);
  }, [urlParams]);

  const allSizes = useMemo(() => {
    const set = new Set<string>();
    visibleProducts.forEach((p) => p.sizes.forEach((s) => set.add(s)));
    return Array.from(set);
  }, [visibleProducts]);

  const allColors = useMemo(() => {
    const set = new Set<string>();
    visibleProducts.forEach((p) => p.colorNames.forEach((c) => set.add(c)));
    return Array.from(set);
  }, [visibleProducts]);

  const filteredProducts = useMemo(() => {
    const base = filterAndSortProducts(visibleProducts, {
      category,
      searchQuery,
      size,
      color,
      availability,
      maxPrice,
      sortBy,
    });
    if (sortBy === 'price_asc') {
      return [...base].sort(
        (a, b) =>
          getProductRegionPricing(a).effectivePrice - getProductRegionPricing(b).effectivePrice
      );
    }
    if (sortBy === 'price_desc') {
      return [...base].sort(
        (a, b) =>
          getProductRegionPricing(b).effectivePrice - getProductRegionPricing(a).effectivePrice
      );
    }
    return base;
  }, [
    visibleProducts,
    category,
    searchQuery,
    size,
    color,
    availability,
    maxPrice,
    sortBy,
    getProductRegionPricing,
  ]);

  const categoryTabs = useMemo<Array<{ id: ShopFilterState['category']; label: string }>>(
    () => [
      { id: 'all', label: 'All Pieces' },
      ...activeCategories.map((c) => ({ id: c.key as CategoryKey, label: c.label })),
      { id: 'new', label: 'New Arrivals' },
      { id: 'sale', label: 'Sale' },
    ],
    [activeCategories]
  );

  const handleCategoryChange = (cat: ShopFilterState['category']) => {
    setCategory(cat);
    navigate(cat === 'all' ? '/shop' : `/shop?category=${encodeURIComponent(cat)}`);
  };

  const resetFilters = () => {
    setSize('all');
    setColor('all');
    setAvailability('all');
    setMaxPrice(null);
    setSearchQuery('');
    setSortBy('newest');
    navigate('/shop');
  };

  const activeFilterCount =
    (size !== 'all' ? 1 : 0) +
    (color !== 'all' ? 1 : 0) +
    (availability !== 'all' ? 1 : 0) +
    (maxPrice !== null ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const resolvedTitle = useMemo(() => {
    if (category === 'all') return 'Shop All Clothing';
    if (category === 'new') return 'New Arrivals';
    if (category === 'sale') return 'Seasonal Sale';
    const matched = categories.find((c) => c.key === category);
    if (matched) return `${matched.label} Collection`;
    return `${String(category).charAt(0).toUpperCase()}${String(category).slice(1)} Collection`;
  }, [category, categories]);

  return (
    <div className="bg-white text-neutral-950 pt-16 sm:pt-20 pb-24 min-h-screen">
      {/* Integrated Editorial Promotional Banner Slider */}
      <PromoBannerSlider placement="shop" compact />

      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 pt-10 sm:pt-12">
        {/* Clean Editorial Catalogue Heading */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="pb-6"
        >
          <p className="text-[11px] tracking-[0.26em] uppercase text-neutral-500 mb-2">
            {activeStoreName} Catalogue · Collection 01
          </p>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <h1 className="font-editorial text-4xl sm:text-5xl text-neutral-950">
              {resolvedTitle}
            </h1>
            <p className="text-[11px] tracking-[0.2em] uppercase text-neutral-500 tabular-nums">
              {filteredProducts.length} {filteredProducts.length === 1 ? 'Piece' : 'Pieces'}
            </p>
          </div>
        </motion.div>

        {/* Clean Hairline Category & Refinement Bar */}
        <div className="border-y border-neutral-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-10">
          <nav
            aria-label="Collection Categories"
            className="flex items-center gap-6 sm:gap-8 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {categoryTabs.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleCategoryChange(tab.id)}
                  className={`relative py-4 text-[11px] sm:text-xs tracking-[0.18em] uppercase whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-neutral-950 font-medium' : 'text-neutral-500 hover:text-neutral-950'
                  }`}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <motion.span
                      layoutId="shop-category-indicator"
                      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-neutral-950"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 py-3 lg:py-0 border-t border-neutral-100 lg:border-t-0">
            <StoreRegionPicker variant="light" compact />

            <span className="h-3.5 w-[1px] bg-neutral-200 hidden sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className="inline-flex items-center gap-2 text-[11px] tracking-[0.18em] uppercase text-neutral-800 hover:text-neutral-950 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Refine{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>

            <span className="h-3.5 w-[1px] bg-neutral-200" aria-hidden="true" />

            <div className="flex items-center gap-2">
              <label htmlFor="shop-sort" className="text-[11px] tracking-[0.16em] uppercase text-neutral-400">
                Sort
              </label>
              <select
                id="shop-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ShopFilterState['sortBy'])}
                className="bg-transparent py-1.5 text-[11px] tracking-[0.14em] uppercase text-neutral-950 outline-none cursor-pointer"
              >
                <option value="newest">Newest</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="popularity">Popularity</option>
              </select>
            </div>
          </div>
        </div>

        {/* Expandable Filter Panel */}
        <AnimatePresence>
          {filtersOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.24 }}
              className="overflow-hidden mb-10"
            >
              <div className="p-6 bg-[#F7F7F6] border border-neutral-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
                <div>
                  <label htmlFor="filter-search" className="block text-[11px] tracking-[0.18em] uppercase text-neutral-500 mb-2">
                    Keyword
                  </label>
                  <input
                    id="filter-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search style or SKU"
                    className="w-full bg-white border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                  />
                </div>

                <div>
                  <label htmlFor="filter-size" className="block text-[11px] tracking-[0.18em] uppercase text-neutral-500 mb-2">
                    Size
                  </label>
                  <select
                    id="filter-size"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full bg-white border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                  >
                    <option value="all">All Sizes</option>
                    {allSizes.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="filter-color" className="block text-[11px] tracking-[0.18em] uppercase text-neutral-500 mb-2">
                    Colour
                  </label>
                  <select
                    id="filter-color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-full bg-white border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                  >
                    <option value="all">All Colours</option>
                    {allColors.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="filter-price" className="block text-[11px] tracking-[0.18em] uppercase text-neutral-500 mb-2">
                    Maximum Price {maxPrice ? `(${formatFromGbp(maxPrice)})` : '(Any)'}
                  </label>
                  <select
                    id="filter-price"
                    value={maxPrice === null ? 'all' : String(maxPrice)}
                    onChange={(e) =>
                      setMaxPrice(e.target.value === 'all' ? null : Number(e.target.value))
                    }
                    className="w-full bg-white border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                  >
                    <option value="all">Any Price</option>
                    <option value="100">Up to {formatFromGbp(100)}</option>
                    <option value="200">Up to {formatFromGbp(200)}</option>
                    <option value="300">Up to {formatFromGbp(300)}</option>
                    <option value="450">Up to {formatFromGbp(450)}</option>
                  </select>
                </div>

                <div className="flex flex-col justify-between">
                  <div>
                    <label htmlFor="filter-availability" className="block text-[11px] tracking-[0.18em] uppercase text-neutral-500 mb-2">
                      Availability
                    </label>
                    <select
                      id="filter-availability"
                      value={availability}
                      onChange={(e) =>
                        setAvailability(e.target.value as 'all' | 'in_stock')
                      }
                      className="w-full bg-white border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    >
                      <option value="all">All Pieces</option>
                      <option value="in_stock">In Stock Only</option>
                    </select>
                  </div>

                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs tracking-[0.14em] uppercase text-neutral-700 hover:text-neutral-950 underline underline-offset-4 self-start"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear Filters</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Image-First Editorial Grid with Hover-Reveal Names, Prices & Colours */}
        {filteredProducts.length === 0 ? (
          <div className="py-24 text-center border border-neutral-200 bg-neutral-50">
            <h2 className="font-editorial text-3xl text-neutral-950 mb-3">
              No pieces match your selection
            </h2>
            <p className="text-sm text-neutral-600 mb-6">
              Try adjusting your active filters or browsing the full {activeStoreName} collection.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-7 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase hover:bg-neutral-800 transition-colors"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 sm:gap-x-7 sm:gap-y-12">
            {filteredProducts.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                index={index}
                variant="minimal-hover"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
