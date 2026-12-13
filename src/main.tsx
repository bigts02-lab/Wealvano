import { createRoot } from 'react-dom/client';
import './index.css';

declare global {
  interface Window {
    __WEALVANO_MOUNTED__?: boolean;
  }
}

function renderMountError(rootEl: HTMLElement, err: unknown) {
  console.error('WEALVANO mount error:', err);
  const msg = err instanceof Error ? err.message : 'Unable to start storefront.';
  const safeMsg = msg
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  rootEl.innerHTML =
    '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,sans-serif;background:#0a0a0a;color:#fafafa;text-align:center">' +
    '<div style="max-width:440px;width:100%;border:1px solid #262626;padding:32px;background:#111">' +
    '<p style="letter-spacing:0.24em;font-size:12px;text-transform:uppercase;color:#a3a3a3;margin-bottom:12px">WEALVANO CLOTHING</p>' +
    '<h1 style="font-family:Georgia,serif;font-size:24px;font-weight:400;margin-bottom:12px">Unable to start storefront</h1>' +
    `<p style="font-size:13px;color:#d4d4d4;margin-bottom:20px;line-height:1.6">${safeMsg}</p>` +
    '<button type="button" onclick="window.location.reload()" style="padding:12px 24px;background:#fff;color:#0a0a0a;border:0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;cursor:pointer">Reload Page</button>' +
    '</div></div>';
}

const rootEl = document.getElementById('root');
if (rootEl) {
  import('./App.tsx')
    .then(({ default: App }) => {
      window.__WEALVANO_MOUNTED__ = true;
      createRoot(rootEl).render(<App />);
    })
    .catch((err) => {
      renderMountError(rootEl, err);
    });
}
