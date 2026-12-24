<div align="center">

# Arriba Platform

**Browser-based tools for developers, QA and IT support.**

Validate CNAB 240/400 bank files and CSV, generate test data, practice SQL and preview web code.
Arriba is a study prototype built from real support problems. File validation and generation
run locally in your browser; features that use the private API, DNS resolvers or optional AI
providers make separate network requests.

[**🔗 Live demo → arriba.jm.dev.br**](https://arriba.jm.dev.br/) · [Contribute](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md)

<br>

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap-7952B3?style=flat-square&logo=bootstrap&logoColor=white)

![Vercel](https://img.shields.io/badge/Frontend-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Backend-Render-46E3B7?style=flat-square&logo=render&logoColor=white)
![Cloudflare](https://img.shields.io/badge/DNS-Cloudflare-F38020?style=flat-square&logo=cloudflare&logoColor=white)

</div>

<div align="center">
  <img src="docs/preview.png" alt="Arriba Platform home: search, tool shortcuts and the hero section" width="820">
</div>

---

## See it working

The bank-file generator tells you **which field is wrong, next to the field**, while you type —
instead of producing a file the bank will reject. Fill it in, break a value, fix it, download:

<div align="center">
  <img src="docs/img/cnab400-gerador.gif" alt="CNAB 400 generator: required fields flagged with a message under each one, a summary with shortcuts to every problem, a letter typed in a money field flagged on the spot, and the generated file checked by the same rules as the reader" width="820">
</div>

<br>

<table>
  <tr>
    <td width="50%"><img src="docs/img/cnab400-erros.webp" alt="CNAB 400 generator with one message under each missing required field"><br><sub><b>CNAB 400</b> — one message under each field, plus a summary that jumps to it</sub></td>
    <td width="50%"><img src="docs/img/cnab400-como-preencher.webp" alt="CNAB 400 field guide: one card per field with position, size, help and example"><br><sub><b>Field guide</b> — position, size, help and an invented example for every field</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/cnab240-gerar.webp" alt="CNAB 240 generator: generated Santander remessa file checked with no errors"><br><sub><b>CNAB 240</b> — generated file, checked by the same rules as the reader</sub></td>
    <td><img src="docs/img/csv-validador.webp" alt="CSV validator: summary, structure findings and a table of problems per line and column"><br><sub><b>CSV validator</b> — "is it well-formed?" apart from "is the content right?"</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/sql-playground.webp" alt="SQL playground: schema explorer, editor and result table, all running in the browser"><br><sub><b>SQL playground</b> — a database that runs entirely in the browser</sub></td>
    <td><img src="docs/img/editor-web.webp" alt="Web editor with live preview in a sandboxed iframe"><br><sub><b>Web editor</b> — live preview in a sandboxed iframe</sub></td>
  </tr>
</table>

<sub>Every name, document number and amount on screen is invented. Screenshots and the GIF are
generated from the running site (see the note in <code>docs/img/</code>).</sub>

---

## Why this exists

I work in IT support, and a lot of that job is repetitive, error-prone manual work:
reading fixed-width bank files, checking CSV imports line by line, generating test data,
writing the same SQL again. **Arriba Platform** turns each of those into a small,
self-service tool that runs in the browser.

It is also my portfolio, and it is a **study prototype**: the domain (debt-collection
files and data) is real, but every sample record is invented and no tool talks to a real
customer system.

## Highlights

- ⚡ **Client-side by design** — the file tools run entirely in the browser: no server cost,
  no cold start, and the file never leaves the machine.
- 🎨 **Own design system** — a warm, earthy palette defined as tokens in a single file, with a
  dark mode checked by an automated contrast audit (WCAG 2.1) on every page, in both themes.
- 🗂️ **Single source of truth** — navigation, search index and design tokens each live in
  exactly one file, so adding a tool or changing a color touches one place.
- 🏦 **Real file formats** — the CNAB 400 tool reads and generates bank files for five layouts (including a 444-position FIDC one),
  field by field; the CSV validator follows RFC 4180 (quotes, escaped quotes, line breaks
  inside fields).
- 🤖 **AI chat app** — Node, Express and Postgres, multiple AI providers, a knowledge base with
  cited sources, and an audit trail.
- 🔒 **Security from the start** — user code runs in a sandboxed iframe, every CDN library is
  pinned with an SRI hash, and provider keys are encrypted at rest (AES-256-GCM).

## Tech stack

| Layer | Technology | Hosting |
|---|---|---|
| **Frontend** | Vanilla HTML/CSS/JavaScript + Bootstrap 5, own token-based design system | Vercel |
| **Apps backend** | Node.js + Express + Prisma (Postgres for the chat app, SQLite for the mail app), in `apps/` | not deployed yet |
| **DNS** | Cloudflare (`jm.dev.br`) | Cloudflare |

> No framework on the frontend by choice: the tools are small, must load instantly, and
> ship as static files. Complexity is added only where it earns its place.

## Architecture

```mermaid
flowchart LR
    U[Visitor] -->|HTTPS| CF[Cloudflare DNS]
    CF --> FE[Vercel · static site<br/>HTML · CSS · JS]
    FE -. runs in the browser .-> TOOLS[File and SQL tools<br/>CNAB 400 · CSV · Base64 · SQL sandbox]
    FE -. optional, visitor's own key .-> LLM[AI provider<br/>Ollama · OpenAI · Anthropic · Gemini]
    FE -. sign-in required .-> API[Arriba API · private<br/>Render · Express]
    API --> PUB[Public APIs<br/>ViaCEP · BrasilAPI]
    APP[apps/arriba-chat-ia<br/>Express · Postgres] --> LLM
```

The file tools process files locally. The **API console** and administrative pages use the project's
private API (a separate repository); the console supports password sign-in with an `HttpOnly`
cookie or an API key held in tab memory. DNS queries and optional AI features also use external
services. No secret is shipped with the static site. The separate apps in `apps/` need their own
servers for sessions, history and encrypted keys and are not part of the static deployment.

## Featured tools

| Tool | What it does |
|---|---|
| **Bank file validator (CNAB 400)** | Reads and generates the fixed-width file banks exchange with companies (five layouts, one of them 444 positions), field by field, checks the trailer totals, and flags wrong content (letters in numeric fields, impossible dates, values that would be silently truncated) |
| **Bank file validator (CNAB 240)** | Checks the structure of a 240-position file for any bank (line length, file → batch → detail order, batch numbers, trailer totals) and, with a bank layout (Santander collection, Inter payments), every field of every segment, plus generating a test file from the required fields; a reference page explains what the 240 and 400 standards define, with sources |
| **CSV validator** | Separates "is the file well-formed?" (RFC 4180) from "is the content right?" (per-column rules) |
| **CSV generator by layout** | Builds sample CSV files from a layout — the same source the validator uses |
| **Test-data generator** | Fictitious names, valid CPF, RG and CNPJ (check digits computed), phones and addresses |
| **SQL Playground + SQL course** | An in-browser database with schema explorer, history and saved queries, plus lessons with exercises graded on the spot |
| **Visual SQL query builder** | Builds T-SQL reports by picking tables and filters |
| **Live web editor** | HTML, CSS and JS with live preview in a sandboxed iframe |
| **SOAP messages** | Builds a SOAP 1.1/1.2 envelope and its HTTP request, sends it to a simulated in-page service and reads the response and Fault — a study tool, no real service is called |
| **API console** (sign-in required) | Validates CPF, CNPJ (including the 2026 alphanumeric format), e-mail, phone, CSV and JSON, and looks up postal codes, companies and banks in free public APIs — through the project's private API |
| **DNS and e-mail checker** | Checks whether the records a provider asked for are actually published, and reviews SPF, DKIM and DMARC — queried from the browser over DNS-over-HTTPS |
| **Device and IP info** | Public IP, browser, operating system, screen and time zone, in one block to paste into a support ticket |
| **Converters** | CSV→JSON, Base64→PDF, decoder (Base64, URL, JWT, hex), hash calculator |
| **AI chat app** (`apps/arriba-chat-ia`) | Multi-provider chat with streaming, admin panel, audit log and a knowledge base built from this repo's docs |
| **Mail templates app** (`apps/comunicados`) | Letter templates with variables and batched e-mail sending, with unsubscribe handling |

## Run locally

No build step is required for the site.

```bash
git clone https://github.com/jonathanmesquita/arriba_platform.git
cd arriba_platform
npx serve .          # or VS Code "Live Server"
```

Each app in `apps/` has its own README with setup steps (database, environment variables,
first admin user).

## Contribute

Bug reports, reproducible test cases, accessibility improvements and small PRs are welcome.
The static site can be run locally without a backend or account. Start with
[the contributor guide](CONTRIBUTING.md) and the [good first issues](https://github.com/jonathanmesquita/arriba_platform/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).
If a tool helps you, a star is appreciated — genuine feedback is even more useful.

## Project structure

```
arriba_platform/
├─ index.html                 # Home: menu, search and tool shortcuts
├─ tools/
│  ├─ cobranca/               # CNAB 400 and 240, CSV generator, test data, SQL tools, letter templates
│  ├─ dados/                  # CSV/JSON validators, file-layout documenter and validator, SOAP message builder and reader, converters, decoder, web editor, API console
│  └─ rede/                   # DNS and e-mail checker, device and IP info
├─ pages/                     # about, case studies, guides, CNAB standards reference, admin
├─ apps/                      # standalone apps with their own backend (not deployed with the site)
├─ assets/
│  ├─ css/tokens.css          # design tokens — the single source of colors
│  ├─ js/navigation-v2.js     # menu + search index, in one place
│  └─ data/                   # chat knowledge base, SQL sandbox schema
├─ docs/                      # ARCHITECTURE.md and the home screenshot
├─ scripts/                   # logic tests (node:test), contrast audit, changelog, commit hook
└─ tasks/                     # the work queue: backlog, bugs, pending decisions
```

## Roadmap

- [ ] Deploy the chat app (managed Postgres, secrets outside the repo)
- [x] Sign-in with Microsoft (Azure AD) on the backend
- [x] Private API with key/password access, data validation and public-API lookups
- [x] API control panel: per-endpoint volume, errors, latency (p50/p95) and cache rate — no personal data stored
- [x] Automated checks on every PR: syntax, logic tests and contrast audit
- [x] AI providers (OpenAI, Gemini, Claude) behind the private API, key kept server-side; optional rate-limited public chat endpoint (off by default)
- [ ] Bilingual content (PT/EN) and a `Ctrl/Cmd + K` command palette

## About the author

**Jonathan Mesquita** — IT Support Analyst transitioning into Full-Stack development.
I build tools that solve real operational problems, and I treat my non-traditional
background (technical support + hospitality tech) as an edge, not a gap.

> *"Aprender é hackear a si mesmo."*

- 🌐 Portfolio: [jm.dev.br](https://jm.dev.br/)
- 🔧 Arriba: [arriba.jm.dev.br](https://arriba.jm.dev.br/)
- 💻 GitHub: [github.com/jonathanmesquita](https://github.com/jonathanmesquita)

## License

The code and text written for this project are released under the [MIT License](LICENSE).

The license covers only the author's own work. The repository ships no third-party logos:
bank names appear only as text, to describe which public CNAB 400 specification a tool
reads, and remain trademarks of their owners. Libraries loaded from CDNs
(Bootstrap, Font Awesome, AlaSQL and others) keep their own licenses.

---

<div align="center">
<sub>Built with intention — minimal dependencies, real content, honest engineering.</sub>
</div>
