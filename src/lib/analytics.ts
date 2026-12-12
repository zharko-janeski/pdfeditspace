declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let initialized = false;

/**
 * Official gtag pattern: push `arguments` (not a rest-param array).
 * Pushing a normal Array can load gtag/js but never send collect hits.
 */
export function initGoogleAnalytics(measurementId: string) {
  if (initialized || !measurementId || typeof window === 'undefined') return;
  initialized = true;

  window.dataLayer = window.dataLayer || [];
  // Must be a classic function so `arguments` is the GA command object.
  function gtag(..._args: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  }
  window.gtag = gtag;

  gtag('js', new Date());
  gtag('config', measurementId);

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
  document.head.appendChild(script);
}

export function trackPageView(path: string, title?: string) {
  const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID;
  if (!measurementId || !window.gtag) return;
  window.gtag('config', measurementId, {
    page_path: path,
    page_title: title,
  });
}
