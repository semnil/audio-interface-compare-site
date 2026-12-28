# Audio Interface Compare Site

## Project overview

A spec comparison site for audio interfaces. Product pages and hub pages are statically generated from an xlsx spreadsheet, and comparisons are rendered dynamically on the client side through fragment URLs. Served for free on GitHub Pages.

In 2026-07 the static generation of comparison pages (every pair, 67,340 pages, dist 1.0GB) was abolished entirely. This responds to Google's indexing assessment of those pages, the crawl budget and GitHub Pages' 1GB limit; SEO for comparison queries is deliberately given up (the history comes from the GSC analysis).

- **Override of the global CLAUDE.md's 「ドキュメント」 language rule**: this file is written entirely in English, and human-facing documents are written in English, each with a Japanese counterpart beside it (`<name>.ja.md`, e.g. `README.md` / `README.ja.md`, `tools/verify/README.md` / `tools/verify/README.ja.md`). The skills under `.claude/skills/` are agent instructions and are written in English only, with no Japanese counterpart; the Japanese phrases in their `description` and the `prompt` of their evals stay in Japanese, because they are what the operator types. Commit messages and PR titles/bodies are in English, keeping the existing conventional-commit prefixes (`fix:` / `feat:` / `docs:` / `ci:` / `chore(deps):`). The site's own Japanese (the `/ja/` mirror and `i18n.js`) is product UI, not documentation — see "Multilingual (/ja/ + hreflang)"

## Architecture

