# Deploy

The site is a folder of static files (`dist/`). There are two ways to publish it:

- **GitHub Pages, built by GitHub Actions** (no terminal). The workflow in
  `.github/workflows/wrapped.yml` collects, builds and publishes. See the README, Path 1.
- **Built on your machine, uploaded as a folder** (Cloudflare Pages or Vercel). The host
  never sees your GitHub token, your raw data, your content files or a build step.

## GitHub Pages (the workflow)

1. Settings > Pages > Source: **GitHub Actions**.
2. Edit `wrapped.config.ts` and commit, or Actions > **Build and deploy** > Run workflow.

The workflow sets the Pages subpath (`/<repo>/`) and the absolute `siteUrl` for you
(`WRAPPED_BASE` and `WRAPPED_SITE_URL`), so links and the preview image work. It reruns
on every push that changes the config, `content/` or `public/photos/`.

It reads public data with the workflow's own token. With a `WRAPPED_TOKEN` repository
secret and `privacyMode: 'redact'`, it also counts private repos (not yet tested end
to end), and then every build
step runs silently because Actions logs on public repos are public. The uploaded
artifact is `dist/` only, and the build refuses to publish if `dist/` holds any data file.

GitHub Pages can't set response headers. The Content Security Policy ships as a
`<meta>` tag instead (everything except `frame-ancestors`, which browsers ignore in a
meta tag), and `noindex` ships as `<meta name="robots">`. For the full header set, use
Cloudflare Pages or Vercel.

GitHub Pages on a private repo needs GitHub Pro, Team or Enterprise. On the free plan,
keep the repo public, or build locally and use Cloudflare Pages, which works from a
private repo.

## Building on your machine

```sh
npm run build        # snapshot -> site -> share cards -> privacy and em dash checks
```

Before any deploy, confirm the scans on exactly what you're about to upload:

```sh
npm run scan:privacy                       # dist/ and every tracked file
gitleaks dir dist --no-banner --redact     # secrets in the build output
```

## Security headers

`npm run build` writes both host formats from one source, `scripts/lib/headers.ts`:

- `dist/_headers` for Cloudflare Pages
- `dist/vercel.json` for Vercel

They set a strict Content Security Policy (`default-src 'none'`, everything else
`'self'` only, `img-src 'self'` with no `data:`), `X-Frame-Options: DENY`, `nosniff`,
a tight `Permissions-Policy`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, HSTS,
and long-lived caching for hashed assets. `vite preview` serves the same headers, so the
browser tests run under the real policy.

Search indexing is off by default: an `X-Robots-Tag: noindex, nofollow` header and a
matching `<meta name="robots">`. Set `allowIndexing: true` in `wrapped.config.ts` and
rebuild to let search engines in. `robots.txt` allows everything either way, so link
preview crawlers (LinkedIn, Slack, iMessage) can always fetch the page and its image.

Deep links are hash routes (`/#/s/<id>`), so they never reach the server and need no
rewrite rule.

## Cloudflare Pages

One-time setup:

```sh
npx wrangler login
npx wrangler pages project create my-wrapped --production-branch main
```

Recent wrangler versions may offer to move a new Pages project to Cloudflare Workers. To
create a classic Pages project (pages.dev, Direct Upload, `_headers`), add `--force` to
that one create command, once.

Cloudflare prints the subdomain it assigned (for example `my-wrapped.pages.dev`). Set
`siteUrl` in `wrapped.config.ts` to it and rebuild: the link preview image URL is built
from it and has to be absolute.

Test the build the way Pages will serve it, headers included:

```sh
npm run build
npm run pages:dev                                    # http://127.0.0.1:8788
npx playwright test -c playwright.pages.config.ts    # the browser suite under wrangler pages dev
```

Each deploy (Direct Upload: only the built folder leaves your machine):

```sh
npm run build
npm run deploy -- --branch <some-preview-name> --project my-wrapped   # preview: its own hash URL
npm run deploy -- --prod --project my-wrapped                          # production (branch main)
```

Without `--project`, the project name is the `name` in `package.json`. `npm run deploy`
reruns the privacy and em dash scans, copies `dist/` to `.deploy/`
without `vercel.json`, and uploads that with `wrangler pages deploy`.

Preview deployments are public but unlisted (a hash URL nobody can guess). To lock them,
Settings > General > Access policy in the Pages project turns on Cloudflare Access for
preview deployments; then only the emails you allow can open them.

Don't turn on Cloudflare Web Analytics for this project: it injects a script, which the
CSP blocks and which this site doesn't want. If you add a custom domain on a Cloudflare
zone, turn off everything that injects or rewrites scripts on that zone (Rocket Loader,
Email Address Obfuscation, automatic Web Analytics, Zaraz), or the CSP will block it.

## Vercel

```sh
npx vercel login
npm run build
npx vercel link --cwd dist --yes --project my-wrapped   # creates the project
mv dist/.vercel .vercel                                    # keep the link; the build wipes dist/
```

Set `siteUrl` to the production domain Vercel assigned (`npx vercel project inspect
my-wrapped` lists it) and rebuild. Then:

```sh
npm run deploy:vercel              # preview (protected by Vercel Authentication by default)
npm run deploy:vercel -- --prod    # production
```

`dist/vercel.json` tells Vercel the folder is prebuilt (no install, no build) and carries
the headers.

## Link previews (LinkedIn and others)

The page carries Open Graph and Twitter tags with a 1200x627 image at `/share/og.png`,
rendered at build time from the public snapshot. LinkedIn caches what it saw the first
time someone shared the URL. After you change the preview:

1. Deploy.
2. Open the LinkedIn Post Inspector (https://www.linkedin.com/post-inspector/).
3. Paste the URL and inspect. That refetches the page and replaces LinkedIn's cache.
4. Check the image, title and description it shows before you post.

Other apps: Slack and Discord refresh within a few hours; iMessage caches per device.

## Checklist before production

- `npm run build` passes (privacy scan, em dash check, share cards).
- `gitleaks dir dist` is clean.
- `siteUrl` is the production domain; `dist/index.html` has an absolute `og:image`.
- `npx playwright test -c playwright.pages.config.ts` passes.
- You tapped through the preview on a phone.
