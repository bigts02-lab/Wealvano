import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types/store';
import { ProductCard } from './ProductCard';

interface ProductCarouselProps {
  eyebrow: string;
  title: string;
  products: Product[];
  viewAllTo?: string;
  autoPlay?: boolean;
  cardVariant?: 'minimal-hover' | 'standard';
  joined?: boolean;
}

export function ProductCarousel({
  eyebrow,
  title,
  products,
  viewAllTo = '/shop',
  autoPlay = false,
  cardVariant = 'standard',
  joined = false,
}: ProductCarouselProps) {
  const { navigate } = useStore();
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeDot, setActiveDot] = useState(0);
  const [paused, setPaused] = useState(false);

  const pageCount = Math.max(1, Math.ceil(products.length / 2));

  useEffect(() => {
    if (!autoPlay || paused || products.length <= 2) return;
    const timer = window.setInterval(() => {
      const el = trackRef.current;
      if (!el) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 10) return;
      if (el.scrollLeft >= maxScroll - 20) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: Math.max(300, el.clientWidth * 0.72), behavior: 'smooth' });
      }
    }, 4500);
    return () => window.clearInterval(timer);
  }, [autoPlay, paused, products.length]);

  if (products.length === 0) return null;

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollWidth - el.clientWidth);
    const ratio = el.scrollLeft / maxScroll;
    setActiveDot(Math.min(pageCount - 1, Math.round(ratio * (pageCount - 1))));
  };

  const scrollStep = (dir: -1 | 1) => {
    setPaused(true);
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(280, el.clientWidth * 0.75), behavior: 'smooth' });
  };

  const jumpToPage = (idx: number) => {
    setPaused(true);
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const target = pageCount > 1 ? (idx / (pageCount - 1)) * maxScroll : 0;
    el.scrollTo({ left: target, behavior: 'smooth' });
  };

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      className="max-w-[1440px] mx-auto px-6 sm:px-10 py-14 sm:py-20"
    >
      <motion.div
        initial={{ opacity: 0.92, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-end justify-between gap-4 mb-8"
      >
        <div>
          <p className="text-[11px] tracking-[0.24em] uppercase text-neutral-500 mb-1.5">
            {eyebrow}
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl text-neutral-950">{title}</h2>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollStep(-1)}
              aria-label={`Previous ${title}`}
              className="w-9 h-9 border border-neutral-300 flex items-center justify-center hover:border-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => scrollStep(1)}
              aria-label={`Next ${title}`}
              className="w-9 h-9 border border-neutral-300 flex items-center justify-center hover:border-neutral-950 hover:bg-neutral-950 hover:text-white transition-colors"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate(viewAllTo)}
            className="inline-flex items-center gap-1.5 text-xs tracking-[0.18em] uppercase text-neutral-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </motion.div>

      <div
        ref={trackRef}
        onScroll={handleScroll}
        className={`flex overflow-x-auto snap-x snap-mandatory scroll-smooth pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          joined ? 'gap-0' : 'gap-4 sm:gap-7'
        }`}
      >
        {products.map((product, idx) => (
          <div
            key={product.id}
            className={
              joined
                ? 'snap-start shrink-0 w-[66.666vw] sm:w-1/2 md:w-1/3 lg:w-1/4'
                : 'snap-start shrink-0 w-[68vw] sm:w-[44vw] md:w-[30vw] lg:w-[23.2%]'
            }
          >
            <ProductCard product={product} index={idx} variant={cardVariant} joined={joined} />
          </div>
        ))}
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-neutral-100">
          <div className="flex items-center gap-1.5" role="tablist" aria-label={`${title} slides`}>
            {Array.from({ length: pageCount }, (_, i) => (
              <button
                key={`${title}-dot-${i}`}
                type="button"
                role="tab"
                aria-selected={activeDot === i}
                aria-label={`${title} slide ${i + 1}`}
                onClick={() => jumpToPage(i)}
                className={`h-[2px] transition-all duration-300 ${
                  activeDot === i ? 'w-7 bg-neutral-950' : 'w-3.5 bg-neutral-300 hover:bg-neutral-500'
                }`}
              />
            ))}
          </div>
          <span className="text-[10px] tracking-[0.2em] uppercase text-neutral-400">
            {autoPlay ? (paused ? 'Paused' : 'Auto-Sliding') : 'Swipe or Navigate'}
          </span>
        </div>
      )}
    </section>
  );
}
