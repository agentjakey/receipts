# Receipts

**Your year in review, with receipts.**

A year-in-review story for your GitHub account: full-screen cards, one idea each, tap
through in about three minutes. Every number on screen has a source you can check
(add `?debug=1` to the URL). It's a static site with no tracking, no cookies and no API
calls from the browser (it remembers which card you were on in your browser's local
storage, and nothing else), and your token never leaves your own machine or your own repo.

- **Live demo** (a fictional user; every number is synthetic): https://agentjakey.github.io/receipts/
- **A real one, as an example:** https://wrapped-2026.pages.dev

<p>
  <img src="docs/img/demo-intro.webp" width="200" alt="The intro card of the demo">
  <img src="docs/img/demo-contributions.webp" width="200" alt="The contributions card">
  <img src="docs/img/demo-top-repos.webp" width="200" alt="Top repos, with private ones as redaction bars">
  <img src="docs/img/demo-summary.webp" width="200" alt="The summary receipt">
</p>

There are two ways to make your own. Pick one.

| | No terminal | On your machine |
| --- | --- | --- |
| You need | A GitHub account | Node 26, git, the `gh` CLI |
| Time | About 10 minutes | About 15 minutes |
| Hosted on | GitHub Pages | Cloudflare Pages (or anywhere static) |
| Private repos | Left out by default. Add your own token as a secret and set `privacyMode: 'redact'` to count them, redacted | Left out by default. Set `privacyMode: 'redact'` to count them, redacted |

## Path 1: no terminal (GitHub Pages)

1. **Copy the template.** Click **Use this template** > **Create a new repository**
   at the top of this page. Give it any name (`my-wrapped` works) and keep it
   **Public**: GitHub Pages on a private repo needs a paid plan (see below).

2. **Turn on Pages.** In your new repo: **Settings** > **Pages** > under *Build and
   deployment*, set **Source** to **GitHub Actions**. Nothing else to change there.

3. **Say who you are.** Open `wrapped.config.ts`, click the pencil (Edit), and change
   these two lines (`user` and `timezone`):

   ```ts
   user: { login: 'your-github-username', displayName: 'Your Name' },
   timezone: 'America/Los_Angeles',   // yours, e.g. Europe/Berlin
   ```

   Click **Commit changes** and commit straight to `main`.

4. **Watch it build.** That commit starts the **Build and deploy** workflow (the
   **Actions** tab shows it; you can also start it by hand there with **Run workflow**).
   It takes about four minutes, longer for very active accounts. If it stops at
   *GitHub Pages is off*, do step 2 and run it again. To check a build without
   publishing, run it by hand and untick *Publish to GitHub Pages*.

   ![A finished Build and deploy run](docs/img/step-4-actions-run.webp)

5. **Open your Wrapped.** The finished run shows your URL under *deploy*:
   `https://<your-username>.github.io/<repo-name>/`. Share it; LinkedIn, Slack and
   iMessage show a preview card made from your own numbers.

Until step 3, the workflow publishes the fictional demo user, so a fresh copy is never
broken.

**What gets read.** The workflow uses the token GitHub gives every Actions run. It can
read public data only, so your Wrapped counts your contributions to public repos.
Private contributions are left out, even if your profile shows them as a count.

**Want private repos in the totals?** (Not yet tested end to end: this path is
written up but nobody has confirmed it yet. If you try it, please say how it went in
an issue.) Make a fine-grained token at
[github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new):
*Resource owner* you, *Repository access* **All repositories**, *Repository
permissions* > **Contents: Read-only** and **Metadata: Read-only**, nothing else. Save
it in your Wrapped repo under **Settings** > **Secrets and variables** > **Actions** >
**New repository secret**, named `WRAPPED_TOKEN`. Then set `privacyMode: 'redact'` in
`wrapped.config.ts`. Private repos then count toward totals and show only as redaction
bars, and every build step runs silently in the public log. If you'd rather your token
never sit on GitHub's side at all, use Path 2.

## Path 2: on your machine

