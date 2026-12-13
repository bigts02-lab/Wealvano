import { useStore } from '../context/StoreContext';

export function ConsentBanner() {
  const { consent, setConsentChoice, route, navigate } = useStore();

  if (consent !== 'pending' || route.startsWith('/admin')) return null;

  return (
    <aside
      aria-label="Analytics and Cookie Preferences"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-40 bg-neutral-950/95 backdrop-blur-sm text-white border border-white/15 p-4 shadow-2xl"
    >
      <p className="text-[10px] tracking-[0.22em] uppercase text-neutral-400 mb-1.5">
        Privacy Preferences
      </p>
      <p className="text-xs text-neutral-200 leading-relaxed mb-4">
        WEALVANO uses essential storage for your shopping bag and optional storefront analytics to improve collections and sizing.{' '}
        <button
          type="button"
          onClick={() => navigate('/privacy')}
          className="underline underline-offset-4 text-white hover:text-neutral-300"
        >
          Privacy Policy
        </button>
      </p>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setConsentChoice('accepted')}
          className="px-4 py-2 bg-white text-neutral-950 text-[11px] font-medium tracking-[0.18em] uppercase hover:bg-neutral-200 transition-colors"
        >
          Accept Analytics
        </button>
        <button
          type="button"
          onClick={() => setConsentChoice('declined')}
          className="px-4 py-2 border border-white/25 text-neutral-200 text-[11px] tracking-[0.16em] uppercase hover:border-white hover:text-white transition-colors"
        >
          Essential Only
        </button>
      </div>
    </aside>
  );
}
