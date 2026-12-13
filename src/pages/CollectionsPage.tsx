import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { CategoryKey } from '../types/store';
import { ProductCard } from '../components/ProductCard';
import { ProductCarousel } from '../components/ProductCarousel';
import { ResilientImage } from '../components/ResilientImage';

export function CollectionsPage() {
  const { siteSettings, visibleProducts, navigate, activeStoreName } = useStore();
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

  const womenList = useMemo(
    () => visibleProducts.filter((p) => p.category === 'women'),
    [visibleProducts]
  );
  const menList = useMemo(
    () => visibleProducts.filter((p) => p.category === 'men'),
    [visibleProducts]
  );
  const girlsList = useMemo(
    () => visibleProducts.filter((p) => p.category === 'girls'),
    [visibleProducts]
  );
  const boysList = useMemo(
    () => visibleProducts.filter((p) => p.category === 'boys'),
    [visibleProducts]
  );

  const scrollToPieces = () => {
    piecesRef.current?.scrollIntoView({ behavior: 'smooth' });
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
          {[
            {
              title: 'Women',
              caption: siteSettings.womenBannerDescription,
              image: siteSettings.womenBannerImage,
              cat: 'women' as CategoryKey,
            },
            {
              title: 'Men',
              caption: siteSettings.menBannerDescription,
              image: siteSettings.menBannerImage,
              cat: 'men' as CategoryKey,
            },
            {
              title: 'Girls',
              caption: siteSettings.girlsBannerDescription,
              image: siteSettings.girlsBannerImage,
              cat: 'girls' as CategoryKey,
            },
            {
              title: 'Boys',
              caption: siteSettings.boysBannerDescription,
              image: siteSettings.boysBannerImage,
              cat: 'boys' as CategoryKey,
            },
          ].map((chapter, idx) => (
            <motion.button
              key={chapter.title}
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
                <ResilientImage
                  src={chapter.image}
                  alt={chapter.title}
                  fallbackLabel={chapter.title}
                  className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
                />
              </div>
              <p className="font-editorial text-2xl text-neutral-950">{chapter.title}</p>
              <p className="text-xs text-neutral-500 mt-1 line-clamp-2">{chapter.caption}</p>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Dedicated Collection Sliders: Women, Men, Girls, Boys */}
      <div className="border-b border-neutral-100">
        <ProductCarousel
          eyebrow="Chapter I"
          title="Women’s Collection"
          products={womenList}
          viewAllTo="/shop?category=women"
          autoPlay={false}
        />
      </div>
      <div className="border-b border-neutral-100">
        <ProductCarousel
          eyebrow="Chapter II"
          title="Men’s Collection"
          products={menList}
          viewAllTo="/shop?category=men"
          autoPlay={false}
        />
      </div>
      <div className="border-b border-neutral-100">
        <ProductCarousel
          eyebrow="Chapter III"
          title="Girls’ Collection"
          products={girlsList}
          viewAllTo="/shop?category=girls"
          autoPlay={false}
        />
      </div>
      <div className="border-b border-neutral-200">
        <ProductCarousel
          eyebrow="Chapter IV"
          title="Boys’ Collection"
          products={boysList}
          viewAllTo="/shop?category=boys"
          autoPlay={false}
        />
      </div>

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
            {(['all', 'women', 'men', 'girls', 'boys'] as const).map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setSelectedGroup(group)}
                className={`pb-2.5 text-xs tracking-[0.16em] uppercase border-b-2 transition-colors ${
                  selectedGroup === group
                    ? 'border-neutral-950 text-neutral-950 font-medium'
                    : 'border-transparent text-neutral-500 hover:text-neutral-950'
                }`}
              >
                {group === 'all' ? 'All Looks' : group}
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
