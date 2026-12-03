# Security

If you find something that could publish private data or expose a token (a private repo
name reaching the built site, a token reaching a log or the build step, a way around
the privacy scan), please report it privately: **Security** tab > **Report a
vulnerability** on this repository. That opens a private advisory only the maintainer
can see.

Please don't open a public issue for it, and don't include real tokens or private data
in the report; a description and steps to reproduce with the demo user are enough.

Supported: the latest commit on `main`. There are no releases to backport to.

What's in scope, briefly:

- `npm run collect` and the Collect step in GitHub Actions (the only code that holds a token)
- the build, the privacy scan and the published `dist/`
- the GitHub Actions workflows in `.github/workflows/`