```mermaid
flowchart LR
  root["audio-interface-compare-site/"]
  root --> wfBuild[".github/workflows/build-deploy.yml<br>GitHub Actions (on push / manual run, builds, tests and deploys to GitHub Pages)"]
  root --> wfMain[".github/workflows/workflow-checks-main.yml<br>Required check workflow-tests-main on every PR (action pinning check. Uses the default branch's definition via pull_request_target)"]
  root --> wfTest[".github/workflows/workflow-checks-test.yml<br>Runs the fixture tests of the check's fetch step and the auto-merge workflow test"]
  root --> wfCi[".github/workflows/ci.yml<br>npm ci, npm run build, npm test on every PR (no deploy). Required check test on main"]
  root --> wfIssue[".github/workflows/issue-auto-assign.yml<br>Adds semnil to new issues; pull requests run the assignment tests"]
  root --> testIssue[".github/tests/issue-auto-assign.test.cjs<br>Exercises the assignment shell with a fake gh, including exclusions and API errors"]
  root --> wfAuto[".github/workflows/dependabot-auto-merge.yml<br>Schedules auto-merge on Dependabot PRs whose update is a semver patch or minor and that are one verified Dependabot commit at the head. Required check auto-merge on main"]
  root --> testSh[".github/tests/workflow-checks-test.sh<br>Fixture test itself (bash + yq)"]
  root --> testAm[".github/tests/dependabot-auto-merge-test.sh<br>Test of the auto-merge decision against a fake gh (bash + yq + jq)"]
  root --> readme["README.md / README.ja.md<br>Overview of the site, building, tests and data maintenance (English / Japanese)"]
  root --> decisions["docs/decisions/<br>Current conventions (site.md: the site and its documents, catalog.md: the catalog and its verification. English / Japanese)"]
  root --> gitignore[".gitignore<br>node_modules/, dist/, .claude/* (skills/ tracked, skills/*-workspace/ excluded), tools/{verify,discover,measurements}/work/, work/, product-page-verification-report.md"]
  root --> pkg["package.json<br>Node 20 || >=22, dependencies: exceljs, @napi-rs/canvas (og:image generation)"]
  root --> xlsx["data/audio_interfaces.xlsx<br>Catalog (last column Measurement Reports) and six separate hardware sheets"]
  root --> buildJs["src/build.js<br>Build script (generates JSON, static HTML, compare.js and og images from the xlsx)"]
  buildJs --> cost["src/hardware-cost/<br>Workbook validation, estimation, rendering and calculator"]
  root --> costDocs["docs/hardware-*.md<br>Workbook columns and estimation method (English / Japanese)"]
  root --> skills[".claude/skills/<br>Operational skills (update-data: the whole data update cycle through the merge, verify-products: spec verification, discover-products: new product detection with the inventory of the brands checked (brand-inventory.json), collect-measurements: Measurement Reports collection. *-workspace/ is outside git)"]
  root --> tools["tools/<br>xlsx migration scripts (apply-product-changes.js: adding/removing rows, update-xlsx.js: appending Measurement Reports, add-rca-columns.js: adding the RCA columns, write-first-sheet.js: writes their first sheet back into the xlsx, remove-hardware-rows.js: removing the hardware rows of removed models)"]
  tools --> research["hardware.js<br>Export hardware research targets and audit staged observations"]
  tools --> verify["verify/<br>Automatic product spec verification pipeline (see README.md / README.ja.md. work/ is outside git)"]
  tools --> discover["discover/work/<br>Work area of new product detection (catalog audit) (outside git. Procedure in .claude/skills/discover-products)"]
  tools --> measurements["measurements/work/<br>Work area of measurement report collection (outside git. Procedure in .claude/skills/collect-measurements)"]
  root --> tests["tests/<br>Test suite based on node:test"]
  root --> dist["dist/<br>Generated output (gitignored)"]
  dist --> distIndex["index.html<br>Top page (product selection UI + search + dynamic comparison view + browse paths)"]
  dist --> distAssets["style.css / i18n.js / compare.js<br>Shared CSS, multilingual (lang-driven), client-side comparison renderer"]
  dist --> costAssets["hardware-cost.css / hardware-cost.js<br>Only for product pages with estimates"]
  dist --> distJson["products.json<br>JSON of all product data (data source for search + dynamic comparison)"]
  dist --> distSitemap["sitemap.xml<br>(index + products + hubs) × (en + ja)"]
  dist --> distRobots["robots.txt / 404.html<br>Sitemap line only / custom 404 (no automatic redirect, noindex)"]
  dist --> distOg["og/<br>og:image share cards as JPEG (site.jpg, products/, brands/, categories/)"]
  dist --> distProducts["products/{slug}/<br>Individual product pages (one per product)"]
  dist --> distHubs["brands/{slug}/ , categories/{slug}/<br>Per-brand and per-category hub pages"]
  dist --> distJa["ja/<br>Japanese mirror (index, products/, brands/, categories/)"]
```

## Key design decisions

