# UC Entrepreneurship Hub

A unified front door for entrepreneurship programs across all ten University of California campuses (incubators, accelerators, courses, funding, competitions, and maker spaces) in one searchable, comparable catalog.

The live site is at <https://rlorenzo.github.io/uc-entrepreneurship-hub/>. Program data is refreshed weekly by a crawler; see [Data pipeline](#data-pipeline).

## Stack

Built on [**Vite+**](https://viteplus.dev), the open-source toolchain that bundles Vite, Vitest, Oxlint, Oxfmt, Rolldown, and tsdown into a single `vp` CLI.

- **React 19** + **TypeScript** (strict)
- **React Router** (HashRouter, for static-host deep links)
- **CSS variables** from the official UC design tokens (Source Serif 4 + Source Sans 3, UC Blue / Dark Blue / Gold, square corners, Dark Blue tinted shadows)

## Develop

**Requires Node.js 24.** The crawler scripts run TypeScript directly under `node` (for example `node scripts/crawl/run.ts`), which relies on Node's built-in type stripping. Use `vp env use 24` (Vite+ ships Node version management) or your usual version manager.

```bash
# install Vite+ globally if you haven't
curl -fsSL https://vite.plus | bash

# install deps
vp install

# dev server
vp dev

# format + lint + type-check + duplication scan (fallow)
vp run check

# auto-fix formatting and lint issues
vp check --fix

# tests
vp test

# production build
vp build

# preview production build
vp preview
```

A Git **pre-commit hook** runs `vp run check` (format, lint, type-check, and fallow) before every commit, so issues are caught locally instead of in CI. It activates automatically on `vp install` / `pnpm install`; the `prepare` script points `core.hooksPath` at `.githooks/`. Bypass a single commit with `git commit --no-verify`.

## Project layout

```
src/
├── App.tsx                    # router + compare provider
├── main.tsx                   # entry
├── styles/
│   ├── tokens.css             # UC design tokens (verbatim from brand guide)
│   └── global.css             # resets + body defaults
├── data/
│   ├── types.ts               # Campus, Program, ProgramType, Spotlight
│   ├── campuses.ts            # 10 UC campuses with lat/lon, colors, hubUrl
│   ├── types-list.ts          # program types, industries, stages, eligibility, durations
│   ├── normalize.ts           # slug + canonical type/industry/stage helpers, mergePrograms
│   ├── programs.ts            # curated programs + spotlight stories (merges crawled data)
│   ├── programs.generated.ts  # AUTO: written by `vp run build-data`
│   ├── news.ts                # news feed helpers (merges crawled data)
│   └── news.generated.ts      # AUTO: written by `vp run build-news-data`
├── lib/                       # icons, compare cart context, program gradient
├── components/                # Nav, Footer, Page, ProgramCard, CaliforniaMap, etc.
└── pages/                     # HomePage, DiscoverPage, ProgramDetail, CampusPage, etc.

scripts/crawl/
├── sites.json                 # campus seed URLs
├── run.ts                     # Playwright crawler (worker pool over campuses)
├── extract.ts                 # link discovery + in-page program extractor
├── build-data.ts              # data/crawled/*.json → src/data/programs.generated.ts
├── campuses/                  # per-campus override hooks (allowlist, denylist, name filters)
└── news/                      # news crawler (RSS first, Playwright fallback) and its build step

data/crawled/                  # one JSON file per campus, written by `vp run crawl`
data/news/                     # one JSON file per campus, written by `vp run crawl:news`
```

## Data pipeline

The catalog is a merge of **curated** programs (hand-shaped in `src/data/programs.ts`) and **crawled** programs (auto-extracted from each campus's innovation hub). On conflict, the curated record wins; the crawled record fills in optional fields the curated copy is missing (`website`, `applicationLink`, `sourceUrl`, `lastUpdated`, `longDescription`).

### Refresh the catalog

```bash
# install Playwright's chromium once
vp install
vp exec playwright install chromium

# crawl every campus (≈ 5–10 min over a fast connection)
vp run crawl

# scope to a subset
vp run crawl -- --campus=berkeley,la --limit=10

# walk the seed but skip extraction
vp run crawl -- --campus=sd --dry-run

# regenerate src/data/programs.generated.ts from data/crawled/*.json
vp run build-data

# the combined shortcut
vp run refresh-data
```

The news feed has a matching pair of scripts: `vp run crawl:news`, `vp run build-news-data`, and the combined `vp run refresh-news`.

Weekly automation: `.github/workflows/weekly-crawl.yml` runs every Sunday, commits the regenerated program and news modules, and dispatches the deploy workflow. Trigger it on demand from the Actions tab via _Run workflow_.

### Program schema

The `Program` interface in [`src/data/types.ts`](src/data/types.ts) is the canonical definition. Required fields stay stable for back-compat with the design prototype's curated cards; optional fields (`longDescription`, `website`, `applicationLink`, `lastUpdated`, `sourceUrl`, and others) are filled in by the crawler when available.

`canonicalType` / `canonicalIndustries` / `canonicalStage` in `src/data/normalize.ts` map noisy upstream phrasing ("startup accelerator", "AI/ML", "machine learning") onto the design's controlled vocabulary.

### Adding a new campus

1. Append the campus to `src/data/campuses.ts` (id, color, `lat`/`lon`, `hubUrl`).
2. Add the matching entry to `scripts/crawl/sites.json`.
3. Drop `scripts/crawl/campuses/<id>.mjs` re-exporting from `_default.mjs`. Override `linkAllowlist`, `linkDenylist`, `allowName`, or `maxSubpages` only when the defaults pull in junk.
4. Run `vp run refresh-data`.

If a campus's site is JS-heavy and the generic extractor returns nothing, the override module is the right place to bolt in a custom `discover` selector, and keep that surgery campus-local.

## Routes

| Path           | Page                                                       |
| -------------- | ---------------------------------------------------------- |
| `/`            | Home                                                       |
| `/discover`    | Program discovery (with `?q=`, `?campus=`, `?type=`, etc.) |
| `/program/:id` | Program detail                                             |
| `/campus/:id`  | Campus page                                                |
| `/campuses`    | All campuses index                                         |
| `/compare`     | Comparison tool                                            |
| `/news`        | News from campus innovation hubs                           |
| `/about`       | About                                                      |

## Deployment

The site has two deploy targets:

### Production: GitHub Pages

GitHub Actions workflow at `.github/workflows/deploy.yml` builds on every push to `main` and publishes to GitHub Pages. The workflow:

1. Installs Vite+ globally
2. Runs `vp run check` (format + lint + type-check + duplication scan) and `vp test`
3. Runs `vp build` with `VITE_GH_PAGES=1` so assets resolve under `/uc-entrepreneurship-hub/`
4. Copies `index.html` to `404.html` so hash-router deep links work
5. Uploads `dist/` and deploys

To enable: in the GitHub repo settings, **Settings → Pages → Source: GitHub Actions**.

### Per-PR previews: Cloudflare (Workers + Static Assets)

Cloudflare builds every non-`main` branch push (including PRs) as a [Worker Preview](https://developers.cloudflare.com/workers/previews/) with its own URL. Production is GitHub Pages, so Cloudflare does not deploy `main`. The Worker is configured by `cloudflare.config.ts` and deployed with the [`cf` CLI](https://developers.cloudflare.com/cf/); `@cloudflare/vite-plugin` in `vite.config.ts` writes the build to `.cloudflare/output/` (skipped when `VITE_GH_PAGES=1`).

**Build settings** (Cloudflare dashboard → your Worker → Settings → Build, or `cf builds workers edit`). An existing Worker still on `wrangler versions upload` first needs the one-time, irreversible **Switch to Worker Previews** step (`cf builds workers migrate-to-previews`).

| Field                     | Value                                                                 |
| ------------------------- | --------------------------------------------------------------------- |
| Build command             | `pnpm run build`                                                      |
| Preview command           | `npx cf previews deploy` (rebuilds in preview mode; not `--prebuilt`) |
| Production watch path     | exclude `*` (skips `main` builds; GitHub Pages is production)         |
| Production deploy command | `npx cf workers versions create --prebuilt` (uploads, never deploys)  |
| Root directory            | _(empty)_                                                             |

Watch paths are bypassed for pushes with no changed files, 3,000+ changed files, or 20+ commits, so a `main` build can still run occasionally. The production deploy command only uploads a version, so those builds never change the live Worker.

`worker.name` in `cloudflare.config.ts` (`"uc-entrepreneurship-hub"`) must match the Cloudflare Worker name. To check a preview build locally: `CLOUDFLARE_PREVIEW_BUILD=true pnpm cf build`.

**Environment variables** (Settings → Environment variables, set on Preview):

| Name                   | Value   |
| ---------------------- | ------- |
| `NODE_VERSION`         | `24`    |
| `PNPM_CONFIG_OPTIONAL` | `false` |

`PNPM_CONFIG_OPTIONAL=false` skips the `optionalDependencies` block in `package.json`; `playwright` lives there because only the crawler needs it, and it's ~70MB of binary that the static build never touches. Skipping it cuts CF install time noticeably without affecting the build.

Notes:

- **Don't set `VITE_GH_PAGES=1` on Cloudflare**, because it's only for the GH Pages base path. CF Pages serves at `/`, which is `vite.config.ts`'s default.
- The build command must be `pnpm run build`, not `vp build` directly. Cloudflare's build shell doesn't put `node_modules/.bin` on `$PATH`; going through the npm script does.
- The app uses `HashRouter`, so deep links work without a `_redirects` file or SPA fallback: every URL serves `index.html` and the fragment is read client-side.

PR preview URLs surface automatically as a comment on the PR (configurable in the CF dashboard).

## Status and contact

Maintained by [Rex Lorenzo](https://github.com/rlorenzo). Report wrong or missing programs, or other problems, in [GitHub Issues](https://github.com/rlorenzo/uc-entrepreneurship-hub/issues). The [catalog audit playbook](docs/catalog-audit.md) describes how the catalog is verified.

## Credits

- Design system: [UC Brand Guide](https://brand.universityofcalifornia.edu/)
- Design prototype: handed off from [Claude Design](https://claude.ai/design)
- Toolchain: [Vite+](https://viteplus.dev)
