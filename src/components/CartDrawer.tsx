import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from './ResilientImage';

export function CartDrawer() {
  const {
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQty,
    removeFromCart,
    navigate,
    siteSettings,
    resolveCartItemPrice,
    convertGbpToStore,
    formatStoreAmount,
  } = useStore();

  const subtotal = cart.reduce(
    (sum, item) => sum + resolveCartItemPrice(item) * item.quantity,
    0
  );
  const threshold = convertGbpToStore(siteSettings.freeShippingThreshold || 250);
  const remainingForFree = Math.max(0, threshold - subtotal);

  return (
    <AnimatePresence>
      {cartDrawerOpen && (
        <div className="fixed inset-0 z-50">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCartDrawerOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />

          <motion.aside
            role="dialog"
            aria-label="Shopping Bag"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-0 right-0 bottom-0 w-full max-w-md bg-white text-neutral-950 flex flex-col shadow-2xl"
          >
            <div className="px-6 py-5 border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-4 h-4" strokeWidth={1.5} />
                <h2 className="font-editorial text-xl tracking-wide">Shopping Bag</h2>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Close shopping bag"
                className="p-2 -mr-2 min-w-[40px] min-h-[40px] flex items-center justify-center hover:opacity-70"
              >
                <X className="w-5 h-5" strokeWidth={1.5} />
              </button>
            </div>

            {cart.length > 0 && (
              <div className="px-6 py-3 bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-700">
                {remainingForFree === 0
                  ? 'Your order qualifies for complimentary standard delivery.'
                  : `Add ${formatStoreAmount(remainingForFree)} more for complimentary standard delivery.`}
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-6">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <ShoppingBag className="w-8 h-8 text-neutral-300 mb-4" strokeWidth={1.25} />
                  <p className="font-editorial text-2xl text-neutral-900 mb-2">
                    Your bag is empty
                  </p>
                  <p className="text-sm text-neutral-500 max-w-xs mb-6">
                    Explore new arrivals and signature silhouettes across Women, Men, Girls, and Boys.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/shop');
                    }}
                    className="px-7 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase hover:bg-neutral-800 transition-colors"
                  >
                    Shop Collection
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-neutral-200">
                  {cart.map((item) => (
                    <li
                      key={`${item.productId}-${item.size}-${item.colorName}`}
                      className="py-5 first:pt-0 flex gap-4"
                    >
                      <div className="w-20 aspect-[3/4] bg-[#F4F4F4] shrink-0 overflow-hidden">
                        <ResilientImage
                          src={item.image}
                          alt={item.name}
                          loading="eager"
                          fallbackLabel={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-neutral-950 leading-snug">
                              {item.name}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                removeFromCart(item.productId, item.size, item.colorName)
                              }
                              aria-label={`Remove ${item.name} from bag`}
                              className="p-1 text-neutral-400 hover:text-neutral-950 transition-colors shrink-0"
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          </div>
                          <p className="text-xs text-neutral-500 mt-1">
                            {item.colorName} <span aria-hidden="true">·</span> Size {item.size}
                          </p>
                        </div>

                        <div className="flex items-center justify-between mt-4">
                          <div className="inline-flex items-center border border-neutral-300">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(item.productId, item.size, item.colorName, -1)
                              }
                              aria-label={`Decrease quantity of ${item.name}`}
                              className="w-8 h-8 flex items-center justify-center hover:bg-neutral-100"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(item.productId, item.size, item.colorName, 1)
                              }
                              aria-label={`Increase quantity of ${item.name}`}
                              className="w-8 h-8 flex items-center justify-center hover:bg-neutral-100"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <p className="text-sm font-medium tabular-nums text-neutral-950">
                            {formatStoreAmount(resolveCartItemPrice(item) * item.quantity)}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-6 border-t border-neutral-200 bg-white space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-neutral-600">Subtotal</span>
                  <span className="font-medium tabular-nums text-neutral-950">
                    {formatStoreAmount(subtotal)}
                  </span>
                </div>
                <p className="text-xs text-neutral-500">
                  Shipping and promotional codes are calculated at checkout.
                </p>
                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/checkout');
                    }}
                    className="w-full py-3.5 bg-neutral-950 text-white text-xs tracking-[0.2em] uppercase hover:bg-neutral-800 transition-colors"
                  >
                    Proceed to Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartDrawerOpen(false)}
                    className="w-full py-3 border border-neutral-300 text-neutral-950 text-xs tracking-[0.18em] uppercase hover:border-neutral-950 transition-colors"
                  >
                    Continue Shopping
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
