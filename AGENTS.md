# Audio Interface Compare Site

## Project overview

A spec comparison site for audio interfaces. Product pages and hub pages are statically generated from an xlsx spreadsheet, and comparisons are rendered dynamically on the client side through fragment URLs. Served for free on GitHub Pages.

- **Override of the language rule in the global rules' `rules-documents.md`**: this file is written entirely in English, and human-facing documents are written in English, each with a Japanese counterpart beside it (`<name>.ja.md`, e.g. `README.md` / `README.ja.md`, `tools/verify/README.md` / `tools/verify/README.ja.md`). The skills under `.claude/skills/` are agent instructions and are written in English only, with no Japanese counterpart; the Japanese phrases in their `description` and the `prompt` of their evals stay in Japanese, because they are what the operator types. Commit messages and PR titles/bodies are in English, keeping the existing conventional-commit prefixes (`fix:` / `feat:` / `docs:` / `ci:` / `chore(deps):`). The site's own Japanese (the `/ja/` mirror and `i18n.js`) is product UI, not documentation — see "Multilingual (/ja/ + hreflang)"

## Build commands

```bash
# Normal build (output to dist/)
npm run build

# Build with BASE_PATH (for a GitHub Pages subdirectory)
BASE_PATH=/repo-name/ npm run build

# Build to a different output directory
DIST_DIR=/tmp/build-output npm run build

# Absolute site URL (base for OGP / canonical / sitemap. Defaults to semnil.github.io/... when unset)
SITE_URL=https://example.com npm run build

# Custom domain serving (generates dist/CNAME)
CUSTOM_DOMAIN=example.com BASE_PATH=/ npm run build

# Local preview
npm run build && npm run preview
```

## Data source

`data/audio_interfaces.xlsx` — `build.js` reads the first worksheet (`wb.worksheets[0]`, by index, not by sheet name), header in row 1, data from row 2. The workbook also holds a "Category Summary" sheet the build does not read, so the data sheet must stay first.
The build also reads six additional sheets by name, `Hardware`, `Hardware IO`, `Hardware Parts`, `Hardware Evidence`, `Hardware Assumptions` and `Hardware Stages`. All six headers are required even when the sheets have no records. A missing sheet or a mismatched header fails the build. Hardware Stages separates circuit quantities from connectors and signal routing. Only Hardware Assumptions holds assumptions with English and Japanese reasons. See [the column contract](docs/hardware-columns.md). Products without records use the ordinary detail template and load no calculator assets.

The catalog headers are English names, and columns are identified by matching `COLUMNS[].label` in `build.js` (not the Japanese names).
The build fails when a header matches no `COLUMNS[].label`, when a label has no header, when a header is repeated, and when the sheet gives no product row (`checkHeaders` and `readXlsx` in `build.js`, `tests/xlsx-header-check.test.js`). Adding a column means adding it to the sheet, to `COLUMNS` and to a group of `SPEC_GROUPS` together; the same test fails on a column in no group, whose values would not reach the pages.
The columns are `COLUMNS` in `src/build.js`. The last one, `Measurement Reports`, holds markdown links (`[label](url) / ...`) to pages that publish objective measurements of the product. `renderMeasurements()` in `build.js` turns them into external links (http and https only, label and URL escaped). They are the last row of the audio performance group on the product pages and in the comparison view, or `—` when there are none.

## File layout

- `src/build.js` is the build script, and `src/hardware-cost/` holds the hardware cost estimate
- `data/audio_interfaces.xlsx` is the catalog together with the hardware sheets
- `tools/` holds the scripts that write the xlsx, and `tools/verify/` the spec verification pipeline. The `work/` folders under `tools/` are outside git
- `tests/` is the `npm test` suite. `.github/workflows/` and `.github/tests/` hold the workflows and their own tests
- `.claude/skills/` holds the skills for the data work
- `docs/decisions/` states the current conventions, `docs/hardware-*.md` the estimate and its workbook columns, `docs/site-internals.md` the Japanese pages and accessibility, `docs/ci.md` the checks on pull requests
- `dist/` is generated and gitignored

The whole tree with the parts of `dist/` is in "File layout" of `README.md`.

## Key design decisions

