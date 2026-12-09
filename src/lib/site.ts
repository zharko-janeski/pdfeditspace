/** Canonical site origin. Set VITE_SITE_URL when the domain is live. */
function readSiteUrl(): string {
  const fromVite =
    typeof import.meta !== 'undefined'
      ? (import.meta.env?.VITE_SITE_URL as string | undefined)
      : undefined;
  const fromProcess =
    typeof process !== 'undefined' ? process.env?.VITE_SITE_URL : undefined;
  return (fromVite || fromProcess || 'https://pdfeditspace.com').replace(/\/+$/, '');
}

export const SITE_URL = readSiteUrl();

export const SITE_NAME = 'PDF EditSpace';
export const SITE_TAGLINE = 'Online Editor & Converter';
export const DEFAULT_DESCRIPTION =
  'Edit, merge, split and rotate PDFs in your browser, and convert between PDF and Word. Files are processed on your device.';
