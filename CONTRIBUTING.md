# Contributing to Arriba Platform

Thanks for taking the time to help. Arriba is a personal study project that turns common IT support
problems into small browser-based tools.

English and Portuguese are both welcome in issues and pull requests. The current site UI is
Portuguese; keep user-facing copy consistent with the existing interface.

## Start here

- [Good first issues](https://github.com/jonathanmesquita/arriba_platform/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
- [Architecture and repository boundaries](docs/ARCHITECTURE.md)
- [Current tasks](tasks/README.md) and [known bugs](tasks/bugs.md)

Check existing issues and pull requests before opening a new one. For a substantial new feature,
describe the idea in an issue first so that scope and architecture can be agreed on.

## Local setup

The public static site requires no build, database, API credentials or login. Use Node.js 22+
for the automated checks and Python 3 for a simple local server.

```bash
git clone https://github.com/YOUR_USERNAME/arriba_platform.git
cd arriba_platform
python3 -m http.server 8899
```

Replace `YOUR_USERNAME` with your GitHub username after forking the repository. Open
`http://localhost:8899`. Public-data lookups or sign-in-dependent features may require remote
services; work on the static tools does not require access to the private API. The applications
in `apps/` are separate projects with their own README and environment setup.

In another terminal, from the repository root:

```bash
cd scripts
npm install
npm test
```

For changes to the UI or navigation, with the local server still running:

```bash
npx playwright install chromium
npm run contraste
npm run rotas
```

Run `npm run telas` too when changing CNAB generator pages. See the
[CI workflow](.github/workflows/conferencias.yml) for the complete automated checks.
For individual JavaScript files, use `node --input-type=module --check < path/to/file.js`
from the repository root.

## What makes a useful contribution

1. Use a small, focused branch and explain the problem being solved.
2. Reproduce a bug before fixing it. Include a regression test when possible.
3. Keep the static site in native JavaScript, HTML and CSS with no build step.
4. Reuse existing modules and the design tokens in `assets/css/tokens.css`; do not duplicate business logic.
5. Open a pull request against `main`, complete the verification checklist, and report what you
   actually tested (including anything you could not run).

Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages, for example
`fix(csv): preserve quoted fields` or `docs(readme): clarify local setup`.

## Privacy and security

Never submit employer/customer records, real bank files, personal information, credentials or
third-party proprietary assets. Use synthetic examples and public specifications.
For vulnerabilities, follow [SECURITY.md](SECURITY.md) rather than posting technical details
in a public issue.

The project's own code is available under the [MIT License](LICENSE).
