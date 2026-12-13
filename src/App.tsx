/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { lazy, Suspense } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import { StoreProvider, useStore } from './context/StoreContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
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

function StorefrontShell() {
  const { route, toast, consent } = useStore();
  const pathname = route.split('?')[0];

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
    <div className="min-h-screen flex flex-col bg-white text-neutral-950">
      <StoreScrollEffects
        isAdminRoute={pathname === '/admin'}
        consentPending={consent === 'pending'}
      />
      <Header />
      <SearchOverlay />
      <CartDrawer />
      <main className="flex-1">
        <Suspense fallback={<RouteLoadingFallback />}>{renderPage()}</Suspense>
      </main>
      <Footer />
      <RegionSwitchBanner />
      <ConsentBanner />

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
