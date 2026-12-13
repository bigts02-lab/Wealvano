import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { BannerPlacement, PromoBanner } from '../types/store';
import { isBannerActive } from '../utils/commerce';
import { ResilientImage } from './ResilientImage';

interface PromoBannerSliderProps {
  placement: BannerPlacement;
  compact?: boolean;
  className?: string;
}

export function PromoBannerSlider({ placement, compact = false, className = '' }: PromoBannerSliderProps) {
  const { promoBanners, navigate } = useStore();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const bgParallaxY = useTransform(scrollYProgress, [0, 1], ['-6%', '6%']);

  const activeBanners = useMemo<PromoBanner[]>(() => {
    const now = Date.now();
    return promoBanners
      .filter((b) => isBannerActive(b, placement, now))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }, [promoBanners, placement]);

  useEffect(() => {
    if (activeIndex >= activeBanners.length) {
      setActiveIndex(0);
    }
  }, [activeBanners.length, activeIndex]);

  useEffect(() => {
    if (paused || activeBanners.length <= 1) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % activeBanners.length);
    }, 6200);
    return () => window.clearInterval(timer);
  }, [paused, activeBanners.length]);

  if (activeBanners.length === 0) return null;

  const current = activeBanners[activeIndex % activeBanners.length];
  const transition = current.transition || 'crossfade';

  const goNext = () => {
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % activeBanners.length);
  };

  const goPrev = () => {
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
  };

  const variants = {
    fade: {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
    },
    crossfade: {
      initial: { opacity: 0, scale: 1.015 },
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0 },
    },
    slide: {
      initial: (dir: number) => ({ opacity: 0.4, x: dir > 0 ? '6%' : '-6%' }),
      animate: { opacity: 1, x: '0%' },
      exit: (dir: number) => ({ opacity: 0.4, x: dir > 0 ? '-6%' : '6%' }),
    },
    zoom: {
      initial: { opacity: 0, scale: 1.07 },
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 0.98 },
    },
  };

  const selectedVariant = variants[transition];

  return (
    <section
      ref={sectionRef}
      aria-label="Promotional Campaign"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        setPaused(true);
        touchStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current !== null && activeBanners.length > 1) {
          const diff = touchStartX.current - e.changedTouches[0].clientX;
          if (Math.abs(diff) > 40) {
            if (diff > 0) goNext();
            else goPrev();
          }
        }
        touchStartX.current = null;
      }}
      className={`relative w-full overflow-hidden bg-neutral-950 text-white ${
        compact ? 'min-h-[340px] sm:h-[360px] lg:h-[400px]' : 'min-h-[420px] sm:h-[480px] lg:h-[520px]'
      } ${className}`}
    >
      <motion.div style={{ y: bgParallaxY }} className="absolute inset-0 -top-6 -bottom-6">
        <AnimatePresence mode="sync" custom={direction}>
          <motion.div
            key={current.id}
            custom={direction}
            initial={
              typeof selectedVariant.initial === 'function'
                ? selectedVariant.initial(direction)
                : selectedVariant.initial
            }
            animate={selectedVariant.animate}
            exit={
              typeof selectedVariant.exit === 'function'
                ? selectedVariant.exit(direction)
                : selectedVariant.exit
            }
            transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
          {/* Desktop artwork */}
          <ResilientImage
            src={current.desktopImage}
            alt={current.headline}
            loading="eager"
            fallbackLabel={current.headline}
            className="hidden sm:block w-full h-full object-cover object-center"
          />
          {/* Mobile artwork */}
          <ResilientImage
            src={current.mobileImage || current.desktopImage}
            alt={current.headline}
            loading="eager"
            fallbackLabel={current.headline}
            className="sm:hidden w-full h-full object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/82 via-black/48 to-black/15" />
          </motion.div>
        </AnimatePresence>
      </motion.div>

      <div className="relative z-10 h-full max-w-[1440px] mx-auto px-6 sm:px-10 flex flex-col justify-end pt-12 pb-7 sm:pb-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${current.id}-copy`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-xl space-y-3"
            >
              {current.eyebrow && (
                <p className="text-[10px] sm:text-[11px] tracking-[0.26em] uppercase text-neutral-300">
                  {current.eyebrow}
                </p>
              )}
              <h2 className="font-editorial text-2xl sm:text-4xl lg:text-[2.75rem] leading-[1.08] font-normal text-white">
                {current.headline}
              </h2>
              {current.description && (
                <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed max-w-md">
                  {current.description}
                </p>
              )}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate(current.buttonTarget || '/shop')}
                  className="inline-flex items-center gap-3 px-6 py-3 bg-white text-neutral-950 text-[11px] font-medium tracking-[0.2em] uppercase hover:bg-neutral-200 transition-colors"
                >
                  <span>{current.buttonText || 'EXPLORE'}</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>

          {activeBanners.length > 1 && (
            <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Banner slides">
                {activeBanners.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeIndex}
                    aria-label={`Slide ${idx + 1}: ${b.headline}`}
                    onClick={() => {
                      setDirection(idx > activeIndex ? 1 : -1);
                      setActiveIndex(idx);
                    }}
                    className={`h-[2px] transition-all duration-300 ${
                      idx === activeIndex ? 'w-8 bg-white' : 'w-4 bg-white/35 hover:bg-white/65'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous promotional banner"
                  className="p-2 border border-white/25 text-white hover:bg-white hover:text-neutral-950 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next promotional banner"
                  className="p-2 border border-white/25 text-white hover:bg-white hover:text-neutral-950 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
