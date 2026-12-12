# Vercel + domain setup — PDF EditSpace

Personal notes: what we configured and why.

## Live URLs

| URL | Role |
|---|---|
| https://www.pdfeditspace.com | Main site (Production) |
| https://pdfeditspace.com | Redirects to www (308) |
| https://pdf-editor-iota-eight.vercel.app | Vercel default URL (still works) |

Domain bought on **Namecheap** (`pdfeditspace.com`, 1 year).  
Hosting: **Vercel Hobby** (free), project name **pdf-editor**, account **Ctrl-Nevermind**.

---

## What we did

### 1. Connect GitHub → Vercel

- Repo pushes to `main` auto-deploy to Production.
- Command locally:

```powershell
git add -A
git commit -m "Your message."
git push origin main
```

### 2. Add custom domains (Vercel → Settings → Domains)

- Added `pdfeditspace.com` and `www.pdfeditspace.com`
- Chose: redirect apex → www (recommended)
- **Why:** so the site uses a real brand URL, not only `*.vercel.app`

### 3. DNS at Namecheap (Advanced DNS)

| Type | Host | Value | Why |
|---|---|---|---|
| CNAME | `www` | `f455f53657289367.vercel-dns-017.com` | Points www to Vercel |
| A | `@` | *(IP from Vercel Domains panel)* | Points bare domain so it can redirect to www |
| TXT | `@` | SPF (locked by Namecheap) | Email-related; leave it |

Deleted Namecheap parking / URL redirect records first.  
**Why:** parking blocked the domain from resolving to Vercel.

### 4. Environment variable `VITE_SITE_URL`

- **Where:** Vercel → Settings → **Environment Variables** (not “Environments”)
- **Value:** `https://www.pdfeditspace.com`
- **Not a secret** — public config baked into the client build
- **Why:** correct canonical URLs, Open Graph, `sitemap.xml`, `robots.txt`
- **Must Redeploy** after adding/changing it

### 5. How to Redeploy

1. Project **pdf-editor** → **Deployments**
2. Latest deployment → **⋯** → **Redeploy**
3. Wait until **Ready**
4. Check https://www.pdfeditspace.com/sitemap.xml (links should use www)

**Why:** Vite reads env at build time; an old deploy still has old values.

### 6. Google Analytics (GA4)

Full write-up: **`knowledge/VERCEL_AND_GA.md`**.

- Create GA4 property → Measurement ID `G-…` (live: `G-9TJBV69ZV8`)
- Vercel env: `VITE_GA_MEASUREMENT_ID=G-…` (Config, not Sensitive)
- Redeploy / push so Vite bakes the ID into the client
- Works only after visitor clicks **Accept all** on cookie banner
- **Why:** see how many users/pages — one analytics system; **skip Vercel Analytics**
- Keep **AdSense** env empty until real traffic
- If Realtime stays 0 with gtag loading: see `knowledge/issues/issue-1001-ga-realtime-no-hits.md`

### 7. Search Console (next)

- Add `https://www.pdfeditspace.com`
- Submit sitemap: `https://www.pdfeditspace.com/sitemap.xml`

---

## Hobby plan (reminder)

- Free: ~1M CDN requests / month, ~100 GB transfer
- ~2000 visits/day is usually OK for this static SPA
- Watch Vercel → Usage if traffic grows

---

## Checklist

- [x] Domain on Namecheap
- [x] Domains added in Vercel
- [x] DNS records set
- [x] `VITE_SITE_URL` set
- [x] Redeploy after `VITE_SITE_URL` / sitemap uses www
- [x] GA4 + `VITE_GA_MEASUREMENT_ID` + redeploy (Realtime OK)
- [ ] Search Console → submit sitemap
- [ ] AdSense later (not now)
