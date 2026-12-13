import { useState } from 'react';
import { Heart } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types/store';
import { ResilientImage } from './ResilientImage';

interface ProductCardProps {
  product: Product;
  index?: number;
  variant?: 'minimal-hover' | 'standard';
  joined?: boolean;
}

export function ProductCard({
  product,
  index = 0,
  variant = 'standard',
  joined = false,
}: ProductCardProps) {
  const { navigate, isWishlisted, toggleWishlist, getProductRegionPricing, formatStoreAmount } =
    useStore();
  const [hovered, setHovered] = useState(false);
  const [mobileRevealed, setMobileRevealed] = useState(false);

  const primaryImage = product.images[0] || '';
  const secondaryImage = product.images[1] || primaryImage;
  const pricing = getProductRegionPricing(product);
  const effectivePrice = pricing.effectivePrice;
  const regularPrice = pricing.regularPrice;
  const hasDiscount = pricing.hasDiscount;
  const saved = isWishlisted(product.id);

  const isMinimalHover = variant === 'minimal-hover';

  return (
    <motion.article
      initial={{ opacity: 0.01, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.42,
        delay: Math.min((index % 8) * 0.045, 0.28),
        ease: [0.16, 1, 0.3, 1],
      }}
      onClick={() => navigate(`/product/${product.slug}`)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setHovered(false);
        }
      }}
      className="group flex flex-col cursor-pointer"
    >
      <div className={`relative aspect-[3/4] bg-[#F4F4F4] overflow-hidden ${joined ? 'mb-0' : 'mb-3'}`}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/product/${product.slug}`);
          }}
          aria-label={`View ${product.name}`}
          className="block w-full h-full text-left focus-visible:outline-2 focus-visible:outline-neutral-950"
        >
          {/* Base Image */}
          <ResilientImage
            src={primaryImage}
            alt={product.name}
            fallbackLabel={product.name}
            className={`w-full h-full object-cover transition-transform duration-700 ease-out ${
              hovered ? 'scale-[1.045]' : 'scale-100'
            }`}
          />
          {/* Smooth Secondary Image Crossfade */}
          {secondaryImage && secondaryImage !== primaryImage && (
            <img
              src={secondaryImage}
              alt=""
              aria-hidden="true"
              className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out ${
                hovered ? 'opacity-100 scale-[1.045]' : 'opacity-0 scale-100'
              }`}
            />
          )}
        </button>

        {/* Wishlist Action */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void toggleWishlist(product);
          }}
          aria-label={
            saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`
          }
          className={`absolute top-3 right-3 p-2 min-w-[36px] min-h-[36px] flex items-center justify-center transition-all duration-200 bg-white/90 backdrop-blur-xs hover:bg-white ${
            saved
              ? 'text-neutral-950 opacity-100'
              : 'text-neutral-700 opacity-0 group-hover:opacity-100 focus:opacity-100'
          }`}
        >
          <Heart
            className={`w-4 h-4 transition-transform duration-200 ${
              saved ? 'scale-110 fill-neutral-950' : ''
            }`}
            strokeWidth={1.5}
          />
        </button>

        {product.stock <= 0 && (
          <div className="absolute top-3 left-3 bg-white/92 px-2.5 py-1 text-[10px] tracking-[0.16em] uppercase text-neutral-700">
            Out of Stock
          </div>
        )}

        {/* Image-First Desktop Hover Reveal Overlay (Shop All Mode) */}
        {isMinimalHover && (
          <AnimatePresence>
            {hovered && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="hidden lg:block absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/88 via-black/68 to-transparent pt-10 pb-4 px-4 text-white pointer-events-none"
              >
                <motion.p
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.26, delay: 0.03 }}
                  className="text-[10px] tracking-[0.2em] uppercase text-neutral-300 mb-0.5"
                >
                  {product.category} · {product.subcategory}
                </motion.p>
                <div className="flex items-end justify-between gap-2">
                  <motion.h3
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.04 }}
                    className="font-sans text-sm font-medium text-white truncate"
                  >
                    {product.name}
                  </motion.h3>
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.06 }}
                    className="text-right shrink-0 tabular-nums text-xs"
                  >
                    <span className="font-medium text-white">{formatStoreAmount(effectivePrice)}</span>
                    {hasDiscount && (
                      <span className="text-neutral-300 line-through ml-1.5">
                        {formatStoreAmount(regularPrice)}
                      </span>
                    )}
                  </motion.div>
                </div>
                {product.colorHexes.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.25, delay: 0.08 }}
                    className="flex items-center gap-1.5 mt-2"
                    aria-label="Available colours"
                  >
                    {product.colorHexes.map((hex, i) => (
                      <span
                        key={`${product.id}-hov-color-${i}`}
                        title={product.colorNames[i] || ''}
                        className="w-2.5 h-2.5 rounded-full border border-white/50 inline-block"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <span className="text-[10px] tracking-[0.14em] uppercase text-neutral-300 ml-1">
                      {product.colorNames.join(' / ')}
                    </span>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {/* Touch-friendly minimal reveal trigger for mobile in minimal-hover mode */}
        {isMinimalHover && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMobileRevealed((v) => !v);
            }}
            aria-label={`Toggle details for ${product.name}`}
            className="lg:hidden absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-white/90 text-neutral-950 text-[10px] tracking-[0.16em] uppercase"
          >
            {mobileRevealed ? 'Hide' : formatStoreAmount(effectivePrice)}
          </button>
        )}
      </div>

      {/* Caption: on minimal-hover mode, mobile shows clean caption (always readable or expandable); standard mode always shows caption */}
      {isMinimalHover ? (
        <div className={joined ? 'lg:hidden px-3 pt-3' : 'lg:hidden'}>
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/product/${product.slug}`);
              }}
              className="text-left min-w-0 flex-1"
            >
              <h3 className="font-sans text-[13px] font-medium text-neutral-950 truncate">
                {product.name}
              </h3>
            </button>
            <span className="text-[13px] font-medium tabular-nums shrink-0 text-neutral-950">
              {formatStoreAmount(effectivePrice)}
            </span>
          </div>
          {mobileRevealed && product.colorHexes.length > 0 && (
            <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-neutral-500">
              {product.colorHexes.map((hex, i) => (
                <span
                  key={`${product.id}-mob-color-${i}`}
                  className="w-2.5 h-2.5 rounded-full border border-neutral-300 inline-block"
                  style={{ backgroundColor: hex }}
                />
              ))}
              <span className="ml-1 truncate">{product.colorNames.join(', ')}</span>
            </div>
          )}
        </div>
      ) : (
        <div className={joined ? 'px-3 pt-3' : undefined}>
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/product/${product.slug}`);
              }}
              className="text-left min-w-0 flex-1"
            >
              <h3 className="font-sans text-[13px] sm:text-sm font-medium text-neutral-950 truncate group-hover:underline underline-offset-4">
                {product.name}
              </h3>
              <div className="flex items-center gap-2 mt-1 text-xs text-neutral-500">
                <span className="capitalize">{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.subcategory}</span>
                {product.newArrival && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-neutral-800">New</span>
                  </>
                )}
              </div>
            </button>

            <div className="text-right shrink-0 tabular-nums text-[13px] sm:text-sm">
              {hasDiscount ? (
                <div className="flex flex-col items-end">
                  <span className="font-medium text-neutral-950">{formatStoreAmount(effectivePrice)}</span>
                  <span className="text-xs text-neutral-400 line-through">
                    {formatStoreAmount(regularPrice)}
                  </span>
                </div>
              ) : (
                <span className="font-medium text-neutral-950">{formatStoreAmount(effectivePrice)}</span>
              )}
            </div>
          </div>

          {product.colorHexes.length > 0 && (
            <div className="flex items-center gap-1.5 mt-2" aria-label="Available colours">
              {product.colorHexes.map((hex, i) => (
                <span
                  key={`${product.id}-color-${i}`}
                  title={product.colorNames[i] || ''}
                  className="w-2.5 h-2.5 rounded-full border border-neutral-300 inline-block"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </motion.article>
  );
}
