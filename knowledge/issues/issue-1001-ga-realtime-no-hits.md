# Issue 1001 — GA4 Realtime stays at 0 (gtag loads, no hits)

**Status:** Fix applied in code (needs Vercel redeploy to verify on www)  
**Date:** 2026-12-12  
**Property / stream ID seen on live site:** `G-9TJBV69ZV8`

## Symptom

- Live site https://www.pdfeditspace.com loads Google’s script: `gtag/js?id=G-9TJBV69ZV8` (Network status 200).
- Google Analytics **Realtime** shows **0** active users.
- No `_ga` cookies under Application → Cookies for the site.
- Network filter `collect` / `google-analytics` shows **no** hit requests.

## What was already OK (ruled out)

| Check | Result |
|---|---|
| Vercel `VITE_GA_MEASUREMENT_ID` baked into build | Yes — `G-9TJBV69ZV8` in Network |
| Cookie consent | `localStorage` key `pdfeditspace-cookie-consent` = `all` |
| Banner “Accept all” | Not required again once consent is `all` |

## How we diagnosed with DevTools (Console / Network / Application)

### 1. Console — consent

1. Open the live site → **F12** → **Console**.
2. If Chrome blocks paste, type `allow pasting` and Enter.
3. Run:

```js
console.log('consent', localStorage.getItem('pdfeditspace-cookie-consent'))
```

- `all` → analytics is allowed to start.
- `necessary` or `null` → click Accept all (or clear key and reload).

To reset the banner:

```js
localStorage.removeItem('pdfeditspace-cookie-consent')
location.reload()
```

### 2. Network — does gtag load?

1. **F12** → **Network**.
2. Filter: `gtag` → reload (**F5**).
3. Expect: `js?id=G-…` with status **200**.

(In some Chrome builds the “Preserve log” checkbox is labeled **Keep log**. Optional; not required.)

### 3. Network — do hits leave the browser?

1. Filter: `collect` or `google-analytics`.
2. Reload after Accept all.

- **Empty** while `gtag` is present → script loads but **no page_view / collect** (this issue).
- Rows like `g/collect` → data is leaving; then check the correct GA property in Realtime.

### 4. Application — cookies

1. **F12** → **Application** → **Cookies** → `https://www.pdfeditspace.com`.
2. Look for `_ga` / `_ga_…`.

- **Empty** (this case) → hits never completed.
- Present → tracking works in the browser; Realtime mismatch is likely the wrong GA property.

## Root cause (code)

In `src/lib/analytics.ts`, `gtag` pushed a **rest-parameter Array** into `dataLayer`:

```ts
window.gtag = function gtag(...args: unknown[]) {
  window.dataLayer?.push(args); // wrong for GA
};
```

Google’s official snippet pushes the function’s **`arguments`** object:

```js
function gtag(){ dataLayer.push(arguments); }
```

Pushing a normal Array can still load `googletagmanager.com/gtag/js`, but commands may never fire **collect** hits — matching Realtime 0, no `_ga`, no `collect` in Network.

## Fix

Use the classic `arguments` push (see updated `src/lib/analytics.ts`). Removed unused UA-era `anonymize_ip` on config.

## Verify after deploy

1. Commit + push (or Vercel redeploy) so the new bundle is live.
2. Hard refresh www → Accept all if needed.
3. Network: `gtag` **and** `collect` (or `google-analytics`).
4. Application → Cookies → `_ga` present.
5. GA4 → Realtime → active user within ~30–60s (same property as `G-9TJBV69ZV8`).

## Notes

- Firefox tracking protection / Chrome blocking can also block `collect`; we saw empty cookies even with script 200, which pointed at init, not only browser blocking.
- Localhost has no GA unless `.env` sets `VITE_GA_MEASUREMENT_ID`; always test on **www** after deploy.