### Static site generation + client-side dynamic comparison
- `node src/build.js` generates all HTML from the xlsx in one pass
- No framework. The only dependencies are exceljs + @napi-rs/canvas (the one native dependency allowed, for drawing text on og:image). These two are declared as an exception to the zero-external-dependencies rule in the global rules' `profile.md` 「技術スタック」. The `overrides` in package.json address vulnerabilities in transitive dependencies of exceljs: `uuid: ^14.0.0` (GHSA-w5hq-g745-h8pq), `glob: ^14.0.6` (GHSA-c6wh-w8c3-cv3g. archiver-utils asks for glob 7, which has no fixed release, and calls only `glob.sync`. Under glob 14, minimatch 11, its brace-expansion 5 and the lru-cache 11 of path-scurry declare `20 || >=22` in their `engines`) and `unzipper: ^0.12.5` (GHSA-2756-j7rr-9464. exceljs asks for 0.10 and calls only `Parse`, in its streaming reader). The build and the tests load glob and unzipper when they load exceljs but call neither (the xlsx is read through JSZip), so a change to either is checked only by calling `glob.sync` and `Parse` directly
- **Comparisons exist only as the fragment URL `/#a={slug}&b={slug}` on index**, rendered in the browser by `compare.js`. Do not generate a static page for a pair of products: the number of pairs grows with the square of the number of products, which uses up the crawl budget and the 1GB site size limit of GitHub Pages
  - Crawlers do not treat fragments as separate URLs, so the crawl targets are limited to index + products + hubs
  - `compareJs()` in `src/build.js` generates `compare.js` by embedding build.js's helpers via `.toString()` (a single source of truth. Depends on build.js running as plain ESM). A helper `compare.js` uses must be embedded there, and must not depend on anything outside itself that is not embedded. The build stops when a function of the `embedded` array there has turned into '[native code]', and a vm smoke test (`tests/compare-js.test.js`) checks equivalence
  - products.json is lazily fetched on the first comparison (a static file, no backend). Slugs in the URL are resolved through a map lookup, and an unknown slug shows not-found (never echoed raw)
- Page size is reduced by HTML minification + referencing shared CSS/JS externally

### Client-side search
- The product list JSON (only the fields for the search and selection UI. Full specs are in products.json) is embedded inline in index.html
- Token-split matching in the browser (no external library)
- No backend/API calls (the products.json fetch for dynamic comparison is a static file)

### BASE_PATH support
- The environment variable `BASE_PATH` controls the prefix of every link
- Supports both GitHub Pages subdirectory serving (`/repo-name/`) and a custom domain (`/`)
- `actions/configure-pages` in GitHub Actions resolves `base_path` automatically and passes it
- compare.js distinguishes "assets = root (ROOT_BASE)" from "page links = per language (detects /ja/ from location.pathname)"

