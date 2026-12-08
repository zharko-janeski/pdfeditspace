export type CookieConsentChoice = 'all' | 'necessary';

const STORAGE_KEY = 'pdfeditspace-cookie-consent';
export const COOKIE_CONSENT_EVENT = 'pdfeditspace-cookie-consent';

export function getCookieConsent(): CookieConsentChoice | null {
  if (typeof window === 'undefined') return null;
  const value = localStorage.getItem(STORAGE_KEY);
  return value === 'all' || value === 'necessary' ? value : null;
}

export function setCookieConsent(choice: CookieConsentChoice) {
  localStorage.setItem(STORAGE_KEY, choice);
  window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
}

export function hasAnalyticsConsent(): boolean {
  return getCookieConsent() === 'all';
}

export function hasAdsConsent(): boolean {
  return getCookieConsent() === 'all';
}
