import { useEffect, useState } from 'react';
import { Menu, Search, Shield, ShoppingBag, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { BrandMark } from './BrandMark';
import { SocialLinksBar } from './SocialLinksBar';
import { StoreRegionPicker } from './StoreRegionPicker';

export function Header() {
  const {
    route,
    navigate,
    cartCount,
    setCartDrawerOpen,
    setSearchOpen,
    user,
    isAdmin,
    siteSettings,
    activeStoreName,
  } = useStore();
  const headerBrandLabel = siteSettings.applyStoreNameToHeader !== false ? activeStoreName : 'WEALVANO';

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collectionsHover, setCollectionsHover] = useState(false);

  const isHeroRoute = route === '/';
  const isTransparent = isHeroRoute && !scrolled && !collectionsHover;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setCollectionsHover(false);
  }, [route]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const navItems = [
    { label: 'HOME', to: '/' },
    { label: 'SHOP', to: '/shop' },
    { label: 'COLLECTIONS', to: '/collections', hasDropdown: true },
    { label: 'WOMEN', to: '/shop?category=women' },
    { label: 'MEN', to: '/shop?category=men' },
    { label: 'HERITAGE', to: '/about' },
  ];

  return (
    <>
      <header
        onMouseLeave={() => setCollectionsHover(false)}
        className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
          isTransparent
            ? 'bg-gradient-to-b from-black/55 via-black/25 to-transparent text-white border-b border-white/10'
            : 'bg-white/98 text-neutral-950 border-b border-neutral-200'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Persistent Menu Trigger + Desktop Links */}
          <div className="flex items-center gap-3 lg:gap-4 xl:gap-5 lg:flex-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                setCollectionsHover(false);
                setMobileMenuOpen((v) => !v);
              }}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="p-2 -ml-2 min-w-[44px] min-h-[44px] flex items-center justify-center gap-2 shrink-0 opacity-90 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" strokeWidth={1.5} />
              ) : (
                <Menu className="w-5 h-5" strokeWidth={1.5} />
              )}
              <span className="hidden xl:inline text-[10px] font-medium tracking-[0.18em] uppercase">
                Menu
              </span>
            </button>

          {/* Desktop Left: Concise Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6 flex-1 min-w-0">
            {navItems.map((item) => {
              const active =
                item.to === '/'
                  ? route === '/'
                  : route.startsWith(item.to.split('?')[0]) &&
                    (!item.to.includes('?') || route === item.to);
              return (
                <div
                  key={item.label}
                  onMouseEnter={() => {
                    if (item.hasDropdown) setCollectionsHover(true);
                    else setCollectionsHover(false);
                  }}
                  className="relative py-2"
                >
                  <button
                    type="button"
                    onClick={() => navigate(item.to)}
                    className={`text-[11px] font-medium tracking-[0.18em] whitespace-nowrap shrink-0 transition-opacity relative pb-0.5 ${
                      active ? 'opacity-100' : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    {item.label}
                    <span
                      className={`block h-[1px] bg-current transition-transform duration-200 origin-left ${
                        active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </nav>
          </div>

          {/* Center: Store Wordmark & Emblem */}
          <div className="flex items-center justify-center shrink-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label={`${headerBrandLabel} Home`}
              className="py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
            >
              <BrandMark inverted={isTransparent} showEmblem isHeader />
            </button>
          </div>

          {/* Right: Search, Account, Shopping Bag */}
          <div className="flex items-center justify-end gap-1 sm:gap-3 lg:flex-1">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open product search"
              className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center opacity-90 hover:opacity-100 transition-opacity"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                aria-label="Open Admin Dashboard"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-current/25 text-[10px] tracking-[0.18em] uppercase opacity-90 hover:opacity-100 transition-opacity"
              >
                <Shield className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/account')}
              aria-label={user ? 'Open customer account' : 'Sign in or open account'}
              className="hidden sm:flex p-2 min-w-[40px] min-h-[40px] items-center justify-center opacity-90 hover:opacity-100 transition-opacity"
            >
              <User className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Open shopping bag (${cartCount} items)`}
              className="p-2 -mr-2 sm:mr-0 min-w-[44px] min-h-[44px] flex items-center justify-center gap-1.5 opacity-90 hover:opacity-100 transition-opacity"
            >
              <ShoppingBag className="w-[18px] h-[18px]" strokeWidth={1.5} />
              <span className="text-[11px] font-medium tabular-nums tracking-wider">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Desktop Collections Dropdown */}
        <AnimatePresence>
          {collectionsHover && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="hidden lg:block bg-white text-neutral-950 border-t border-neutral-200 shadow-lg"
            >
              <div className="max-w-[1440px] mx-auto px-8 py-8 grid grid-cols-5 gap-8">
                <div>
                  <p className="text-[11px] tracking-[0.2em] uppercase text-neutral-500 mb-3">
                    Collections
                  </p>
                  <ul className="space-y-2.5 text-sm">
                    <li>
                      <button
                        type="button"
                        onClick={() => navigate('/collections')}
                        className="hover:underline underline-offset-4"
                      >
                        Editorial Collection 01
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => navigate('/shop?category=new')}
                        className="hover:underline underline-offset-4"
                      >
                        New Arrivals
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => navigate('/shop?category=sale')}
                        className="hover:underline underline-offset-4"
                      >
                        Seasonal Sale
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => navigate('/wholesale')}
                        className="hover:underline underline-offset-4"
                      >
                        Wholesale Enquiries
                      </button>
                    </li>
                  </ul>
                </div>

                {[
                  { title: 'Women', desc: 'Everyday tailoring & occasionwear', to: '/shop?category=women' },
                  { title: 'Men', desc: 'Tailored coats & everyday essentials', to: '/shop?category=men' },
                  { title: 'Girls', desc: 'Everyday moments & special outings', to: '/shop?category=girls' },
                  { title: 'Boys', desc: 'Structured layering & daily comfort', to: '/shop?category=boys' },
                ].map((col) => (
                  <button
                    key={col.title}
                    type="button"
                    onClick={() => navigate(col.to)}
                    className="text-left group p-3 -m-3 hover:bg-neutral-50 transition-colors"
                  >
                    <p className="font-editorial text-xl text-neutral-950 group-hover:underline underline-offset-4">
                      {col.title}
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">{col.desc}</p>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Persistent Slide-Out Navigation Drawer (PC & Mobile) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-[65]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            />
            <motion.nav
              aria-label="Store navigation menu"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              className="fixed top-0 left-0 bottom-0 w-[85vw] max-w-sm bg-white text-neutral-950 flex flex-col justify-between p-6 overflow-y-auto shadow-2xl"
            >
              <div>
                <div className="flex items-center justify-between pb-6 border-b border-neutral-200">
                  <BrandMark showEmblem isHeader />
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="p-2 -mr-2 min-w-[44px] min-h-[44px] flex items-center justify-center"
                  >
                    <X className="w-5 h-5" strokeWidth={1.5} />
                  </button>
                </div>

                <div className="py-6 space-y-1">
                  {[
                    { label: 'Home', to: '/' },
                    { label: 'Shop All', to: '/shop' },
                    { label: 'Collections', to: '/collections' },
                    { label: 'Women', to: '/shop?category=women' },
                    { label: 'Men', to: '/shop?category=men' },
                    { label: 'Girls', to: '/shop?category=girls' },
                    { label: 'Boys', to: '/shop?category=boys' },
                    { label: 'New Arrivals', to: '/shop?category=new' },
                    { label: 'Heritage', to: '/about' },
                    { label: 'Wholesale', to: '/wholesale' },
                  ].map((link) => (
                    <button
                      key={link.label}
                      type="button"
                      onClick={() => navigate(link.to)}
                      className="w-full text-left py-3 text-base font-editorial tracking-wide border-b border-neutral-100 hover:pl-2 transition-all"
                    >
                      {link.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-6 border-t border-neutral-200 space-y-3">
                <button
                  type="button"
                  onClick={() => navigate('/account')}
                  className="w-full py-3 px-4 border border-neutral-950 text-xs tracking-[0.18em] uppercase text-center"
                >
                  {user ? 'My Account' : 'Account / Sign In'}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate('/admin')}
                    className="w-full py-3 px-4 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase text-center"
                  >
                    Admin Dashboard
                  </button>
                )}
                <div className="pt-3 border-t border-neutral-100 space-y-2">
                  <p className="text-[10px] tracking-[0.2em] uppercase text-neutral-400">
                    Store & Currency
                  </p>
                  <StoreRegionPicker variant="light" compact className="w-full" />
                </div>
                <div className="pt-3 border-t border-neutral-100">
                  <p className="text-[10px] tracking-[0.2em] uppercase text-neutral-400 mb-2">
                    Follow {headerBrandLabel}
                  </p>
                  <SocialLinksBar variant="light" compact />
                </div>
              </div>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
