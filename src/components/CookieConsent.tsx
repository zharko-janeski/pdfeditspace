import { useEffect, useState } from 'react';
import {
  COOKIE_CONSENT_EVENT,
  getCookieConsent,
  setCookieConsent,
  type CookieConsentChoice,
} from '../lib/cookieConsent';
import { initGoogleAnalytics } from '../lib/analytics';
import { initAdSense } from '../lib/adsense';

const GA_ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;
const ADSENSE_CLIENT = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;

function applyConsent(choice: CookieConsentChoice) {
  setCookieConsent(choice);
  if (choice === 'all') {
    if (GA_ID) initGoogleAnalytics(GA_ID);
    if (ADSENSE_CLIENT) initAdSense(ADSENSE_CLIENT);
  }
}

export function CookieConsent({ onNavigatePrivacy }: { onNavigatePrivacy?: () => void }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const existing = getCookieConsent();
    if (existing === 'all') {
      if (GA_ID) initGoogleAnalytics(GA_ID);
      if (ADSENSE_CLIENT) initAdSense(ADSENSE_CLIENT);
    }
    setVisible(existing === null);
  }, []);

  useEffect(() => {
    const sync = () => setVisible(getCookieConsent() === null);
    window.addEventListener(COOKIE_CONSENT_EVENT, sync);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, sync);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[10000] w-[220px] rounded-lg border border-[#D2D2D7] bg-white p-4 shadow-lg">
      <p className="text-[11px] text-[#424245] leading-snug">
        Cookies for analytics and one ad.
      </p>
      <button
        type="button"
        onClick={onNavigatePrivacy}
        className="mt-1 text-[10px] text-blue-600 hover:underline"
      >
        Privacy
      </button>
      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => applyConsent('all')}
          className="w-full rounded-md bg-[#1D1D1F] py-2 text-[11px] font-medium text-white hover:bg-black"
        >
          Accept all
        </button>
        <button
          type="button"
          onClick={() => applyConsent('necessary')}
          className="w-full rounded-md border border-[#D2D2D7] py-2 text-[11px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
        >
          Necessary only
        </button>
      </div>
    </div>
  );
}