### URL design
- Slug generation: lowercase `{brand}-{model}`, convert `+` → `-plus`, unify non-alphanumerics to `-`
- Comparison URL: `/#a={slugA}&b={slugB}` (keeps the display order. It is a fragment, so no canonical-order sorting is needed)
- Hubs: `/brands/{brand-slug}/`, `/categories/{category-slug}/` (slugs generated with slugify(name, ""))
- Japanese version: every page is mirrored under `/ja/` (each language version's canonical points to itself, cross-annotated with hreflang)

### Security / escaping
- `safeJsonForScript(obj)` — for the PRODUCTS inline JSON (escapes `<` / U+2028 / U+2029)
- `safeJsonForScriptLD(obj)` — for JSON-LD (the above + `&` → `\u0026`)
- `sanitizeUrl(s)` — passes only http/https via the WHATWG URL parser. Scheme validation for external product links
- `escapeHtml` is designed to be called only once, inside `htmlHead`, avoiding double escaping
- `withCsp(html)` adds a `Content-Security-Policy` meta tag right after the charset on every page, as the last step on the page's final text (after `localizeToJa` and `minifyHtml`), because it lists the sha256 of each inline `<script>` on that page. The policy is `default-src 'none'` with `script-src`, `style-src`, `img-src` and `connect-src` limited to the site's own origin, and `base-uri` and `form-action` set to `'none'`. Inline scripts carry no attributes, and templates and inserted markup use neither `style=` attributes nor inline event handlers (`tests/csp.test.js`). A meta tag cannot carry `frame-ancestors`

### Accessibility (UI)
- Before changing the product search box, the page structure, the tables, the highlight marks or motion, read "Accessibility" in [docs/site-internals.md](docs/site-internals.md)
- Dark mode follows `prefers-color-scheme` (no toggle). Every colour is a token on `:root`, redefined in the dark block. `tests/color-tokens.test.js` checks that no colour literal stands outside the token blocks, that both themes define the same tokens, and that the text and background pairs meet WCAG AA in both themes

### Build invariants
- A slug collision fails fast at build time with `Error('Slug collision: ...')` (a guard before generating product pages)
- A header row that does not match `COLUMNS` fails fast at build time with `Error('xlsx header mismatch: ...')` (see "Data source")
- `BASE_PATH` is normalized by trimming + collapsing consecutive slashes
- `diffClass` suppresses highlighting unless both sides are numeric (prevents showing a false winner when one side is missing). It is embedded in compare.js and runs on the client
- Highlighting in the comparison view applies where a number wins: the larger one for I/O counts, sample rate, bit depth, gain range and DR, and the lower one for THD+N (its dB figure) and EIN. Two THD+N cells whose dB and percent figures rank them in opposite orders mark neither side. `tests/xlsx-numeric-cells.test.js` checks that the THD+N and EIN cells have the form this reads. Price depends on the buyer's values, so it is not highlighted
- Numeric range strings are compared by their upper end (the maximum gain). A range and a single figure mark neither side: a gain range stated only as its width is a single figure, which is not the same quantity as the upper end. The canonical form is the signed `"x to y"` (`"-18 to +70"` / `"+10 to +65"` / `"0 to +60"`), with `−∞` as the lower end where the manual states it (`"−∞ to +58"`); the parser also accepts the old forms (`"0-65"` / `"-18-65"`). New cells do not use the hyphen form, because the hyphen is easily read as a minus sign
- The spec summary sentence on product pages (`specSummary`) is generated only from existing xlsx data (never filled in by guessing)
- The only exception to the rule against guessing is a separate hardware cost estimate below the product specification table. Keep it out of the price card, specifications, metadata, comparison data, index and hubs. Disclose comparison part numbers, price sources, quantity basis, check dates, editable rates and all site assumptions within that section. Read product-specific assumptions from Hardware Assumptions. Never branch on model or slug. Omit absent functions and leave unsupported costs unpriced. Invalid records still fail the build. See [the decision](docs/decisions/site.md) and [the method](docs/hardware-cost.md).
- og images keep the order "draw every canvas → `encode("jpeg")` all at once" per batch (8 items), and must not be rewritten into sequential awaits (a constraint of @napi-rs/canvas on darwin arm64)

### Multilingual (/ja/ + hreflang)
- `/` holds the English pages and `/ja/` their Japanese mirror. `<html lang>` decides the language of the text
- **`/ja/` pages never redirect.** When no choice is saved and the browser language is not Japanese, they show a notice with a link to the English page and a button that keeps Japanese
- English pages redirect to the same page under `/ja/` when the saved choice is Japanese, or when no choice is saved and the browser language is Japanese
- Before changing page text (`aria-label`, screen reader text and titles included), links, `<html lang>`, the redirect, the notice, the language toggle or `localizeToJa()`, read "Languages" in [docs/site-internals.md](docs/site-internals.md)

### Product catalog / data updates
- What is listed: current IFs + USB/streaming mixers (digital mixers with a built-in USB audio interface included) + streaming devices. **Pro Dante/MADI/AVB/converter/PCIe-class gear is deliberately kept to a minimum** (e.g. the Ferrofish A32pro and VERTOpro, the RME Digiface AVB and Digiface Ravenna, and the MOTU M64 are not listed)
- The data work runs with skills. Each holds its own scope, procedure and prohibitions:
  - update-data: a request to update the data as a whole (「データを更新」). The operator's request is the instruction to merge that cycle's pull request; it does not carry over to the next cycle
  - discover-products: finding unlisted or discontinued products. `brand-inventory.json` beside it records the brands checked and the products the operator decided to keep out
  - verify-products: checking specs against the official product pages, with the pipeline in `tools/verify/` (design and operating procedure in tools/verify/README.md)
  - collect-measurements: collecting the links of the Measurement Reports column
- Before changing any cell of the xlsx outside a skill, read "Cell format conventions" in `.claude/skills/verify-products/SKILL.md`
- For the Measurement Reports column, the rule 「出典に小売・レビューサイトを使わない」 (do not use retail or review sites as sources) in the global rules' `start-here.md` 「Claude の振る舞い」 is overridden only for measurement data within review sites (APx benches in ASR's review threads, bench tests within Sound on Sound reviews, etc.). Subjective reviews, buying guides, retail pages and videos without measurements are not used as sources
- Collect hardware evidence only on an explicit request, with discover-products step 4c and "Hardware-only verification" of verify-products. Before every write of hardware records to the workbook, Hardware Assumptions included, check all six reference prices as item 6 of step 4c says, on analog.com first. Disclose the source of each rate, keep unverified prices out of published estimates and keep unconfirmed evidence out of the workbook. <a id="hardware-reference-price-override"></a>For hardware estimate comparison rates only, that same rule on retail and review sites is overridden only for the “Analog Devices Inc Direct Manufacturer” listing on Findchips when analog.com cannot be read and the operator approves the fallback for that run. This override never applies to product evidence
- The rows a change writes to the xlsx are verified in the change's worktree before its pull request is merged, because the merge publishes the site. A row that cannot be read is named in the pull request instead ([the decision](docs/decisions/catalog.md#updating-the-data))
- Removing a model (discontinued) is done only after confirming the evidence (any of: a 301/404 of the official page, a discontinued notice, the official discontinued list, a distributor's price list/announcement + the operator's consent)
- Unpublished measurements (DR/THD+N/EIN) are left blank (never filled in by guessing)
- The reference price, I/O count, sample rate and bit depth columns hold numbers, checked by `tests/xlsx-numeric-cells.test.js`. The gain range, DR and EIN columns also hold text that reads as a number; `tools/verify/apply-corrections.js` writes a corrected value there as a number when the number reads the same
- Every tool that writes the xlsx is a dry run without `--apply`. `--apply` runs only after the operator agreed to the changes. The one exception is stage 2 of update-data, which stages the proposed new rows in the cycle's worktree before it asks, and does not commit them. The first sheet is written only through `tools/write-first-sheet.js`, not with exceljs's `writeFile`. Read the comment at the top of a tool before using it
- When a model is renamed or removed, reconcile its Brand/Model keys on all six hardware sheets: the build stops on a hardware record without a catalog row. For a removed model run `tools/remove-hardware-rows.js` after `tools/apply-product-changes.js`