### Static site generation + client-side dynamic comparison
- `node src/build.js` generates all HTML from the xlsx in one pass
- No framework. The only dependencies are exceljs + @napi-rs/canvas (the one native dependency allowed, for drawing text on og:image). These two are declared as an exception to the zero-external-dependencies rule in the global conventions' 「技術スタック」. The `overrides` in package.json address vulnerabilities in transitive dependencies of exceljs: `uuid: ^14.0.0` (GHSA-w5hq-g745-h8pq), `glob: ^14.0.6` (GHSA-c6wh-w8c3-cv3g. archiver-utils asks for glob 7, which has no fixed release, and calls only `glob.sync`. Under glob 14, minimatch 11, its brace-expansion 5 and the lru-cache 11 of path-scurry declare `20 || >=22` in their `engines`) and `unzipper: ^0.12.5` (GHSA-2756-j7rr-9464. exceljs asks for 0.10 and calls only `Parse`, in its streaming reader). The build and the tests load glob and unzipper when they load exceljs but call neither (the xlsx is read through JSZip), so a change to either is checked only by calling `glob.sync` and `Parse` directly
- **Static generation of comparison pages is abolished entirely**. Comparisons are rendered in the browser by `compare.js` through the fragment URL `/#a={slug}&b={slug}` on index
  - Crawlers do not treat fragments as separate URLs, so the crawl targets are limited to index + products + hubs
  - `compare.js` is generated by embedding build.js's helpers (escapeHtml / sanitizeUrl / displayValue / renderMeasurements / parseNumeric / diffClass / fmtPrice / cellFor) via `.toString()` (a single source of truth. Depends on build.js running as plain ESM. Turning into '[native code]' is asserted at build time, and equivalence is guaranteed by a vm smoke test)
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
- `safeJsonForScriptLD(obj)` — for JSON-LD (the above + `&` → `&`)
- `sanitizeUrl(s)` — passes only http/https via the WHATWG URL parser. Scheme validation for external product links
- `escapeHtml` is designed to be called only once, inside `htmlHead`, avoiding double escaping
- `withCsp(html)` adds a `Content-Security-Policy` meta tag right after the charset on every page, as the last step on the page's final text (after `localizeToJa` and `minifyHtml`), because it lists the sha256 of each inline `<script>` on that page. The policy is `default-src 'none'` with `script-src`, `style-src`, `img-src` and `connect-src` limited to the site's own origin, and `base-uri` and `form-action` set to `'none'`. Inline scripts carry no attributes, and templates and inserted markup use neither `style=` attributes nor inline event handlers (`tests/csp.test.js`). A meta tag cannot carry `frame-ancestors`
- Preventing side effects: `src/build.js` uses the guard `import.meta.url === pathToFileURL(process.argv[1]).href` so that importing it does not run the build

