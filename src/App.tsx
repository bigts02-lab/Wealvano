/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import { StoreProvider, useStore } from './context/StoreContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { BrandMark } from './components/BrandMark';
import { SearchOverlay } from './components/SearchOverlay';
import { CartDrawer } from './components/CartDrawer';
import { ConsentBanner } from './components/ConsentBanner';
import { RegionSwitchBanner } from './components/RegionSwitchBanner';
import { Footer } from './components/Footer';
import { StoreScrollEffects } from './components/StoreScrollEffects';
import { HomePage } from './pages/HomePage';

const ShopPage = lazy(() => import('./pages/ShopPage').then((m) => ({ default: m.ShopPage })));
const CollectionsPage = lazy(() =>
  import('./pages/CollectionsPage').then((m) => ({ default: m.CollectionsPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const WholesalePage = lazy(() =>
  import('./pages/WholesalePage').then((m) => ({ default: m.WholesalePage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutAndInfoPages').then((m) => ({ default: m.AboutPage }))
);
const CustomerInfoPage = lazy(() =>
  import('./pages/AboutAndInfoPages').then((m) => ({ default: m.CustomerInfoPage }))
);
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

function RouteLoadingFallback() {
  const { activeStoreName } = useStore();
  return (
    <div className="min-h-[60vh] bg-white text-neutral-500 flex items-center justify-center pt-20">
      <p className="text-[11px] tracking-[0.24em] uppercase">Loading {activeStoreName}...</p>
    </div>
  );
}

function PageLoadingOverlay({ active }: { active: boolean }) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          role="status"
          aria-live="polite"
          aria-label="Loading page"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.24, ease: 'easeOut' } }}
          className="fixed inset-0 z-[90] bg-white text-neutral-950 flex flex-col items-center justify-center px-6"
        >
          <div className="flex flex-col items-center gap-5">
            <BrandMark showEmblem />
            <div className="w-36 h-[1px] bg-neutral-200 overflow-hidden relative">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '200%' }}
                transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
                className="w-1/2 h-full bg-neutral-950"
              />
            </div>
            <p className="text-[10px] tracking-[0.28em] uppercase text-neutral-500">
              Loading Page
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function StorefrontShell() {
  const { route, toast, consent, loadingCatalog, isAdmin } = useStore();
  const pathname = route.split('?')[0];
  const isAdminWorkspace = pathname === '/admin' && isAdmin;
  const [navigating, setNavigating] = useState(true);

  useEffect(() => {
    setNavigating(true);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setNavigating(false), reduced ? 160 : 340);
    return () => window.clearTimeout(timer);
  }, [route]);

  const handleButtonSelectFlash = (e: React.MouseEvent<HTMLDivElement>) => {
    const btn = (e.target as HTMLElement | null)?.closest('button, [role="button"]') as HTMLElement | null;
    if (!btn || btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') {
      return;
    }
    btn.classList.remove('btn-selected-flash');
    void btn.offsetWidth;
    btn.classList.add('btn-selected-flash');
    window.setTimeout(() => {
      btn.classList.remove('btn-selected-flash');
    }, 380);
  };

  const showPageLoader = loadingCatalog || navigating;

  const renderPage = () => {
    if (pathname === '/' || pathname === '') return <HomePage />;
    if (pathname === '/shop') return <ShopPage />;
    if (pathname === '/collections') return <CollectionsPage />;
    if (pathname.startsWith('/product/')) {
      const slug = decodeURIComponent(pathname.slice('/product/'.length));
      return <ProductDetailPage slugOrId={slug} />;
    }
    if (pathname === '/checkout') return <CheckoutPage />;
    if (pathname === '/wholesale') return <WholesalePage />;
    if (pathname === '/about') return <AboutPage />;
    if (pathname === '/contact') return <CustomerInfoPage section="contact" />;
    if (pathname === '/faq') return <CustomerInfoPage section="faq" />;
    if (pathname === '/shipping') return <CustomerInfoPage section="shipping" />;
    if (pathname === '/returns') return <CustomerInfoPage section="returns" />;
    if (pathname === '/terms') return <CustomerInfoPage section="terms" />;
    if (pathname === '/privacy') return <CustomerInfoPage section="privacy" />;
    if (pathname === '/account') return <AccountPage />;
    if (pathname === '/admin') return <AdminDashboardPage />;
    return <HomePage />;
  };

  return (
    <div
      onClickCapture={handleButtonSelectFlash}
      className="min-h-screen flex flex-col bg-white text-neutral-950 overflow-x-clip"
    >
      <PageLoadingOverlay active={showPageLoader} />
      <StoreScrollEffects
        isAdminRoute={pathname === '/admin'}
        consentPending={consent === 'pending'}
      />
      {!isAdminWorkspace && <Header />}
      {!isAdminWorkspace && <SearchOverlay />}
      {!isAdminWorkspace && <CartDrawer />}
      <main className="flex-1">
        <Suspense fallback={<RouteLoadingFallback />}>{renderPage()}</Suspense>
      </main>
      {!isAdminWorkspace && <Footer />}
      {!isAdminWorkspace && <RegionSwitchBanner />}
      {!isAdminWorkspace && <ConsentBanner />}

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
            className="fixed bottom-5 left-5 right-5 sm:right-auto sm:left-6 z-[60] bg-neutral-950 text-white border border-white/15 px-5 py-3 text-xs tracking-[0.16em] uppercase shadow-2xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <StoreProvider>
          <StorefrontShell />
        </StoreProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
