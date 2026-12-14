import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { CategoryKey } from '../types/store';
import { ProductCard } from '../components/ProductCard';
import { ProductCarousel } from '../components/ProductCarousel';
import { ResilientImage } from '../components/ResilientImage';

export function CollectionsPage() {
  const { siteSettings, visibleProducts, activeCategories, navigate, activeStoreName } = useStore();
  const [selectedGroup, setSelectedGroup] = useState<'all' | CategoryKey>('all');
  const piecesRef = useRef<HTMLElement>(null);
  const heroLineupRef = useRef<HTMLElement>(null);
  const { scrollYProgress: lineupProgress } = useScroll({
    target: heroLineupRef,
    offset: ['start start', 'end start'],
  });
  const lineupY = useTransform(lineupProgress, [0, 1], ['0%', '10%']);
  const lineupScale = useTransform(lineupProgress, [0, 1], [1, 1.04]);

  const collectionProducts =
    selectedGroup === 'all'
      ? visibleProducts
      : visibleProducts.filter((p) => p.category === selectedGroup);

  const chapterItems = useMemo(() => {
    const fallbackImages: Record<string, string> = {
      women: siteSettings.womenBannerImage,
      men: siteSettings.menBannerImage,
      girls: siteSettings.girlsBannerImage,
      boys: siteSettings.boysBannerImage,
    };
    const fallbackDescriptions: Record<string, string> = {
      women: siteSettings.womenBannerDescription,
      men: siteSettings.menBannerDescription,
      girls: siteSettings.girlsBannerDescription,
      boys: siteSettings.boysBannerDescription,
    };
    const hasConfiguredCategories =
      Array.isArray(siteSettings.categories) && siteSettings.categories.length > 0;
    return activeCategories.map((cat) => ({
      cat: cat.key as CategoryKey,
      title: cat.label,
      caption: cat.description || fallbackDescriptions[cat.key] || `${cat.label} collection`,
      image: hasConfiguredCategories ? cat.image : cat.image || fallbackImages[cat.key] || '',
      products: visibleProducts.filter((p) => p.category === cat.key),
    }));
  }, [activeCategories, siteSettings, visibleProducts]);

  const scrollToPieces = () => {
    piecesRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const toRoman = (num: number): string => {
    const romans: Array<[number, string]> = [
      [10, 'X'],
      [9, 'IX'],
      [5, 'V'],
      [4, 'IV'],
      [1, 'I'],
    ];
    let n = Math.max(1, num);
    let out = '';
    for (const [val, sym] of romans) {
      while (n >= val) {
        out += sym;
        n -= val;
      }
    }
    return out;
  };

  return (
    <div className="bg-white text-neutral-950 min-h-screen">
      {/* Creative Collection Presentation */}
      <section
        ref={heroLineupRef}
        className="relative min-h-screen bg-[#F3F3F2] pt-24 pb-12 px-6 sm:px-10 flex flex-col justify-between overflow-hidden"
      >
        <div className="max-w-[1440px] w-full mx-auto flex items-baseline justify-between border-b border-neutral-300/70 pb-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="flex items-baseline gap-4"
          >
            <span className="font-mono text-xs tracking-[0.2em] text-neutral-500">
              COLLECTION {siteSettings.creativeCollectionNumber || '01'}
            </span>
            <h1 className="font-editorial text-2xl sm:text-4xl text-neutral-950">
              {siteSettings.creativeCollectionTitle || 'Form & Lineup'}
            </h1>
          </motion.div>

          <button
            type="button"
            onClick={scrollToPieces}
            className="hidden sm:inline-flex items-center gap-2 text-xs tracking-[0.2em] uppercase text-neutral-950 hover:opacity-70 transition-opacity"
          >
            <span>Discover</span>
            <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>

        <motion.div
          style={{ y: lineupY, scale: lineupScale }}
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-[1360px] w-full mx-auto my-auto py-8 flex items-center justify-center"
        >
          <div className="w-full max-h-[64vh] overflow-hidden flex items-center justify-center">
            <ResilientImage
              src={siteSettings.creativeCollectionImage}
              alt={`${activeStoreName} Collection 01 horizontal lookbook lineup`}
              loading="eager"
              fallbackLabel={`${activeStoreName} Collection 01`}
              className="w-full h-auto max-h-[62vh] object-contain mx-auto"
            />
          </div>
        </motion.div>

        <div className="max-w-[1440px] w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-neutral-300/70">
          <p className="text-xs sm:text-sm text-neutral-600 max-w-md text-center sm:text-left">
            A cohesive study of tailored silhouettes, clean proportions, and monochrome garments for every day.
          </p>
          <button
            type="button"
            onClick={scrollToPieces}
            className="inline-flex items-center gap-3 px-7 py-3 bg-neutral-950 text-white text-xs tracking-[0.22em] uppercase hover:bg-neutral-800 transition-colors"
          >
            <span>Discover Collection</span>
            <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </section>

      {/* Horizontal Editorial Lookbook Strip */}
      <section className="max-w-[1440px] mx-auto px-6 sm:px-10 py-20 border-b border-neutral-200">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-[11px] tracking-[0.22em] uppercase text-neutral-500 mb-2">
              Editorial Chapters
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl text-neutral-950">
              Across the Family Wardrobe
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-2 text-xs tracking-[0.16em] uppercase hover:underline underline-offset-4"
          >
            <span>Open Full Catalogue</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex gap-5 overflow-x-auto pb-4 snap-x snap-mandatory">
          {chapterItems.map((chapter, idx) => (
            <motion.button
              key={chapter.cat}
              type="button"
              initial={{ opacity: 0.92, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, delay: idx * 0.05 }}
              onClick={() => {
                setSelectedGroup(chapter.cat);
                scrollToPieces();
              }}
              className="snap-start shrink-0 w-[75vw] sm:w-[320px] lg:w-[360px] text-left group"
            >
              <div className="aspect-[3/4] bg-neutral-100 overflow-hidden mb-3">
                {chapter.image ? (
                  <ResilientImage
                    src={chapter.image}
                    alt={chapter.title}
                    fallbackLabel={chapter.title}
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-neutral-900 via-neutral-850 to-neutral-950 text-white p-6 flex flex-col justify-between group-hover:scale-[1.02] transition-transform duration-700">
                    <span className="text-[10px] tracking-[0.22em] uppercase text-neutral-400">
                      {activeStoreName}
                    </span>
                    <div className="border border-white/15 py-10 px-4 text-center space-y-2 bg-white/[0.02]">
                      <span className="inline-flex items-center justify-center w-9 h-9 border border-white/25 font-editorial text-base">
                        {chapter.title.charAt(0).toUpperCase()}
                      </span>
                      <p className="font-editorial text-2xl tracking-[0.12em] uppercase">
                        {chapter.title}
                      </p>
                    </div>
                    <span className="text-[11px] tracking-[0.18em] uppercase text-neutral-300">
                      View Chapter &rarr;
                    </span>
                  </div>
                )}
              </div>
              <p className="font-editorial text-2xl text-neutral-950">{chapter.title}</p>
              <p className="text-xs text-neutral-500 mt-1 line-clamp-2">{chapter.caption}</p>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Dedicated Collection Sliders across enabled categories */}
      {chapterItems
        .filter((chapter) => chapter.products.length > 0)
        .map((chapter, idx, arr) => (
          <div
            key={chapter.cat}
            className={idx === arr.length - 1 ? 'border-b border-neutral-200' : 'border-b border-neutral-100'}
          >
            <ProductCarousel
              eyebrow={`Chapter ${toRoman(idx + 1)}`}
              title={`${chapter.title} Collection`}
              products={chapter.products}
              viewAllTo={`/shop?category=${encodeURIComponent(chapter.cat)}`}
              autoPlay={false}
            />
          </div>
        ))}

      {/* Revealed Collection Pieces Grid Below */}
      <section ref={piecesRef} className="max-w-[1440px] mx-auto px-6 sm:px-10 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-[11px] tracking-[0.22em] uppercase text-neutral-500 mb-2">
              Shop the Collection
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl text-neutral-950">
              Collection {siteSettings.creativeCollectionNumber || '01'} Pieces
            </h2>
          </div>

          <div className="flex flex-wrap gap-4 border-b border-neutral-200">
            <button
              type="button"
              onClick={() => setSelectedGroup('all')}
              className={`pb-2.5 text-xs tracking-[0.16em] uppercase border-b-2 transition-colors ${
                selectedGroup === 'all'
                  ? 'border-neutral-950 text-neutral-950 font-medium'
                  : 'border-transparent text-neutral-500 hover:text-neutral-950'
              }`}
            >
              All Looks
            </button>
            {activeCategories.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedGroup(cat.key as CategoryKey)}
                className={`pb-2.5 text-xs tracking-[0.16em] uppercase border-b-2 transition-colors ${
                  selectedGroup === cat.key
                    ? 'border-neutral-950 text-neutral-950 font-medium'
                    : 'border-transparent text-neutral-500 hover:text-neutral-950'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-12 sm:gap-x-7">
          {collectionProducts.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              index={index}
              variant="minimal-hover"
            />
          ))}
        </div>
      </section>
    </div>
  );
}
