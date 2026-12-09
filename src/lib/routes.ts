import { INFO_PAGES, pathToInfoPage, type InfoPageId } from '../components/InfoPages';
import {
  BLOG_INDEX_PATH,
  getSeoPageByPath,
  isBlogPost,
  listIndexablePaths,
  type CtaAction,
  type SeoPage,
} from '../content/seoPages';
import { faqJsonLd, homeMeta, notFoundMeta, type PageMeta } from './seo';
import { SITE_NAME } from './site';

export type AppRoute =
  | { kind: 'home' }
  | { kind: 'info'; id: InfoPageId }
  | { kind: 'seo'; page: SeoPage }
  | { kind: 'blog-index' }
  | { kind: 'not-found' };

export function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

export function resolveRoute(pathname: string): AppRoute {
  const path = normalizePath(pathname);
  if (path === '/') return { kind: 'home' };

  const infoId = pathToInfoPage(path);
  if (infoId) return { kind: 'info', id: infoId };

  if (path === BLOG_INDEX_PATH) return { kind: 'blog-index' };

  const seo = getSeoPageByPath(path);
  if (seo) return { kind: 'seo', page: seo };

  return { kind: 'not-found' };
}

export function metaForRoute(route: AppRoute): PageMeta {
  if (route.kind === 'home') return homeMeta();
  if (route.kind === 'not-found') return notFoundMeta();

  if (route.kind === 'info') {
    const info = INFO_PAGES.find((p) => p.id === route.id)!;
    const descriptions: Record<InfoPageId, string> = {
      usage:
        'How to edit PDFs, merge, split, rotate, and convert between PDF and Word in PDF EditSpace.',
      terms: 'Terms of Use for the PDF EditSpace website and browser-based PDF tools.',
      privacy:
        'Privacy Policy for PDF EditSpace: local document processing, cookies, analytics, and ads.',
    };
    return {
      path: info.path,
      title: `${info.title} · ${SITE_NAME}`,
      description: descriptions[route.id],
    };
  }

  if (route.kind === 'blog-index') {
    const blog = getSeoPageByPath(BLOG_INDEX_PATH);
    return {
      path: BLOG_INDEX_PATH,
      title: blog?.title ?? `Blog · ${SITE_NAME}`,
      description:
        blog?.description ??
        'Practical how-tos for editing, merging, splitting, and converting PDFs in your browser.',
    };
  }

  const page = route.page;
  const jsonLd: Record<string, unknown>[] = [];
  if (page.faqs?.length) jsonLd.push(faqJsonLd(page.faqs));
  if (isBlogPost(page) && page.publishedAt) {
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: page.h1,
      datePublished: page.publishedAt,
      author: { '@type': 'Organization', name: SITE_NAME },
      description: page.description,
      mainEntityOfPage: page.path,
    });
  }

  return {
    path: page.path,
    title: page.title,
    description: page.description,
    type: isBlogPost(page) ? 'article' : 'website',
    jsonLd: jsonLd.length ? jsonLd : undefined,
  };
}

export function listPrerenderPaths(): string[] {
  const info = INFO_PAGES.map((p) => p.path);
  return ['/', ...info, ...listIndexablePaths()];
}

export function parseToolQuery(search: string): CtaAction | null {
  const params = new URLSearchParams(search);
  const tool = params.get('tool');
  const allowed: CtaAction[] = [
    'edit',
    'merge',
    'split',
    'rotate',
    'pdf-to-word',
    'word-to-pdf',
  ];
  if (tool && (allowed as string[]).includes(tool)) return tool as CtaAction;
  return null;
}
