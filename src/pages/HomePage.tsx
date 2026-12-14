import { useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowRight } from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useStore } from '../context/StoreContext';
import { ProductCarousel } from '../components/ProductCarousel';
import { PromoBannerSlider } from '../components/PromoBannerSlider';
import { ResilientImage } from '../components/ResilientImage';
import { toMillis } from '../utils/analytics';

export function HomePage() {
  const { siteSettings, visibleProducts, activeCategories, navigate, showToast, activeStoreName } = useStore();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submittingNewsletter, setSubmittingNewsletter] = useState(false);
  const [newsletterDone, setNewsletterDone] = useState(false);

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroParallaxY = useTransform(heroProgress, [0, 1], ['0%', '14%']);
  const heroParallaxScale = useTransform(heroProgress, [0, 1], [1, 1.07]);

  const editorialRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: editorialRef,
    offset: ['start end', 'end start'],
  });
  const editorialParallaxY = useTransform(scrollYProgress, [0, 1], ['-8%', '8%']);
  const editorialScale = useTransform(scrollYProgress, [0, 0.5, 1], [1.05, 1, 1.04]);

  const sortedVisibleProducts = useMemo(
    () =>
      [...visibleProducts].sort(
        (a, b) => (toMillis(b.createdAt) || 0) - (toMillis(a.createdAt) || 0)
      ),
    [visibleProducts]
  );

  const featuredProducts = useMemo(() => {
    const list = sortedVisibleProducts.filter((p) => p.featured);
    return (list.length > 0 ? list : sortedVisibleProducts).slice(0, 24);
  }, [sortedVisibleProducts]);

  const newArrivals = useMemo(
    () => sortedVisibleProducts.filter((p) => p.newArrival).slice(0, 24),
    [sortedVisibleProducts]
  );

  const bestSellers = useMemo(
    () => [...sortedVisibleProducts].sort((a, b) => b.popularity - a.popularity).slice(0, 24),
    [sortedVisibleProducts]
  );

  const collectionCards = useMemo(() => {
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
      key: cat.key,
      title: cat.label.toUpperCase(),
      description: cat.description || fallbackDescriptions[cat.key] || `${cat.label} clothing collection`,
      image: hasConfiguredCategories ? cat.image : cat.image || fallbackImages[cat.key] || '',
      to: `/shop?category=${encodeURIComponent(cat.key)}`,
    }));
  }, [activeCategories, siteSettings]);

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newsletterEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@') || !cleaned.includes('.')) {
      showToast('Please enter a valid email address');
      return;
    }

    setSubmittingNewsletter(true);
    const subscriberId = cleaned.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    try {
      await setDoc(doc(db, 'newsletterSubscribers', subscriberId), {
        email: cleaned,
        status: 'subscribed',
        source: 'homepage',
        createdAt: serverTimestamp(),
      });
      setNewsletterDone(true);
      setNewsletterEmail('');
      showToast(`Welcome to ${activeStoreName}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'newsletterSubscribers');
    } finally {
      setSubmittingNewsletter(false);
    }
  };

  return (
    <div className="bg-white text-neutral-950">
      {/* A & B. Full-Screen Campaign Hero */}
      <section
        ref={heroRef}
        className="relative min-h-[92vh] lg:h-screen w-full overflow-hidden bg-neutral-950 flex flex-col lg:flex-row"
      >
        <motion.div
          style={{ y: heroParallaxY, scale: heroParallaxScale }}
          className="relative h-[44vh] sm:h-[56vh] lg:h-auto lg:absolute lg:inset-0 overflow-hidden shrink-0 will-change-transform"
        >
          <ResilientImage
            src={siteSettings.heroImage}
            alt={siteSettings.heroHeadline}
            loading="eager"
            fallbackLabel="WEALVANO"
            className="w-full h-full object-cover object-top lg:object-center animate-hero-slow"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-black/15 to-black/45 lg:bg-gradient-to-r lg:from-black/75 lg:via-black/20 lg:to-transparent" />
        </motion.div>

        <div className="relative z-10 -mt-8 pt-7 lg:mt-0 lg:w-[440px] xl:w-[490px] lg:h-full bg-neutral-950 lg:bg-neutral-950/92 text-white flex flex-col justify-end lg:justify-between px-6 sm:px-10 lg:px-12 pb-28 sm:pb-16 lg:py-24 lg:border-r lg:border-white/10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="hidden lg:block"
          >
            <p className="text-[11px] tracking-[0.24em] uppercase text-neutral-300">
              {siteSettings.heroSeason || 'Collection 01'}
            </p>
          </motion.div>

          <div className="space-y-4 sm:space-y-6">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="text-[10px] sm:text-[11px] tracking-[0.26em] uppercase text-neutral-300 lg:hidden"
            >
              {siteSettings.heroSeason || 'Collection 01'}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            >
              <p className="text-[11px] sm:text-xs tracking-[0.3em] uppercase text-neutral-300 mb-2 sm:mb-3">
                {activeStoreName}
              </p>
              <h1 className="font-editorial text-[2.2rem] sm:text-5xl xl:text-[3.5rem] leading-[1.05] font-normal text-white">
                {siteSettings.heroHeadline}
              </h1>
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="text-sm sm:text-[15px] text-neutral-200 leading-relaxed max-w-sm"
            >
              {siteSettings.heroDescription}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="pt-1 sm:pt-2"
            >
              <button
                type="button"
                onClick={() => navigate(siteSettings.heroButtonTarget || '/shop')}
                className="inline-flex items-center gap-3 px-6 sm:px-7 py-3 sm:py-3.5 bg-white text-neutral-950 text-xs font-medium tracking-[0.2em] uppercase hover:bg-neutral-200 transition-colors"
              >
                <span>{siteSettings.heroButtonText || 'EXPLORE COLLECTION'}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </motion.div>
          </div>

          <div className="hidden lg:flex items-center justify-between text-[11px] tracking-[0.2em] uppercase text-neutral-400 pt-8 border-t border-white/10">
            <span className="truncate pr-3">
              {activeCategories.map((c) => c.label).join(' · ') || 'Women · Men · Girls · Boys'}
            </span>
            <button
              type="button"
              onClick={() => navigate('/collections')}
              className="text-white hover:underline underline-offset-4 shrink-0"
            >
              Lookbook 01
            </button>
          </div>
        </div>
      </section>

      {/* C. Featured Collections (Women, Men, Girls, Boys) */}
      <section className="max-w-[1440px] mx-auto px-6 sm:px-10 py-20 sm:py-24">
        <motion.div
          initial={{ opacity: 0.92, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 sm:mb-14"
        >
          <div>
            <p className="text-[11px] tracking-[0.24em] uppercase text-neutral-500 mb-2">
              Collections
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl text-neutral-950">
              Clothing for Every Part of Life
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/collections')}
            className="inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase text-neutral-950 hover:underline underline-offset-4 self-start sm:self-auto"
          >
            <span>View Lookbook</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7">
          {collectionCards.map((col, idx) => (
            <motion.button
              key={col.key}
              type="button"
              onClick={() => navigate(col.to)}
              initial={{ opacity: 0.92, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="group text-left flex flex-col focus-visible:outline-2 focus-visible:outline-neutral-950"
            >
              <div className="relative aspect-[3/4] w-full bg-neutral-100 overflow-hidden mb-4">
                {col.image ? (
                  <>
                    <ResilientImage
                      src={col.image}
                      alt={`${col.title} collection`}
                      fallbackLabel={col.title}
                      className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.045]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity" />
                    <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between text-white">
                      <span className="font-editorial text-2xl tracking-[0.14em] uppercase">
                        {col.title}
                      </span>
                      <ArrowRight
                        className="w-4 h-4 transform group-hover:translate-x-1 transition-transform"
                        strokeWidth={1.5}
                      />
                    </div>
                  </>
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-neutral-900 via-neutral-850 to-neutral-950 text-white p-6 flex flex-col justify-between transition-transform duration-700 ease-out group-hover:scale-[1.02]">
                    <div className="flex items-center justify-between text-[10px] tracking-[0.24em] uppercase text-neutral-400">
                      <span>{activeStoreName}</span>
                      <span>Collection</span>
                    </div>
                    <div className="border border-white/15 py-10 px-4 text-center space-y-2 bg-white/[0.02]">
                      <span className="inline-flex items-center justify-center w-10 h-10 border border-white/25 font-editorial text-lg">
                        {col.title.charAt(0)}
                      </span>
                      <p className="font-editorial text-3xl tracking-[0.12em] uppercase">
                        {col.title}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-xs tracking-[0.18em] uppercase text-neutral-200">
                      <span>Explore Edit</span>
                      <ArrowRight
                        className="w-4 h-4 transform group-hover:translate-x-1 transition-transform"
                        strokeWidth={1.5}
                      />
                    </div>
                  </div>
                )}
              </div>
              <p className="text-sm text-neutral-600 leading-relaxed pr-2">
                {col.description}
              </p>
            </motion.button>
          ))}
        </div>
      </section>

      {/* D1. Featured Products Interactive Auto-Sliding Carousel (pauses on interaction) */}
      <div className="border-t border-neutral-200 bg-white">
        <ProductCarousel
          eyebrow="Selected Pieces"
          title="Featured Products"
          products={featuredProducts}
          viewAllTo="/shop"
          autoPlay
          cardVariant="standard"
          joined
        />
      </div>

      {/* Rotating Promotional Campaign Banner Slider */}
      <PromoBannerSlider placement="home" />

      {/* D2. New Arrivals & Best Sellers Interactive Sliders (manual navigation) */}
      <div className="border-t border-neutral-200 bg-white">
        <ProductCarousel
          eyebrow="Just Landed"
          title="New Arrivals"
          products={newArrivals}
          viewAllTo="/shop?category=new"
          autoPlay={false}
          cardVariant="minimal-hover"
          joined
        />
      </div>

      <div className="border-t border-neutral-100 bg-white">
        <ProductCarousel
          eyebrow="Most Requested"
          title="Best Sellers"
          products={bestSellers}
          viewAllTo="/shop"
          autoPlay={false}
          cardVariant="standard"
          joined
        />
      </div>

      {/* E. Editorial Fashion Section (Parallax + Scroll Zoom) */}
      <section
        ref={editorialRef}
        className="relative h-[78vh] min-h-[540px] max-h-[860px] w-full overflow-hidden bg-neutral-950 flex items-center justify-center"
      >
        <motion.div
          style={{ y: editorialParallaxY, scale: editorialScale }}
          className="absolute inset-0 -top-12 -bottom-12"
        >
          <ResilientImage
            src={siteSettings.editorialImage}
            alt={siteSettings.editorialHeadline}
            fallbackLabel="THE NEW COLLECTION"
            className="w-full h-full object-cover object-center"
          />
        </motion.div>
        <div className="absolute inset-0 bg-black/45" />

        <motion.div
          initial={{ opacity: 0.92, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 text-center text-white px-6 max-w-2xl"
        >
          <p className="text-[11px] tracking-[0.28em] uppercase text-neutral-200 mb-4">
            {siteSettings.editorialKicker || 'Editorial Campaign'}
          </p>
          <h2 className="font-editorial text-4xl sm:text-6xl tracking-[0.06em] font-normal mb-4">
            {siteSettings.editorialHeadline}
          </h2>
          <p className="text-sm sm:text-base text-neutral-100 leading-relaxed mb-8">
            {siteSettings.editorialDescription}
          </p>
          <button
            type="button"
            onClick={() => navigate('/collections')}
            className="px-8 py-3.5 bg-white text-neutral-950 text-xs font-medium tracking-[0.22em] uppercase hover:bg-neutral-200 transition-colors"
          >
            {siteSettings.editorialButtonText || 'DISCOVER MORE'}
          </button>
        </motion.div>
      </section>

      {/* F. Brand Introduction */}
      <section className="max-w-[960px] mx-auto px-6 sm:px-10 py-24 sm:py-28 text-center">
        <motion.div
          initial={{ opacity: 0.92, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <p className="text-[11px] tracking-[0.26em] uppercase text-neutral-500">
            {activeStoreName}
          </p>
          <h2 className="font-editorial text-3xl sm:text-5xl leading-[1.15] text-neutral-950">
            Fashion for Every Day. Style for Every Occasion.
          </h2>
          <p className="text-base text-neutral-600 leading-relaxed max-w-2xl mx-auto">
            {activeStoreName} brings together clothing for women, men, girls and boys. Explore different
            styles, discover new favourites and find clothing for every part of life.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/about')}
              className="text-xs tracking-[0.2em] uppercase text-neutral-950 underline underline-offset-8 hover:text-neutral-600 transition-colors"
            >
              Get to Know {activeStoreName}
            </button>
          </div>
        </motion.div>
      </section>

      {/* G. Newsletter */}
      <section className="bg-[#F6F6F5] border-t border-neutral-200">
        <div className="max-w-[760px] mx-auto px-6 sm:px-10 py-20 text-center">
          <motion.div
            initial={{ opacity: 0.92, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.45 }}
          >
            <h2 className="font-editorial text-3xl sm:text-4xl text-neutral-950 mb-3">
              Stay Connected with {activeStoreName}
            </h2>
            <p className="text-sm text-neutral-600 mb-8">
              Be the first to hear about new arrivals, collections and special offers.
            </p>

            <form
              onSubmit={handleNewsletterSubmit}
              className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto"
            >
              <label htmlFor="home-newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="home-newsletter-email"
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Enter your email address"
                className="flex-1 bg-white border border-neutral-300 px-4 py-3.5 text-sm text-neutral-950 placeholder:text-neutral-400 outline-none focus:border-neutral-950"
              />
              <button
                type="submit"
                disabled={submittingNewsletter}
                className="px-7 py-3.5 bg-neutral-950 text-white text-xs tracking-[0.2em] uppercase hover:bg-neutral-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {submittingNewsletter ? 'Submitting...' : 'Subscribe'}
              </button>
            </form>

            {newsletterDone && (
              <p className="text-xs text-neutral-700 mt-4">
                Thank you. You are subscribed to {activeStoreName} updates.
              </p>
            )}
          </motion.div>
        </div>
      </section>
    </div>
  );
}
