import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Maximize2,
  Minimize2,
  Ruler,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { getEffectivePrice } from '../utils/commerce';
import { ProductCard } from '../components/ProductCard';
import { ResilientImage } from '../components/ResilientImage';

export function ProductDetailPage({ slugOrId }: { slugOrId: string }) {
  const {
    visibleProducts,
    products,
    navigate,
    addToCart,
    isWishlisted,
    toggleWishlist,
    trackEvent,
    activeStoreName,
    getProductRegionPricing,
    formatStoreAmount,
  } = useStore();

  const product = useMemo(
    () =>
      visibleProducts.find((p) => p.slug === slugOrId || p.id === slugOrId) ||
      products.find((p) => p.slug === slugOrId || p.id === slugOrId) ||
      null,
    [visibleProducts, products, slugOrId]
  );

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [fullscreenZoomed, setFullscreenZoomed] = useState(false);
  const [fullscreenFit, setFullscreenFit] = useState<'fill' | 'fit'>('fill');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const galleryTrackRef = useRef<HTMLDivElement | null>(null);
  const fullscreenTrackRef = useRef<HTMLDivElement | null>(null);
  const trackedIdRef = useRef<string | null>(null);
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimerRef = useRef<number | null>(null);

  const images = useMemo(
    () => (product && product.images.length > 0 ? product.images : ['']),
    [product]
  );

  const scrollToSlide = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth') => {
      const clamped = Math.max(0, Math.min(images.length - 1, index));
      setActiveImageIdx(clamped);
      setZoomed(false);
      isProgrammaticScrollRef.current = true;
      if (scrollTimerRef.current) {
        window.clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 600);

      const track = galleryTrackRef.current;
      if (track && track.clientWidth > 0) {
        track.scrollTo({
          left: clamped * track.clientWidth,
          behavior,
        });
      }
      const fsTrack = fullscreenTrackRef.current;
      if (fsTrack && fsTrack.clientWidth > 0) {
        fsTrack.scrollTo({
          left: clamped * fsTrack.clientWidth,
          behavior,
        });
      }
    },
    [images.length]
  );

  useEffect(() => {
    setActiveImageIdx(0);
    setSelectedColorIdx(0);
    setZoomed(false);
    setFullscreenOpen(false);
    setFullscreenZoomed(false);
    setFullscreenFit('fill');
    if (galleryTrackRef.current) {
      galleryTrackRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
    if (product) {
      setSelectedSize(product.sizes[0] || 'M');
      if (trackedIdRef.current !== product.id) {
        trackedIdRef.current = product.id;
        trackEvent({
          eventType: 'product_view',
          productId: product.id,
          productName: product.name,
          category: product.category,
          value: getEffectivePrice(product),
        });
      }
    }
  }, [product, trackEvent]);

  // Keyboard navigation + scroll lock when Full-Screen Gallery is open
  useEffect(() => {
    if (!fullscreenOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Sync fullscreen horizontal track to activeImageIdx on open
    window.requestAnimationFrame(() => {
      const fsTrack = fullscreenTrackRef.current;
      if (fsTrack && fsTrack.clientWidth > 0) {
        fsTrack.scrollTo({ left: activeImageIdx * fsTrack.clientWidth, behavior: 'auto' });
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreenOpen(false);
        setFullscreenZoomed(false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFullscreenZoomed(false);
        scrollToSlide((activeImageIdx + 1) % images.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFullscreenZoomed(false);
        scrollToSlide((activeImageIdx - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fullscreenOpen, activeImageIdx, images.length, scrollToSlide]);

  if (!product) {
    return (
      <div className="min-h-screen bg-white text-neutral-950 pt-32 pb-24 px-6 flex items-center justify-center">
        <div className="text-center max-w-md">
          <p className="text-xs tracking-[0.2em] uppercase text-neutral-500 mb-3">
            {activeStoreName}
          </p>
          <h1 className="font-editorial text-4xl mb-4">Piece not found</h1>
          <p className="text-sm text-neutral-600 mb-8">
            This item may no longer be available in our current collection.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-7 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase"
          >
            Return to Shop
          </button>
        </div>
      </div>
    );
  }

  const gbpBaseEffective = getEffectivePrice(product);
  const pricing = getProductRegionPricing(product);
  const saved = isWishlisted(product.id);
  const selectedColorName = product.colorNames[selectedColorIdx] || 'Black';

  const related = visibleProducts
    .filter((p) => p.id !== product.id && p.category === product.category)
    .slice(0, 4);

  const handleNextImg = () => scrollToSlide((activeImageIdx + 1) % images.length);
  const handlePrevImg = () => scrollToSlide((activeImageIdx - 1 + images.length) % images.length);

  const handleTrackScroll = (track: HTMLDivElement | null) => {
    if (!track || track.clientWidth <= 0 || isProgrammaticScrollRef.current) return;
    const nextIdx = Math.round(track.scrollLeft / track.clientWidth);
    if (nextIdx !== activeImageIdx && nextIdx >= 0 && nextIdx < images.length) {
      setActiveImageIdx(nextIdx);
      setZoomed(false);
    }
  };

  const handleMouseMoveZoom = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const handleAdd = (buyNow = false) => {
    if (product.stock <= 0) return;
    addToCart(
      {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        price: gbpBaseEffective,
        size: selectedSize || product.sizes[0] || 'M',
        colorName: selectedColorName,
        image: images[0],
        maxStock: product.stock,
      },
      1
    );
    if (buyNow) {
      navigate('/checkout');
    }
  };

  return (
    <div className="bg-white text-neutral-950 pt-24 pb-24 min-h-screen">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-neutral-500 mb-8">
          <button type="button" onClick={() => navigate('/')} className="hover:text-neutral-950">
            Home
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            onClick={() => navigate(`/shop?category=${product.category}`)}
            className="capitalize hover:text-neutral-950"
          >
            {product.category}
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-neutral-950 truncate">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left: Scrollable, Slideable & Full-Screen Product Gallery */}
          <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4">
            {images.length > 1 && (
              <div className="flex sm:flex-col gap-3 overflow-x-auto sm:overflow-y-auto sm:max-h-[760px] sm:w-20 shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {images.map((img, idx) => (
                  <button
                    key={`${product.id}-thumb-${idx}`}
                    type="button"
                    onClick={() => scrollToSlide(idx)}
                    aria-label={`View image ${idx + 1} of ${product.name}`}
                    className={`aspect-[3/4] w-16 sm:w-full bg-[#F4F4F4] overflow-hidden border transition-colors shrink-0 ${
                      activeImageIdx === idx
                        ? 'border-neutral-950'
                        : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <ResilientImage
                      src={img}
                      alt={`${product.name} thumbnail ${idx + 1}`}
                      loading="eager"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <div className="relative bg-[#F4F4F4] overflow-hidden select-none">
                {/* Horizontal Scroll-Snap Slide Track */}
                <div
                  ref={galleryTrackRef}
                  onScroll={() => handleTrackScroll(galleryTrackRef.current)}
                  className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  aria-label={`${product.name} image gallery track`}
                >
                  {images.map((img, idx) => {
                    const isActiveZoomed = zoomed && activeImageIdx === idx;
                    return (
                      <div
                        key={`${product.id}-slide-${idx}`}
                        onMouseMove={handleMouseMoveZoom}
                        onClick={() => setZoomed((z) => !z)}
                        className={`w-full shrink-0 snap-center aspect-[3/4] overflow-hidden relative ${
                          isActiveZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
                        }`}
                      >
                        <div
                          className="w-full h-full transition-transform duration-300 ease-out"
                          style={{
                            transform: isActiveZoomed ? 'scale(1.85)' : 'scale(1)',
                            transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                          }}
                        >
                          <ResilientImage
                            src={img}
                            alt={`${product.name} view ${idx + 1}`}
                            loading="eager"
                            fallbackLabel={product.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Top-Left Slide Counter */}
                {images.length > 1 && (
                  <span className="absolute top-4 left-4 px-2.5 py-1 bg-white/90 text-neutral-950 text-[11px] font-mono tabular-nums pointer-events-none">
                    {activeImageIdx + 1} / {images.length}
                  </span>
                )}

                {/* Top-Right Full-Screen Gallery Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenZoomed(false);
                    setFullscreenFit('fill');
                    setFullscreenOpen(true);
                  }}
                  aria-label="Open full-screen gallery"
                  className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-2 bg-white/95 text-neutral-950 hover:bg-white transition-colors text-[11px] uppercase tracking-[0.14em]"
                >
                  <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Full Screen</span>
                </button>

                {/* Bottom-Right Zoom Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomed((z) => !z);
                  }}
                  aria-label={zoomed ? 'Zoom out image' : 'Zoom in image'}
                  className="absolute bottom-4 right-4 p-2.5 bg-white/90 text-neutral-950 hover:bg-white transition-colors"
                >
                  {zoomed ? (
                    <ZoomOut className="w-4 h-4" strokeWidth={1.5} />
                  ) : (
                    <ZoomIn className="w-4 h-4" strokeWidth={1.5} />
                  )}
                </button>

                {/* Prev / Next Slide Arrows */}
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrevImg();
                      }}
                      aria-label="Previous image"
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 bg-white/90 text-neutral-950 hover:bg-white transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNextImg();
                      }}
                      aria-label="Next image"
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 bg-white/90 text-neutral-950 hover:bg-white transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </>
                )}
              </div>

              {/* Scroll / Slide Indicator Dots */}
              {images.length > 1 && (
                <div className="mt-3 flex items-center justify-between gap-4">
                  <p className="text-[11px] tracking-[0.14em] uppercase text-neutral-500">
                    Scroll or swipe to browse views · Click Full Screen to inspect
                  </p>
                  <div className="flex items-center gap-1.5">
                    {images.map((_, idx) => (
                      <button
                        key={`dot-${idx}`}
                        type="button"
                        onClick={() => scrollToSlide(idx)}
                        aria-label={`Jump to image ${idx + 1}`}
                        className={`h-1.5 transition-all ${
                          activeImageIdx === idx ? 'w-6 bg-neutral-950' : 'w-2 bg-neutral-300 hover:bg-neutral-500'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Sticky Contiguous Purchase Module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div className="border-b border-neutral-200 pb-6">
              <div className="flex items-center justify-between text-xs text-neutral-500 mb-2">
                <span className="uppercase tracking-[0.18em]">
                  {product.category} <span aria-hidden="true">·</span> {product.subcategory}
                </span>
                <span className="font-mono text-[11px]">{product.sku}</span>
              </div>

              <h1 className="font-editorial text-3xl sm:text-4xl text-neutral-950 leading-tight mb-3">
                {product.name}
              </h1>

              <div className="flex items-baseline gap-3 tabular-nums">
                <span className="text-xl font-medium text-neutral-950">
                  {formatStoreAmount(pricing.effectivePrice)}
                </span>
                {pricing.hasDiscount && (
                  <span className="text-sm text-neutral-400 line-through">
                    {formatStoreAmount(pricing.regularPrice)}
                  </span>
                )}
              </div>
            </div>

            {/* Colour Selection */}
            <div>
              <p className="text-xs tracking-[0.16em] uppercase text-neutral-600 mb-3">
                Colour: <span className="text-neutral-950 font-medium">{selectedColorName}</span>
              </p>
              <div className="flex items-center gap-3">
                {product.colorHexes.map((hex, i) => (
                  <button
                    key={`${product.id}-clr-${i}`}
                    type="button"
                    onClick={() => setSelectedColorIdx(i)}
                    aria-label={`Select colour ${product.colorNames[i] || hex}`}
                    aria-pressed={selectedColorIdx === i}
                    className={`w-8 h-8 rounded-full border transition-all flex items-center justify-center ${
                      selectedColorIdx === i
                        ? 'ring-2 ring-neutral-950 ring-offset-2 border-neutral-400'
                        : 'border-neutral-300 hover:border-neutral-600'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Size Selection + Size Guide */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs tracking-[0.16em] uppercase text-neutral-600">
                  Size: <span className="text-neutral-950 font-medium">{selectedSize}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-neutral-600 hover:text-neutral-950 underline underline-offset-4"
                >
                  <Ruler className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Size Guide</span>
                </button>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSize(s)}
                    className={`py-2.5 text-xs font-medium tracking-[0.12em] uppercase border transition-colors ${
                      selectedSize === s
                        ? 'bg-neutral-950 text-white border-neutral-950'
                        : 'bg-white text-neutral-900 border-neutral-300 hover:border-neutral-950'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Availability */}
            <p className="text-xs text-neutral-600 tabular-nums">
              {product.stock > 0
                ? `Availability: In stock (${product.stock} available)`
                : 'Availability: Currently out of stock'}
            </p>

            {/* Primary Actions */}
            <div className="space-y-3 pt-1">
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => handleAdd(false)}
                  className="flex-1 py-4 bg-neutral-950 text-white text-xs font-medium tracking-[0.2em] uppercase hover:bg-neutral-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {product.stock > 0 ? 'Add to Basket' : 'Out of Stock'}
                </button>
                <button
                  type="button"
                  onClick={() => void toggleWishlist(product)}
                  aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
                  className="w-13 border border-neutral-300 flex items-center justify-center hover:border-neutral-950 transition-colors"
                >
                  <Heart
                    className={`w-4 h-4 ${saved ? 'fill-neutral-950 text-neutral-950' : ''}`}
                    strokeWidth={1.5}
                  />
                </button>
              </div>

              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => handleAdd(true)}
                className="w-full py-3.5 border border-neutral-950 text-neutral-950 text-xs font-medium tracking-[0.2em] uppercase hover:bg-neutral-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Buy Now
              </button>
            </div>

            {/* Clean Product Description */}
            <div className="pt-6 border-t border-neutral-200 space-y-3">
              <h2 className="font-sans text-xs font-semibold tracking-[0.18em] uppercase text-neutral-950">
                Product Details
              </h2>
              <p className="text-sm text-neutral-600 leading-relaxed">{product.description}</p>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <section className="mt-24 pt-16 border-t border-neutral-200">
            <div className="flex items-end justify-between mb-10">
              <div>
                <p className="text-[11px] tracking-[0.22em] uppercase text-neutral-500 mb-2">
                  Explore More
                </p>
                <h2 className="font-editorial text-3xl text-neutral-950">
                  Related Pieces
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/shop?category=${product.category}`)}
                className="text-xs tracking-[0.16em] uppercase underline underline-offset-4"
              >
                View Collection
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 sm:gap-x-7">
              {related.map((item, idx) => (
                <ProductCard key={item.id} product={item} index={idx} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* True Edge-to-Edge Full-Screen Scrollable & Slideable Gallery Viewer */}
      <AnimatePresence>
        {fullscreenOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label={`${product.name} full-screen gallery`}
            className="fixed inset-0 z-[80] w-screen h-[100dvh] bg-neutral-950 text-white select-none overflow-hidden"
          >
            {/* Full-Viewport Horizontal Slide Track */}
            <div
              ref={fullscreenTrackRef}
              onScroll={() => handleTrackScroll(fullscreenTrackRef.current)}
              className="w-full h-full flex overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {images.map((img, idx) => {
                const isZoomActive = fullscreenZoomed && activeImageIdx === idx;
                return (
                  <div
                    key={`fs-slide-${idx}`}
                    onClick={() => setFullscreenZoomed((z) => !z)}
                    className={`w-full h-full shrink-0 snap-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                      fullscreenFit === 'fill' || isZoomActive
                        ? 'overflow-y-auto overflow-x-auto'
                        : 'flex items-center justify-center overflow-hidden'
                    } ${isZoomActive ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
                  >
                    <div
                      className={
                        fullscreenFit === 'fill'
                          ? 'w-full min-h-full transition-transform duration-300 ease-out origin-top'
                          : 'w-full h-full flex items-center justify-center transition-transform duration-300 ease-out origin-center'
                      }
                      style={{
                        transform: isZoomActive ? 'scale(1.65)' : 'scale(1)',
                      }}
                    >
                      <ResilientImage
                        src={img}
                        alt={`${product.name} full-screen view ${idx + 1}`}
                        loading="eager"
                        fallbackLabel={product.name}
                        className={
                          fullscreenFit === 'fill'
                            ? 'w-full min-h-[100dvh] h-auto block object-cover object-top'
                            : 'w-full h-full object-contain'
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Minimal Floating Top Controls (zero framing bars) */}
            <div className="fixed top-4 left-4 right-4 z-10 flex items-center justify-between gap-3 pointer-events-none">
              <div className="px-3 py-1.5 bg-black/55 backdrop-blur-sm text-white text-[11px] tracking-[0.14em] uppercase pointer-events-auto truncate max-w-[55vw]">
                <span className="font-mono tabular-nums mr-2">
                  {activeImageIdx + 1} / {images.length}
                </span>
                <span className="hidden sm:inline">{product.name}</span>
              </div>

              <div className="flex items-center gap-2 pointer-events-auto shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenZoomed(false);
                    setFullscreenFit((m) => (m === 'fill' ? 'fit' : 'fill'));
                  }}
                  aria-label={fullscreenFit === 'fill' ? 'Fit entire image in screen' : 'Fill full screen'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-black/55 backdrop-blur-sm border border-white/25 text-white hover:bg-white hover:text-neutral-950 transition-colors text-[11px] tracking-[0.14em] uppercase"
                >
                  {fullscreenFit === 'fill' ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Fit</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Fill</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenZoomed((z) => !z);
                  }}
                  aria-label={fullscreenZoomed ? 'Reset zoom' : 'Zoom in image'}
                  className="p-2 bg-black/55 backdrop-blur-sm border border-white/25 text-white hover:bg-white hover:text-neutral-950 transition-colors"
                >
                  {fullscreenZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenOpen(false);
                    setFullscreenZoomed(false);
                  }}
                  aria-label="Close full-screen gallery"
                  className="p-2 bg-black/55 backdrop-blur-sm border border-white/25 text-white hover:bg-white hover:text-neutral-950 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Floating Edge Prev / Next Slide Arrows */}
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenZoomed(false);
                    scrollToSlide((activeImageIdx - 1 + images.length) % images.length);
                  }}
                  aria-label="Previous full-screen image"
                  className="fixed left-4 top-1/2 -translate-y-1/2 z-10 p-3 bg-black/50 backdrop-blur-sm border border-white/25 text-white hover:bg-white hover:text-neutral-950 transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenZoomed(false);
                    scrollToSlide((activeImageIdx + 1) % images.length);
                  }}
                  aria-label="Next full-screen image"
                  className="fixed right-4 top-1/2 -translate-y-1/2 z-10 p-3 bg-black/50 backdrop-blur-sm border border-white/25 text-white hover:bg-white hover:text-neutral-950 transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {/* Minimal Floating Bottom Slide Indicator */}
            {images.length > 1 && (
              <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 px-3 py-1.5 bg-black/45 backdrop-blur-sm pointer-events-auto">
                {images.map((_, idx) => (
                  <button
                    key={`fs-dot-${idx}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFullscreenZoomed(false);
                      scrollToSlide(idx);
                    }}
                    aria-label={`Select full-screen image ${idx + 1}`}
                    className={`h-1.5 transition-all ${
                      activeImageIdx === idx ? 'w-6 bg-white' : 'w-2 bg-white/45 hover:bg-white/80'
                    }`}
                  />
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Size Guide Modal */}
      <AnimatePresence>
        {sizeGuideOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSizeGuideOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            />
            <motion.div
              role="dialog"
              aria-label={`${activeStoreName} Size Guide`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative bg-white text-neutral-950 max-w-lg w-full p-6 sm:p-8 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-4 border-b border-neutral-200 mb-6">
                <h2 className="font-editorial text-2xl">Size Guide</h2>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(false)}
                  aria-label="Close size guide"
                  className="p-2 -mr-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-6 text-xs">
                <div>
                  <p className="font-semibold tracking-[0.16em] uppercase text-neutral-500 mb-2">
                    Women & Men (Garment Chest / Waist in cm)
                  </p>
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500">
                        <th className="py-2">Size</th>
                        <th className="py-2">Chest</th>
                        <th className="py-2">Waist</th>
                        <th className="py-2">Hip</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      <tr><td className="py-2 font-medium">XS</td><td>84–88</td><td>66–70</td><td>90–94</td></tr>
                      <tr><td className="py-2 font-medium">S</td><td>89–94</td><td>71–76</td><td>95–100</td></tr>
                      <tr><td className="py-2 font-medium">M</td><td>95–100</td><td>77–82</td><td>101–106</td></tr>
                      <tr><td className="py-2 font-medium">L</td><td>101–107</td><td>83–89</td><td>107–113</td></tr>
                      <tr><td className="py-2 font-medium">XL</td><td>108–114</td><td>90–96</td><td>114–120</td></tr>
                    </tbody>
                  </table>
                </div>

                <div>
                  <p className="font-semibold tracking-[0.16em] uppercase text-neutral-500 mb-2">
                    Girls & Boys (Age / Height in cm)
                  </p>
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500">
                        <th className="py-2">Size</th>
                        <th className="py-2">Height</th>
                        <th className="py-2">Chest</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      <tr><td className="py-2 font-medium">6Y</td><td>116 cm</td><td>60 cm</td></tr>
                      <tr><td className="py-2 font-medium">8Y</td><td>128 cm</td><td>64 cm</td></tr>
                      <tr><td className="py-2 font-medium">10Y</td><td>140 cm</td><td>70 cm</td></tr>
                      <tr><td className="py-2 font-medium">12Y</td><td>152 cm</td><td>76 cm</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
