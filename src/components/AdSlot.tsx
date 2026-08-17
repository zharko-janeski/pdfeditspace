import { useEffect, useRef, useState } from 'react';
import { COOKIE_CONSENT_EVENT, hasAdsConsent } from '../lib/cookieConsent';
import { initAdSense, pushAdSlot } from '../lib/adsense';

const ADSENSE_CLIENT = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;
const ADSENSE_SLOT = import.meta.env.VITE_ADSENSE_SLOT as string | undefined;

export function AdSlot() {
  const pushedRef = useRef(false);
  const [adsAllowed, setAdsAllowed] = useState(hasAdsConsent);

  useEffect(() => {
    const sync = () => setAdsAllowed(hasAdsConsent());
    sync();
    window.addEventListener(COOKIE_CONSENT_EVENT, sync);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!ADSENSE_CLIENT || !ADSENSE_SLOT || !adsAllowed) return;
    initAdSense(ADSENSE_CLIENT);
    if (pushedRef.current) return;
    pushedRef.current = true;
    pushAdSlot();
  }, [adsAllowed]);

  const configured = Boolean(ADSENSE_CLIENT && ADSENSE_SLOT);

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-[#86868B]">Ad</p>
      <div className="flex-1 min-h-0 rounded-xl border border-[#D2D2D7] bg-[#F5F5F7] overflow-hidden flex items-center justify-center">
        {configured && adsAllowed ? (
          <ins
            className="adsbygoogle block w-full h-full"
            style={{ display: 'block' }}
            data-ad-client={ADSENSE_CLIENT}
            data-ad-slot={ADSENSE_SLOT}
            data-ad-format="rectangle"
          />
        ) : (
          <p className="px-3 text-center text-[10px] leading-snug text-[#86868B]">
            {configured ? 'Accept cookies to show ads.' : 'Ad'}
          </p>
        )}
      </div>
    </div>
  );
}