### Hosting: GitHub Pages
- Runs just by setting Source to "GitHub Actions" in the repository's Settings → Pages
- No AWS (S3, CloudFront, IAM) needed at all
- Limits: 1GB site size, 100GB/month bandwidth. With dynamic comparison, size is proportional to the number of products (O(n))
- Leaving old comparison URLs (/compare/...) as 404 is correct (consistent with Google's official guidance). Do not block /compare/ in robots.txt (it would prevent the 404 from being confirmed). Do not use the URL removal tool either

### Build triggers (GitHub Actions)
- No schedule trigger (checked by `tests/workflow-schedule.test.js`). In a public repository, a workflow that has a schedule is disabled entirely when there are no commits for 60 days, and then it does not start on push / manual runs either. Scheduled runs themselves are not counted as activity. The only thing a build without data changes alters is the Last updated date in the footer
- Manual (`workflow_dispatch`)
- Push to the main branch (only files that affect the build output: `data/audio_interfaces.xlsx` / `src/**` / `package.json` / `package-lock.json` / the workflow itself)
  - Changes to files that do not affect the build output, such as `tests/**` or `AGENTS.md`, do not trigger it
  - A merge that Dependabot auto-merge makes does not start it. Such an update reaches the site on the next push that changes one of these files, or on a manual run
- `build-deploy.yml` runs `npm ci` → `npm run build` → `npm test` and uploads and deploys the site only when the tests pass on the commit and the site it built (the suites that read `dist/` skip when it does not exist)
- Every `uses:` of a workflow or an action file that names another repository is pinned as `@<sha> # vX.Y.Z` (the global rules' `rules-ci.md` 「CI / GitHub Actions / インフラ」), checked by `tests/workflow-pins.test.js`
- Required checks on main: `workflow-tests-main`, `test` and `auto-merge`. Before changing a workflow, an action file, `.github/dependabot.yml` or a required check, and when one of these checks fails or does not run, read [docs/ci.md](docs/ci.md)
- A pull request that changes `workflow-checks-main.yml` or `tests/workflow-*.test.js` fails `workflow-tests-main`. Remove that required check from main temporarily, then merge

### Test infrastructure
- `tests/*.test.js` run with `node:test` + `node:assert`
- The test script in `package.json` runs serially with `--test-concurrency=1` (together with the build.js import-time side-effect guard)
- `src/build.js` runs the build only when it is the entry point (`import.meta.url === pathToFileURL(process.argv[1]).href`), so importing it does not run the build. It exports the helpers its tests use at its end, with a leading underscore (`_slugify`, `_sanitizeUrl`, `_parseNumeric`, etc.). Tests import these functions and keep no copies of them
- The two bash scripts under `.github/tests/` are not part of `npm test`; `.github/workflows/workflow-checks-test.yml` runs them on PRs that change the files they cover and on pushes to main
- What each test covers is in "Tests" of `README.md` (`README.ja.md` in Japanese). Read that section before changing a test, and keep both files in step with the tests

## SEO policy

- **Search traffic for comparison queries ("A vs B") is not a goal**: a comparison has no page of its own to index
- Indexed: index + products + brand hubs + category hubs (× en/ja)
- Implemented: meta description on every page / OGP + og:image (1200×630 share cards, summary_large_image) / self-referencing canonical / hreflang (en/ja/x-default) / sitemap.xml (every indexed URL) / robots.txt (allows every path and names the sitemap) / custom 404.html (noindex, static guidance links only, automatic redirects forbidden) / JSON-LD (ItemList on brand and category pages; product pages carry none, see [the decision](docs/decisions/site.md#presentation)) / spec summary sentences on product pages (machine-generated, more unique text)
- The social share card of the comparison view is the site-wide og:image (`og/site.jpg`), because a comparison has no page of its own to carry another card
- GSC's 404 report is aggregated over a window of the past month