You need [Node 26](https://nodejs.org), git and the [GitHub CLI](https://cli.github.com).
Your token stays in `gh`; this project never reads it.

1. **Copy and clone:**

   ```sh
   gh auth login
   gh repo create my-wrapped --template agentjakey/receipts --private --clone
   cd my-wrapped
   npm ci
   npx playwright install chromium
   ```

2. **Edit `wrapped.config.ts`:** `user.login`, `user.displayName`, `timezone`. For
   private repos in the totals, set `privacyMode: 'redact'`. Write anything you like in
   `content/` (see [CUSTOMIZE.md](CUSTOMIZE.md)).

3. **Collect and build:**

   ```sh
   npm run collect     # read-only GitHub lookups, cached in data/raw/ (gitignored)
   npm run build       # snapshot, site, share cards, privacy scan
   npm run preview     # http://localhost:4173
   ```

   ![collect and build in a terminal, public-only, on an account with real 2026 activity](docs/img/step-local-build.webp)

   A real public-only run on the author's own account, trimmed where marked. Every line
   is explained in METHODS.md.

4. **Publish the built folder.** Only `dist/` leaves your machine. With Cloudflare
   Pages (free, works with private repos):

   ```sh
   npx wrangler login
   npx wrangler pages project create my-wrapped --production-branch main
   npm run deploy -- --prod --project my-wrapped
   ```

   If Wrangler offers to move the new project to Cloudflare Workers, add `--force` to
   the `create` command once to keep a classic Pages project (it's a hidden flag, so
   `--help` doesn't list it). DEPLOY.md says the same.

   [DEPLOY.md](DEPLOY.md) has the details, Vercel, and link previews.

In redact mode, private repos count toward every total and appear only as redaction
bars, unless you give one a name of your choosing in `content/privacy.local.yaml`
(gitignored; see `content/privacy.local.example.yaml`).

## Privacy, in plain words

- **Public-only is the default.** Only your contributions to public repos count. On your
  own machine `gh` is logged in as you, so GitHub's answer includes your private
  contributions too: collect drops them before anything is written to disk, and the
  totals and calendar are rebuilt from public repos alone (see METHODS.md).
- **Private repos never show by name** unless you choose a name for one yourself. In
  redact mode they count toward totals and show up as black bars.
- **The coding clock is off by default**, because it shows the hours you work and sleep.
  Turn it on by removing `'coding-clock'` from `disabledSlides`. While it's off, no hour
  of day reaches the site at all, not even inside the JavaScript.
- **Your raw data stays put.** Everything fetched lands in `data/raw/`, which is
  gitignored. The site only reads `data/public/snapshot.json`, built through an allowlist.
- **Every build ends with a privacy scan** that fails if a private repo name, owner,
  commit message, SHA, README title or email shows up in the output, or a source map,
  a path from your machine or a path to your data files.
- **Public logs stay boring.** In GitHub Actions, collect prints counts only, never a
  repo name or commit message. The published artifact is the built site and nothing else.
- **The site itself is static:** no analytics, no cookies, no third-party requests, a
  strict Content Security Policy, and `noindex` by default (link previews still work).
  The only thing it stores is which card you were on, in your browser's local storage,
  so a reload resumes where you left off.
- **Only one step ever holds a token.** In GitHub Actions the Collect step gets it; the
  Build step (Vite, Playwright, every dependency) runs without one and refuses to run if
  it can see one. Dependencies install with `--ignore-scripts`, and every action is
  pinned to a full commit SHA.
- **Every slide can be turned off** in `disabledSlides`. Slides you haven't written
  content for hide on their own.

Your repo copy is yours: if it's public, so are your config and `content/` files. Keep
anything you wouldn't post out of them. In a public copy, turn on **Settings** >
**Advanced Security** > **Secret Protection** and **Push protection** (free on public
repos), so a token pasted into a file by mistake is caught before it lands.

## Make it yours

[CUSTOMIZE.md](CUSTOMIZE.md) covers the words on every card, eras, memorable days, a
bookshelf, photos (metadata stripped), clubs, and turning slides on and off.
[METHODS.md](METHODS.md) says exactly how each number is computed.

## Notes

- **GitHub Pages on a private repo** needs GitHub Pro, Team or Enterprise. On the free
  plan, keep the repo public or use Cloudflare Pages (Path 2), which works from a
  private repo because only the built folder is uploaded.
- **GitHub Pages can't set response headers**, so the security policy ships as a
  `<meta>` tag there. Cloudflare Pages and Vercel get the full set of headers
  (`dist/_headers`, `dist/vercel.json`).
- **Next year:** change `year` and run it again.

## Questions, bugs, ideas

Issues are open; see [CONTRIBUTING.md](CONTRIBUTING.md). Made one? Share it in the
[Show yours](https://github.com/agentjakey/receipts/discussions/1) discussion.

## License

MIT, see [LICENSE](LICENSE).

Inspired by the year-in-review format. Not affiliated with Spotify or GitHub.
