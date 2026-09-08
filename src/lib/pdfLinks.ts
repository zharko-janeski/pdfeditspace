export interface LinkRegion {
  url: string;
  /** PDF user space, origin bottom-left. */
  left: number;
  bottom: number;
  right: number;
  top: number;
}

function normalizeUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (/^(https?|mailto|tel):/i.test(url)) return url;
  if (/^www\./i.test(url)) return `https://${url}`;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url)) return `mailto:${url}`;
  return null;
}

/**
 * Read clickable link annotations so URLs survive the conversion instead of
 * flattening into plain text.
 */
export async function extractPageLinks(page: any): Promise<LinkRegion[]> {
  try {
    const annotations = await page.getAnnotations();
    const regions: LinkRegion[] = [];

    for (const annotation of annotations) {
      if (annotation?.subtype !== 'Link') continue;

      const raw = annotation.url || annotation.unsafeUrl;
      if (typeof raw !== 'string') continue;

      const url = normalizeUrl(raw);
      if (!url) continue;

      const rect = annotation.rect;
      if (!Array.isArray(rect) || rect.length < 4) continue;

      regions.push({
        url,
        left: Math.min(rect[0], rect[2]),
        right: Math.max(rect[0], rect[2]),
        bottom: Math.min(rect[1], rect[3]),
        top: Math.max(rect[1], rect[3]),
      });
    }

    return regions;
  } catch (error) {
    console.warn('Could not read link annotations from this page:', error);
    return [];
  }
}

/** The link covering a piece of text, matched on the text's centre point. */
export function findLinkAt(links: LinkRegion[], x: number, y: number): string | undefined {
  const hit = links.find(
    link => x >= link.left && x <= link.right && y >= link.bottom && y <= link.top,
  );
  return hit?.url;
}
