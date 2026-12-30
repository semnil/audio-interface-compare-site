# Audio Interface Compare Site

> 日本語版は [README.ja.md](README.ja.md) を参照してください.

The source of **Audio Interface Comparator** (<https://ai-compare.semnil.com/>, Japanese at <https://ai-compare.semnil.com/ja/>), a site for comparing the specs of audio interfaces, USB/streaming mixers and streaming devices side by side — mic preamps, inputs and outputs, audio performance (DR / THD+N / EIN), connection and price.

The build generates product pages and indexes by brand and category from a single spreadsheet. The browser reads the two product identifiers from the part of the URL after `#` (`/#a={slug}&b={slug}`) and renders the comparison locally. GitHub Pages serves the static files. The comparison needs no backend server.

## How it works

- **Estimated hardware cost breakdown** appears in a separate section below the specifications for products with hardware records. Each row discloses the applicable comparison parts, prices, sources, dates and site assumptions. For assumed circuit counts, both modes show alternative subtotals and differences at the same rates as the chart. The price card and specifications stay unchanged. See [the method](docs/hardware-cost.md) and [workbook columns](docs/hardware-columns.md).
- **Data**: `data/audio_interfaces.xlsx` (the "Audio Interfaces" sheet, one row per product). The final column, Measurement Reports, links to pages that publish objective measurements of each product
- **Build**: `src/build.js` reads the spreadsheet and writes the whole site to `dist/` — product pages, hub pages, `products.json`, `compare.js` (the client-side comparison renderer), `sitemap.xml`, the og:image share cards, and the Japanese mirror under `/ja/`
- **Dependencies**: exceljs (reading the spreadsheet) and @napi-rs/canvas (drawing the share cards) only. No framework

## File layout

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
  root --> internals["docs/site-internals.md / docs/ci.md<br>The Japanese pages and accessibility / the checks on pull requests (English / Japanese)"]
  root --> gitignore[".gitignore<br>node_modules/, dist/, .claude/* (skills/ tracked, skills/*-workspace/ excluded), tools/{verify,discover,measurements}/work/, work/, product-page-verification-report.md"]
  root --> pkg["package.json<br>Node 20 || >=22, dependencies: exceljs, @napi-rs/canvas (og:image generation)"]
  root --> xlsx["data/audio_interfaces.xlsx<br>Catalog (last column Measurement Reports) and six separate hardware sheets"]
  root --> buildJs["src/build.js<br>Build script (generates JSON, static HTML, compare.js and og images from the xlsx)"]
  buildJs --> cost["src/hardware-cost/<br>Workbook validation, estimation, rendering and calculator"]
  root --> costDocs["docs/hardware-*.md<br>Workbook columns and estimation method (English / Japanese)"]
  root --> skills[".claude/skills/<br>Operational skills (update-data: the whole data update cycle through the merge, verify-products: spec verification, discover-products: new product detection with the inventory of the brands checked (brand-inventory.json), collect-measurements: Measurement Reports collection. *-workspace/ is outside git)"]
  root --> tools["tools/<br>xlsx migration scripts (apply-product-changes.js: adding/removing rows, update-xlsx.js: writing the Measurement Reports column, add-rca-columns.js: adding the RCA columns, write-first-sheet.js: writes their first sheet back into the xlsx, remove-hardware-rows.js: removing the hardware rows of removed models)"]
  tools --> research["hardware.js<br>Export hardware research targets and audit staged observations"]
  tools --> verify["verify/<br>Automatic product spec verification pipeline (see README.md / README.ja.md. work/ is outside git)"]
  tools --> discover["discover/work/<br>Work area of new product detection (catalog audit) (outside git. Procedure in .claude/skills/discover-products)"]
  tools --> measurements["measurements/work/<br>Work area of measurement report collection (outside git. Procedure in .claude/skills/collect-measurements)"]
  root --> tests["tests/<br>Test suite based on node:test"]
  root --> dist["dist/<br>Generated output (gitignored)"]
  dist --> distIndex["index.html<br>Top page (product selection UI + search + dynamic comparison view + browse paths)"]
  dist --> distAssets["style.css / i18n.js / compare.js<br>Shared CSS, multilingual (lang-driven), client-side comparison renderer"]
  dist --> costAssets["hardware-cost.css / hardware-cost.js<br>Only for product pages with estimates"]
  dist --> distJson["products.json<br>JSON of all product data (data source for dynamic comparison)"]
  dist --> distSitemap["sitemap.xml<br>(index + products + hubs) × (en + ja)"]
  dist --> distRobots["robots.txt / 404.html<br>Allows every path and names the sitemap / custom 404 (no automatic redirect, noindex)"]
  dist --> distOg["og/<br>og:image share cards as JPEG (site.jpg, products/, brands/, categories/)"]
  dist --> distProducts["products/{slug}/<br>Individual product pages (one per product)"]
  dist --> distHubs["brands/{slug}/ , categories/{slug}/<br>Per-brand and per-category hub pages"]
  dist --> distJa["ja/<br>Japanese mirror (index, products/, brands/, categories/)"]
```

## Building

Requires Node.js 20, or 22 or later (CI uses Node 22).

```bash
npm ci
npm run build      # writes the site to dist/
npm run preview    # serves dist/ at http://localhost:3000
```

| Environment variable | Effect |
|---|---|
| `BASE_PATH` | Prefix of every link, for serving from a subdirectory (e.g. `/repo-name/`). Defaults to `/` |
| `DIST_DIR` | Output directory. Defaults to `dist/` |
| `SITE_URL` | Absolute site URL used for OGP, canonical and the sitemap |
| `CUSTOM_DOMAIN` | Writes `dist/CNAME` for serving from a custom domain |

## Tests

```bash
npm test
```

The tests use `node:test`. The workflow checks parse YAML with [yq](https://github.com/mikefarah/yq); when yq is not installed they are skipped locally (point the `YQ` environment variable at a yq binary to run them). The tests of the built site skip when `dist/` does not exist, so run `npm run build` first; CI builds before it tests.

### What the tests cover

- `tests/hardware-stages.test.js` checks independent stage counts, common converters, switched and bidirectional sockets, inserts, internal signals, click outputs, evidence, rejection of incomplete circuit records, and conversion ranges that preserve the comparison chip count in both modes. It also checks separate evidence for assumed stages and joint changes in alternative designs. For analogue mixer sends, the research audit and workbook loader require matching diagram citations and enforce the source and driver limits. For auxiliary microphones the tests check the fixed main preamp count against the catalog, the socket and switch evidence, and the cost of separate amplification and conversion. For an internal effect return they check that each design costs the same for mono and stereo, and reject a change in comparison chip count even in an alternative.
- `tests/hardware-research.test.js` checks the read-only batch audit, coverage, missing values, duplicate or competing sources, common sources for length and width/depth pairs without height and routing references.
- `tests/hardware-cost.test.js` checks the six hardware worksheets, the role and circuit dropdowns, validation coverage for populated hardware cells, incomplete sets of enclosure assumptions, rates, sources and dates in both method documents, exclusion of unverified prices from the catalog, adapter charges, phantom power and recording media labels, dimension citations, the optional length column, both horizontal pair labels and their costs, cited exclusions for missing height or footprint, evidence locations and PDF page numbers, disclosure, routing, unavailable functions and prices, malformed records, share order, rounding, editing and reset. It compares four fixture pages in both languages byte for byte outside the estimate and its assets, plus `products.json` and `compare.js`. It checks that a reprint of an earlier manual has separate current sources and a visible label in both languages. For a guide-only configuration it checks the two sources, guide citations for the signal paths and stages, and the cost of an extra driver on the same jack in both price modes. For the two TRRS phone layouts it checks socket ownership, evidence for uncertain paths, complete circuit alternatives and the cost differences at edited rates. `tests/color-tokens.test.js` checks all twelve slice tokens against the surface in both themes at 3:1 or better.
- `tests/entrypoint-guard.test.js` checks that `src/build.js` runs the build only as the entry point: a child process that imports it gets the exports, and neither the messages nor the output of a build appear
- `tests/spec-summary.test.js` checks that the summary sentence of a product page takes the input and output dynamic range from the A-weighted columns first and from the columns without a stated weighting next, and names DR (Unknown Conditions) only when neither side has a figure
- Many tests come from audits: the a11y contract, JSON-LD escaping, the canonical URL contract, script load order (PAGE_JA → i18n.js → compare.js), slug collisions, the sanitize URL probe, etc.
- `.github/tests/workflow-checks-test.sh` (bash + yq) runs the fetch step of `workflow-checks-main.yml` against fixture git trees returned by a fake `gh`, and checks the verdicts and failure reasons for references that should pass (ordinary `$/` references, job-level `./` / `$/` reusable workflows, the state with unrelated symbolic links and submodules present) and references that should fail (a step's `./`, `./` into another repository checked out into the workspace, submodules, symbolic links, case-changed references, `..`, characters outside the allowed set), for both workflow steps and composite Action steps. It also makes each of the three `gh api` calls fail once, twice and every time, with a fake `sleep` recording the waits: a failed call is made again, a third failure fails the step, and what a failed attempt printed stays out of the fetched file. Further cases: a path with a control character and a file with a YAML anchor fail the step, and an action file under a directory whose name starts with `-` is fetched as a path. An anchor on a key fails the step like one on a value, a file whose name `yq` would quote is fetched under its own name, and no path a fixture wrote is a workflow command in what the step prints. It is not part of `npm test`; `.github/workflows/workflow-checks-test.yml` runs it on PRs that change these files and on pushes to main. The pinning check lives in `tests/workflow-pins.test.js`, so the workflow declares `WORKFLOW_CHECK_STEP=absent` to skip the unpinned-reference cases (workflow steps, composite Action steps) (in a run without the declaration, the test fails if the check step is not found)
- `.github/tests/dependabot-auto-merge-test.sh` (bash + yq + jq) checks that `dependabot-auto-merge.yml` reports on every PR (only `pull_request`, with no filter; no condition on the job; its two steps limited to `dependabot[bot]`; a failure of the metadata step lets the job go on to the deciding step; the runs for one PR share a concurrency group that queues its waiting runs (`queue: max`), and the workflow itself has none), then runs its deciding step against a fake `gh` that answers the PR's commit list, head and schedule from fixtures, for each metadata outcome: auto-merge is scheduled only for a patch or minor fetch-metadata classified that is one verified commit at the head, written by `dependabot[bot]` and committed by GitHub, every other case cancels an earlier schedule, except a run whose head is no longer the PR's head, which changes nothing, and a failure to read the commits, the head or the schedule fails the step; a `gh` call that fails is made again after a ten-second wait, which a fake `sleep` records in place of waiting, and the step fails on a call whose third attempt failed; an attempt to cancel the schedule after a wait follows a fresh read of the head and the schedule. `.github/workflows/workflow-checks-test.yml` runs it on PRs that change those files and on pushes to main
- `tests/deploy-gate.test.js` (yq) checks that `build-deploy.yml`'s build job runs `npm test` after `npm ci` and `npm run build` and before the upload, with no condition and no `continue-on-error`, that the deploy job needs the build job and has no condition of its own, and that `ci.yml` runs `npm test` after `npm run build` (each of these, when broken, was measured by mutation to fail it)
- `tests/export-products-retire.test.js` runs a copy of `tools/verify/export-products.js` against a fixture spreadsheet under the ignored `work/` and checks that a change only in Measurement Reports keeps the verification result, a change in a verified column retires it, `products/*.json` leaves Measurement Reports out (the column list is `UNVERIFIED_COLUMNS` in `tools/verify/lib.js`), and that when rows are added or removed the result and recheck files follow their Brand + Model (`followRowKeys` in the same file, matching names in the form validate-results.js uses), also on a run after an interrupted one
- `tests/partition-rechecks.test.js` checks that `tools/verify/partition-rechecks.js` reads only the current examination (ids in `contested-index.json`, files written after it) and appends `xlsx_correct` verdicts to `known-holds.json` once with the cell value, giving an earlier automatic hold whose cell changed the new value; `tests/known-holds.test.js` checks that such a hold stops covering the discrepancy in `export-contested.js` and `build-report.js` once the cell changes; `tests/apply-corrections-row.test.js` checks that `tools/verify/apply-corrections.js` rejects an entry whose brand / model is not the row at its idx and writes a pure number as a number, keeping text in Brand / Model / Category and for a value that would read differently (`-127.0`); `tests/update-xlsx-order.test.js` checks that `tools/update-xlsx.js` writes independent measurement sources before the `Manufacturer` links, and labels the links of Belles Ondes and Frieve with the lab's name instead of the host name; `tests/validate-results-retry.test.js` checks that `--retry-failed` / `--include-partial` of `tools/verify/validate-results.js` retire a timeout or a 404 but keep a result a site refused ("refused by the site" in its notes, or an attempt that ended in HTTP 403 / 429, a challenge or a CAPTCHA) or that the check in the operator's Chrome read as the current result. They run copies of the scripts on fixtures under `work/`. `tests/verify-workflow-errors.test.js` runs `tools/verify/workflow.js` and `tools/verify/recheck-workflow.js` under node with stand-ins for the Workflow tool's hooks, and checks that a run keeps the message of each error `agent()` threw in `agentErrors` and that the circuit breaker's log line names the last failure (a thrown error, a null return, or a missing input file). It also checks that the prompts assign separate PDF directories under `workDir/pdf-inbox/` for each stage and product. `tests/verify-known-refusals.test.js` runs the same two scripts with a stand-in agent and checks that their prompts tell the agents the same refused hosts, as sorted host names with none under a listed domain, and that neither prompt runs curl with `-L` or `--location`, which would request a redirect target before the agent checks its host
- `tests/write-first-sheet.test.js` runs `tools/write-first-sheet.js` on a copy of `data/audio_interfaces.xlsx` under `work/`. It checks that a write changes only the first sheet's part, and the shared string table too when the value is a new string, which is appended so that the earlier entries keep their numbers, or when a cell that uses the table is added or cleared; that the table's `count` equals the shared string cells of every sheet after each write; that every other part keeps its compressed bytes and its place; that a style the style table has under another number is written with the table's number; and that a style the table lacks, or a hyperlink in the first sheet, stops the write and leaves the file as it was. It also checks that no file under `tools/` other than that one writes the xlsx with exceljs's `writeFile` or `writeBuffer`
- `tests/remove-hardware-rows.test.js` runs `tools/remove-hardware-rows.js` on `data/audio_interfaces.xlsx` in memory, with the first and the last model of the Hardware sheet, one with `&` and one with `|` in its name taken out of its catalog. It checks that only the hardware rows of those models go, that the rows below move up with their cell addresses and hyperlinks, that each remaining relationship belongs to a hyperlink, and that every other part keeps its bytes; and that a model that still has a catalog row, a model without a hardware row, merged cells, conditional formatting, a filter that ends at another row, and a cell or hyperlink in a form the tool does not read each stop it. It also runs the command line on a copy of the workbook, and checks that only `--apply` writes
- Dynamic comparison, hubs, multilingual and og images: `compare-js.test.js` (syntax, embedding and wiring of the client-side comparison renderer, the tab title while a comparison is open and after it, and the price format the pages share), `hub-pages.test.js` (hub internal links, ItemList), `i18n-hreflang.test.js` (/ja/ generation, hreflang cross-annotation, language toggle), `lang-notice.test.js` (runs i18n.js against a stand-in DOM: when the notice on /ja/ pages appears, its link and button, and the language links preserving the query and fragment), `ja-page-texts.test.js` (the `aria-label` and `.sr-only` texts, the headings and the tab titles are in Japanese on every /ja/ page, in the product list and in a rendered comparison), `og-images.test.js` (og image generation, meta tag wiring)

## Maintaining the data

Collect hardware evidence only on explicit request. Routine updates reconcile product keys on the six hardware sheets when models are renamed or removed (`tools/remove-hardware-rows.js` removes the rows of a removed model).

- `tools/verify/` — verifies every product's specs against its official product page ([tools/verify/README.md](tools/verify/README.md))
- `tools/*.js` — scripts that add or remove spreadsheet rows, add columns, and write the Measurement Reports column
- `.claude/skills/` — Claude Code skills for running the whole data update through the merged pull request (`update-data`), finding unlisted products (`discover-products`), running the verification (`verify-products`) and collecting measurement reports (`collect-measurements`)

## Deployment

`.github/workflows/build-deploy.yml` builds, runs the tests on the built site, and deploys to GitHub Pages on a push to `main` that changes the spreadsheet, `src/`, the package files or the workflow itself, and on a manual run. A merge that Dependabot auto-merge makes does not start it; such an update reaches the site on the next push that changes one of these files, or on a manual run. The checks a pull request must pass are in [docs/ci.md](docs/ci.md).

## Feedback

Report a problem or a wrong spec in [Issues](https://github.com/semnil/audio-interface-compare-site/issues). Without a GitHub account, use the form linked from [#8](https://github.com/semnil/audio-interface-compare-site/issues/8).
