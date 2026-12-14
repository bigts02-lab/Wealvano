import { useStore } from '../context/StoreContext';

export function ConsentBanner() {
  const { consent, setConsentChoice, route, navigate, activeStoreName } = useStore();

  if (consent !== 'pending' || route.startsWith('/admin')) return null;

  return (
    <aside
      aria-label="Analytics and Cookie Preferences"
      className="fixed bottom-0 inset-x-0 z-30 bg-neutral-950/96 backdrop-blur-sm text-white border-t border-white/15 px-4 sm:px-8 py-3 shadow-2xl"
    >
      <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-neutral-200 leading-relaxed">
          <span className="text-[10px] tracking-[0.2em] uppercase text-neutral-400 mr-2">
            Privacy:
          </span>
          {activeStoreName} uses essential storage for your shopping bag and optional analytics to improve collections.{' '}
          <button
            type="button"
            onClick={() => navigate('/privacy')}
            className="underline underline-offset-4 text-white hover:text-neutral-300"
          >
            Privacy Policy
          </button>
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setConsentChoice('accepted')}
            className="px-4 py-2 bg-white text-neutral-950 text-[10px] font-medium tracking-[0.18em] uppercase hover:bg-neutral-200 transition-colors whitespace-nowrap"
          >
            Accept Analytics
          </button>
          <button
            type="button"
            onClick={() => setConsentChoice('declined')}
            className="px-3.5 py-2 border border-white/25 text-neutral-200 text-[10px] tracking-[0.16em] uppercase hover:border-white hover:text-white transition-colors whitespace-nowrap"
          >
            Essential Only
          </button>
        </div>
      </div>
    </aside>
  );
}
