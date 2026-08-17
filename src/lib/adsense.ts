declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

let scriptLoaded = false;

export function initAdSense(clientId: string) {
  if (scriptLoaded || !clientId || typeof window === 'undefined') return;
  if (document.querySelector(`script[data-adsense-client="${clientId}"]`)) {
    scriptLoaded = true;
    return;
  }

  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientId}`;
  script.dataset.adsenseClient = clientId;
  document.head.appendChild(script);
  scriptLoaded = true;
}

export function pushAdSlot() {
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch {
    // AdSense not ready yet
  }
}