### Accessibility (UI)
- The product selection UI follows the WAI-ARIA 1.2 Combobox (Editable with List Autocomplete) pattern
  - The input has `role="combobox"` + `aria-controls/autocomplete/expanded/activedescendant`
  - The listbox has `tabindex="-1"` (suppresses Chromium's implicit focus on scroll containers)
  - Each option is a `<button role="option">` + only the `disabled` attribute (aria-disabled is redundant, so it is not added)
  - Each item is wrapped in `.product-item-wrap`, with a "Specs ↗" link absolutely positioned at the right edge (`tabindex="-1"`, separated from the selection action with `stopPropagation`)
  - Keyboard: ArrowUp/Down/Home/End/Enter/Escape are consolidated on the input. Ignored during IME composition (`e.isComposing`). The option they reach carries the `active` class, which draws the keyboard focus ring while the focus stays on the input
  - After search filtering, the active option is restored by slug
- skip-link, `<main id="main">`, `<caption class="sr-only">` + `scope="col"/"row"` on tables, ✓ + `<span class="sr-only">Better value</span>` on highlighted cells
- `prefers-reduced-motion` support
- Dark mode follows `prefers-color-scheme` (no toggle). Every colour is a token on `:root`, redefined in the dark block. `tests/color-tokens.test.js` checks that no colour literal stands outside the token blocks, that both themes define the same tokens, and that the text and background pairs meet WCAG AA in both themes

### Build invariants
- A slug collision fails fast at build time with `Error('Slug collision: ...')` (a guard before generating product pages)
- A header row that does not match `COLUMNS` fails fast at build time with `Error('xlsx header mismatch: ...')` (see "Data source")
- `BASE_PATH` is normalized by trimming + collapsing consecutive slashes
- `diffClass` suppresses highlighting unless both sides are numeric (prevents showing a false winner when one side is missing). It is embedded in compare.js and runs on the client
- Highlighting in the comparison view applies where a number wins: the larger one for I/O counts, sample rate, bit depth, gain range and DR, and the lower one for THD+N (its dB figure) and EIN. Two THD+N cells whose dB and percent figures rank them in opposite orders mark neither side. `tests/xlsx-numeric-cells.test.js` checks that the THD+N and EIN cells have the form this reads. Price depends on the buyer's values, so it is not highlighted
- Numeric range strings are compared by their upper end (the maximum gain). A range and a single figure mark neither side: a gain range stated only as its width is a single figure, which is not the same quantity as the upper end. The canonical form is the signed `"x to y"` (`"-18 to +70"` / `"+10 to +65"` / `"0 to +60"`), with `−∞` as the lower end where the manual states it (`"−∞ to +58"`); the parser also accepts the old forms (`"0-65"` / `"-18-65"`)
- The spec summary sentence on product pages (`specSummary`) is generated only from existing xlsx data (never filled in by guessing)
- The only exception to the rule against guessing is a separate hardware cost estimate below the product specification table. Keep it out of the price card, specifications, metadata, comparison data, index and hubs. Disclose comparison part numbers, price sources, quantity basis, check dates, editable rates and all site assumptions within that section. Read product-specific assumptions from Hardware Assumptions. Never branch on model or slug. Omit absent functions and leave unsupported costs unpriced. Invalid records still fail the build. See [the decision](docs/decisions/site.md) and [the method](docs/hardware-cost.md).
- og images keep the order "draw every canvas → `encode("jpeg")` all at once" per batch (8 items), and must not be rewritten into sequential awaits (a constraint of @napi-rs/canvas on darwin arm64. The global conventions' 「開発環境」)

### Multilingual (/ja/ + hreflang)
- Languages are separated by URL: `/` = English (lang="en"), `/ja/` = Japanese (lang="ja"). The body's translation language is decided by `<html lang>`, not navigator.language (navigator.language is invisible to Googlebot). navigator.language is consulted only by the first-visit language redirect (one-way, en→ja) and the language notice on /ja/ pages, both below
- i18n.js works from `<html lang>` and exposes `window.__i18n.apply(root)` (compare.js uses it to translate dynamically inserted DOM)
- The texts only screen readers read are translated too: an `aria-label` through `data-i18n-aria-label` (a key of the same dictionary), `.sr-only` text through `data-i18n` or `data-i18n-label`, and the labels the index script builds through its `isJa`. The `<title>` takes its Japanese text from `data-i18n-label` as well (`titleJa` of `htmlHead`), and `compare.js` sets the tab title of a comparison by `__i18n.isJa`; `og:title` stays English. `tests/ja-page-texts.test.js` checks the texts for screen readers, the headings and the tab titles of every `/ja/` page and of a rendered comparison, except the language notice below, which is English on purpose
- The Japanese version is generated by `localizeToJa()` post-processing the English HTML: the lang attribute, the /ja/ prefix on internal page links (products/brands/categories/home/comparison fragment), making canonical / og:url self-referencing, the inline PAGE_BASE of index, and replacing the language toggle (langToggle() is the single source of truth). **Required patterns have their counts verified by mustReplace, failing the build fast** (a countermeasure to the fragility of regex post-processing). For products with an estimate, a second call to `productPage` renders the Japanese estimate at build time before this pass. The remaining body text is translated on the client by i18n.js (it always fires with lang=ja, so Googlebot also sees Japanese)
- Assets (style.css / i18n.js / compare.js / products.json / og/ and the optional hardware-cost.css / hardware-cost.js) are shared between languages (served from the root). The localizeToJa patterns do not mismatch thanks to the distinct file names
- hreflang (en / ja / x-default=en) is output into the static HTML by htmlHead. The same set for each en/ja pair
- A language toggle at the top right of the header (en page → 「日本語」, ja page → "English"). A click saves the choice to localStorage (`aicmp-lang`. Namespaced because github.io shares one origin) and its link follows the current query and fragment, so a comparison stays open across the switch
- **First-visit language redirect (asymmetric)**: a head snippet on en pages does location.replace to the same path under /ja/ (preserving search/hash) when "the saved choice is ja" or "there is no saved choice + navigator.language=ja". It does not fire on the /ja/ side — sending Googlebot (en locale) to / when it renders /ja/ would break the /ja/ index. Not included in 404.html (avoids soft 404s / loops). For Googlebot the condition does not hold on en pages either (navigator=en), so it does not affect the index of either language
- **Language notice on /ja/ pages**: /ja/ pages do not redirect. When no choice is saved and navigator.language is not ja, i18n.js inserts an English notice above the header with a link to the English page (`View in English`, saves `en`) and a button (`Keep Japanese`, saves `ja` and removes the notice, after which en pages redirect to /ja/ as above). It is not in the static HTML. It appears in Googlebot's rendering of /ja/ (navigator=en), so it carries `data-nosnippet`
- 404.html is English only (GitHub Pages fixes 404.html at the root, so a /ja/ version cannot be served)

### Product catalog / data updates
- What is listed: current IFs + USB/streaming mixers (digital mixers with a built-in USB audio interface included) + streaming devices. **Pro Dante/MADI/AVB/converter/PCIe-class gear is deliberately kept to a minimum** (e.g. the Ferrofish A32pro and VERTOpro, the RME Digiface AVB and Digiface Ravenna, and the MOTU M64 are not listed)
- A request to update the data as a whole (「データを更新」) is operated with the update-data skill: it detects new and discontinued products, verifies the added models, any row whose specs it corrects and the rows an earlier cycle left unverified (not the whole catalog), collects the Measurement Reports links of every model, asks the operator once for every listing, removal, correction and link of the cycle, then applies them and opens, has reviewed and merges the pull request. The operator's request is the instruction to merge that cycle's pull request; it does not carry over to the next cycle
- Collect hardware evidence only on an explicit request using discover-products step 4c and verify-products hardware-only verification. Check all six reference prices before each hardware write. Use analog.com first and follow step 4c for any approved fallback. Disclose the source of each rate and keep unverified prices out of published estimates. <a id="hardware-reference-price-override"></a>For hardware estimate comparison rates only, the global conventions' 「Claude の振る舞い」 rule 「出典に小売・レビューサイトを使わない」 (do not use retail or review sites as sources) is overridden only for the “Analog Devices Inc Direct Manufacturer” listing on Findchips when analog.com cannot be read and the operator approves the fallback for that run. This override never applies to product evidence. Ordinary data updates reconcile Brand/Model keys across all six hardware sheets on renames and removals. Keep unconfirmed evidence out of the workbook.
- Detecting new products (finding unlisted models → collecting specs → adding rows → connecting to verification → collecting measurement reports) is operated with the discover-products skill (work area tools/discover/work/). It checks the brands outside the catalog in every run; the brands checked, and the products the operator decided to keep out, are recorded in `.claude/skills/discover-products/brand-inventory.json`
- Removing a model (discontinued) is done only after confirming the evidence (any of: a 301/404 of the official page, a discontinued notice, the official discontinued list, a distributor's price list/announcement + the operator's consent)
- Unpublished measurements (DR/THD+N/EIN) are left blank (never filled in by guessing)
- The canonical form of the preamp gain range column is the signed `x to y` (e.g. `-18 to +70`, `+10 to +65`, `0 to +60`). Models with no published range (only the gain span is stated) keep a single value. Hyphen-separated (`0-65`) is easily confused with negative values, so it is not used for new entries
- The RCA Input / RCA Output columns (unbalanced RCA jacks, counted separately from line inputs/outputs) were added by `tools/add-rca-columns.js` and exist both in build.js's COLUMNS and in the xlsx
- `tools/apply-product-changes.js` applies row additions/removals in bulk (the `REMOVALS` set + new-rows JSON). The default is a dry-run that lists the rows it would remove and add, and it writes the xlsx only with `--apply`. **Rows are cleared one at a time from the end**. exceljs's bulk delete `spliceRows(2, N)` is not used, because of a defect where it misfires and the rows double
- The reference price, I/O count, sample rate and bit depth columns hold numbers, checked by `tests/xlsx-numeric-cells.test.js`. The gain range, DR and EIN columns also hold text that reads as a number; `tools/verify/apply-corrections.js` writes a corrected value there as a number when the number reads the same
- `tools/update-xlsx.js` writes the Measurement Reports column idempotently and additively (overwrites only models where a URL was found, keeps existing ones), independent sources first and `Manufacturer` links after them. The default is a dry-run (a per-model write preview), and it writes the xlsx only with `--apply` (the same consent gate as `tools/add-rca-columns.js` / `tools/verify/apply-corrections.js`)
- The four tools that write the first sheet of the xlsx (`tools/verify/apply-corrections.js`, `tools/update-xlsx.js`, `tools/apply-product-changes.js`, `tools/add-rca-columns.js`) write it through `tools/write-first-sheet.js`, not exceljs's `writeFile`, which writes every part again: it moves the strings of the hardware sheets into the shared string table and reorders the style table. Only the first sheet's part changes, and the shared string table when a new string is written or the number of cells that use it changes: new strings are appended, so the strings already there keep their numbers, and the table's `count` is set to the shared string cells of every sheet. Every other part keeps its bytes. A write the file's own tables cannot carry (a cell style the style table lacks, a hyperlink, comment or drawing in the first sheet, a changed defined name that refers to it) stops without writing, and the result is read back and compared, cell by cell, with the first sheet exceljs wrote before the file is replaced (`tests/write-first-sheet.test.js`)
- `tools/remove-hardware-rows.js` removes the rows of removed models from the six hardware sheets, after `tools/apply-product-changes.js` removed them from the first sheet: the build stops on a hardware record without a catalog row. The rows below move up with their hyperlinks, and only the parts of the sheets that lose rows change. The default is a dry-run, and it writes the xlsx only with `--apply` (`tests/remove-hardware-rows.test.js`)
- Collecting measurement reports (the Measurement Reports column) is operated with the skill collect-measurements (work area tools/measurements/work/). Independent third-party benches (ASR/APx, ProSound RMAA, measurement YouTube channels〈Julian Krause, etc.〉, Sound on Sound bench, small labs) take priority, falling back to the manufacturer's published figures only when there are none. For this column, the global conventions' 「Claude の振る舞い」 rule 「出典に小売・レビューサイトを使わない」 (do not use retail or review sites as sources) is overridden only for measurement data within review sites (APx benches in ASR's review threads, bench tests within Sound on Sound reviews, etc.). Subjective reviews, buying guides, retail pages and videos without measurements are not used as sources. Avoid generation/model-number mismatches (reusing measurements of an older Gen or a sibling model). When something that cannot be read directly behind a JS gate, such as a video, is adopted indirectly, leave a confidence flag (`verification: indirect` + corroboration)
- `tools/verify/` is a pipeline that automatically verifies the specs of every model against the official product pages (design and operating procedure in tools/verify/README.md). The rows a change writes to the xlsx are verified in the change's worktree before its pull request is merged, so a changed value is verified before the merge publishes it; a row that cannot be read is named in the pull request instead ([the decision](docs/decisions/catalog.md#updating-the-data)). Result files are saved as checkpoints in tools/verify/work/results/, and after an interruption it resumes from the nextIds of tools/verify/validate-results.js. The verification report (product-page-verification-report.md at the repository root) is outside git; it is regenerated and overwritten on every update (the version is identified by the generation time in the header, and only the latest remains) and deleted once the verification cycle is complete. Model names of pending/applied removals are matched and displayed by the saved names (brand/model) in tools/verify/work/removals.json, not depending on idx, which shifts when rows are deleted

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
- `build-deploy.yml` runs `npm ci` → `npm run build` → `npm test` and uploads and deploys the site only when the tests pass on the commit and the site it built (the suites that read `dist/` skip when it does not exist)
- Pinning of workflow `uses:` (the global conventions' 「CI / GitHub Actions / インフラ」) is checked by `tests/workflow-pins.test.js`. It parses the YAML with yq and confirms that the values of `jobs.<id>.uses` / `jobs.<id>.steps[*].uses` and of `runs.steps[*].uses` in `action.yml` / `action.yaml`, together with the comment on the same line, have the form `@<sha> # vX.Y.Z` (yq can be swapped via the environment variable `YQ`. Required in CI; when yq is not available locally, the tests that use yq are skipped). The root of what is checked is the environment variable `WORKFLOW_ROOT` (the repository root when unset). A failure of it prints its entries with every `##[` broken apart; `tests/pins-output.test.js` runs it against an unpinned `uses` with `##[` in its value and in its comment and checks that none is left in what it prints
- On every PR, `.github/workflows/workflow-checks-main.yml` (job `workflow-tests-main`, a required check on main) runs `tests/workflow-*.test.js`. It runs on `pull_request_target` and uses the default branch's version of both the workflow definition and the tests (GitHub always reads the `pull_request_target` definition from the default branch, so a PR cannot change the check that judges it). The PR's workflow and action files are fetched from the head commit via the GitHub API (git trees / blobs) and placed in `WORKFLOW_ROOT`; the PR's code is neither checked out nor executed. Each `gh api` call of that fetch is made up to three times, ten seconds apart, and the step fails on a call whose third attempt failed. It fails when: a path in the head tree has a control character or `##[` (the runner reads a line break, and `##[` anywhere in a line, as the start of a workflow command; what the fetch step prints of a pull request goes behind a fixed prefix with every `##[` broken apart); a workflow or action file uses a YAML anchor (an alias is read where its anchor is, which is not where a `uses` is checked); something other than a regular file (a symbolic link, etc.) is among the fetched files; there is an action file name not written in lowercase (`Action.yml`, etc. A case-insensitive file system opens it as `action.yml`); the path, mode or blob SHA of this check's files (`workflow-checks-main.yml` and `tests/workflow-*.test.js`, the environment variable `PROTECTED_PATTERN`) do not match the default branch; a workflow step or composite Action step has a `./` reference (it resolves against the runner's workspace. Actions in the same repository are referenced with `$/`, and job-level reusable workflows are read from the same commit as the caller with either `./` or `$/`); the path of a local `./` or `$/` reference contains characters other than `A-Z a-z 0-9 . _ -` and `/`, or a component that is empty, `.`, `..` or ends in `.`; any component on the way to the target matches a symbolic link (`120000`) or submodule (`160000`) in the git tree (matched ignoring ASCII case, with non-ASCII components of those paths treated as matching any component). When changing this check's files, temporarily remove main's required check and then merge (no bypass is configured). The required checks do not require the branch to be up to date with main (`strict_required_status_checks_policy: false`): a PR merges on the checks of its own head even when main moved forward, and `build-deploy.yml` runs the tests on the merged commit before it deploys. In public repositories `pull_request_target` is disabled from 2026-11-02 without an explicit allow policy, so an Actions allow policy targeting this workflow is set (Settings → Actions → Policies). Dependabot's github-actions updates ignore `actions/checkout` and `actions/setup-node`, which this check uses, and those two are bumped by hand by replacing the SHA and the comment
- On every PR, `.github/workflows/ci.yml` (job `test`, a required check on main) runs `npm ci` → `npm run build` → `npm test`. The build is given no `BASE_PATH` or the like, and nothing is deployed
- On a Dependabot PR whose update is a semver patch or minor and whose only commit is the head, written by `dependabot[bot]`, committed by GitHub (web-flow) and with a verified signature, `.github/workflows/dependabot-auto-merge.yml` (job `auto-merge`, a required check on main) schedules auto-merge (merge commit) pinned to the head commit it read, and for other update types (also when fetch-metadata fails, and then the check still passes) or any other commit history it cancels the earlier schedule. A run whose head is no longer the PR's head changes nothing, and the runs for one PR run one at a time; the group keeps up to 100 waiting runs (`queue: max`) and cancels one that arrives while 100 wait. It fails when it cannot read the PR's commits, its head or the schedule. It makes each `gh` call up to three times, ten seconds apart, and fails on a call whose third attempt failed. Before each attempt to cancel the schedule it reads the head and the schedule again, so an attempt made after a wait leaves a newer head, and a schedule already cancelled, alone. On other PRs it skips the steps and reports success. A merge by auto-merge is done by `GITHUB_TOKEN`, and the push to main does not start `build-deploy.yml`. Dependency updates reach the site on the next push that changes a build-target file or on a manual run

### Test infrastructure
- `tests/*.test.js` run with `node:test` + `node:assert`
- The test script in `package.json` runs serially with `--test-concurrency=1` (together with the build.js import-time side-effect guard)
- `src/build.js` exports the helpers its tests use at its end, with a leading underscore (`_slugify`, `_sanitizeUrl`, `_parseNumeric`, etc.). Importing it does not run the build (the entrypoint guard), so tests import these functions and keep no copies of them
- The two bash scripts under `.github/tests/` are not part of `npm test`; `.github/workflows/workflow-checks-test.yml` runs them on PRs that change the files they cover and on pushes to main
- What each test covers is in "Tests" of `README.md` (`README.ja.md` in Japanese). Read that section before changing a test, and keep both files in step with the tests

## SEO policy (making the comparison pages dynamic, 2026-07)

- **SEO for comparison queries ("A vs B") is given up**. The static comparison pages for every pair (67,340 pages) were damaging the quality assessment — Search Console reported far more of them as "Crawled - currently not indexed" than as indexed — so they were abolished entirely
- Indexed: index + products + brand hubs + category hubs (× en/ja)
- Implemented: meta description on every page / OGP + og:image (1200×630 share cards, summary_large_image) / self-referencing canonical / hreflang (en/ja/x-default) / sitemap.xml (every indexed URL) / robots.txt (Sitemap line only) / custom 404.html (noindex, static guidance links only, automatic redirects forbidden) / JSON-LD (ItemList on brand and category pages; product pages carry none, see [the decision](docs/decisions/site.md#presentation)) / spec summary sentences on product pages (machine-generated, more unique text)
- The social share card of the comparison view is the site-wide og:image (`og/site.jpg`) (per-pair OGP disappeared with the static pages, which the policy accepts)
- GSC's 404 report is aggregated over a window of the past month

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
Main columns: Brand, Model, Category, Reference Price (USD), Mic Preamps, Combo Inputs,
Line Inputs, RCA Input, Hi-Z Inputs, ADAT Input, Optical Ports/S/PDIF (Coax / Optical)/AES Input, Analog Main Output, Analog Line Output,
RCA Output, Headphone Output, ADAT Output, Optical Ports/S/PDIF (Coax / Optical)/AES Output, Phantom Power, Max Sample Rate,
Max Bit Depth, Connection, MIDI I/O, Loopback, DSP Effects, Direct Monitoring,
Preamp Gain Range, DR Input, DR Output, DR Input (Unknown), DR Output (Unknown), DR (Unknown Conditions), THD+N Mic Input (1kHz), THD+N Output (1kHz),
THD+N Mic Input (Unknown), THD+N Output (Unknown), THD+N (Unknown), EIN (A-weighted), EIN (Unknown), Supported OS, Bundled Software, Notes, Product Page URL,
Measurement Reports (the final column).

The `Measurement Reports` column holds markdown links (`[label](url) / ...`) to pages publishing each product's objective
measurements (RMAA / ASR's APx bench / manufacturer's published figures / Sound on Sound, etc.). `renderMeasurements()` in `build.js`
allows only http(s) via `sanitizeUrl`, escapeHtml's both the label and the URL, and converts them into external links (`target="_blank" rel="noopener noreferrer"`).
It is rendered as the final row of the audio performance group on individual product pages (at build time) and in the dynamic comparison view (the same function embedded in compare.js). Products with no data collected show `—`.
