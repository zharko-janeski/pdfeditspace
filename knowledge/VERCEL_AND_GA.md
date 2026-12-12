# Connecting Vercel ↔ Google Analytics (GA4)

**Why GA (not Vercel Analytics):** Free GA4 is enough to see how many people visit, which pages they open, and Realtime activity. We use **one** analytics system. Skip Vercel Analytics (extra product / noise). Ads stay off until traffic exists (`VITE_ADSENSE_*` empty).

**Live Measurement ID:** `G-9TJBV69ZV8` (PDF EditSpace property)

Related: `knowledge/issues/issue-1001-ga-realtime-no-hits.md` (gtag init bug that blocked hits).

---

## How the pieces connect

```
Visitor on www.pdfeditspace.com
  → clicks Accept all (cookie banner)
  → app reads VITE_GA_MEASUREMENT_ID (baked in at Vercel build)
  → loads gtag.js and sends hits to Google
  → you see users in analytics.google.com (Realtime / reports)
```

Vercel only **hosts** the site and **injects the env var at build time**.  
Google Analytics **stores and shows** the traffic. They are not the same product.

| Piece | Role |
|---|---|
| Vercel Hobby | Deploy static site from GitHub |
| Env `VITE_GA_MEASUREMENT_ID` | Puts `G-…` into the client JS at **build** |
| Cookie consent | GA starts only after **Accept all** |
| `src/lib/analytics.ts` + `CookieConsent.tsx` | Load gtag / send page views |
| GA4 property | Dashboard for visits, pages, events |

---

## Steps we used (connect)

### 1. Create GA4

1. [analytics.google.com](https://analytics.google.com) → create property (e.g. **PDF EditSpace**).
2. Add a **Web** data stream → URL `https://www.pdfeditspace.com`.
3. Copy **Measurement ID** (`G-…`).

### 2. Add the ID on Vercel

1. Vercel → project **pdf-editor** → **Settings** → **Environment Variables**.
2. Name: `VITE_GA_MEASUREMENT_ID`
3. Value: `G-…` (same as the stream).
4. Type: **plain / Config** — not Sensitive (Vite public `VITE_` vars must be readable at build).
5. Apply to **Production** (and Preview if you want).
6. **Redeploy** (or push a commit) so the new build includes the ID.

Without redeploy, the live site still has an empty ID and never loads gtag.

### 3. Code already on the site

- `.env.example` documents `VITE_GA_MEASUREMENT_ID`.
- After consent `all`, `CookieConsent` calls `initGoogleAnalytics`.
- SPA navigations can call `trackPageView` from `App.tsx`.

### 4. Confirm it works

1. www → **Accept all** (or clear `pdfeditspace-cookie-consent` in localStorage and accept again).
2. DevTools → Network → filter `gtag` (script 200) and `google-analytics` / `collect` (status **204**).
3. Application → Cookies → `_ga` present.
4. GA → **Realtime** → active user on property for that `G-…` ID.

---

## What free GA gives you (enough for now)

- How many users / sessions
- Which pages (Realtime + standard reports)
- Basic events (`page_view`, `session_start`, scroll, etc.)

No need for Vercel Analytics while GA is working.

---

## Checklist

- [x] GA4 property + web stream
- [x] `VITE_GA_MEASUREMENT_ID` on Vercel (Config, not secret)
- [x] Redeploy / push so ID is in the bundle
- [x] Consent → Accept all
- [x] Realtime shows traffic (`G-9TJBV69ZV8`)
- [x] gtag uses official `arguments` push (issue 1001)
