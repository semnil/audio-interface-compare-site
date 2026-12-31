# tools/verify — automatic product spec verification pipeline

> 日本語版は [README.ja.md](README.ja.md) を参照してください.

Verifies each model in `data/audio_interfaces.xlsx` (every column except Measurement Reports) against the official page at its Product Page URL, and reports the discrepancies. A redesign reflecting the lessons from the first run in 2026-07 (interruptions midway, data contamination caused by lost temporary files, and models left unverified by bot protection).

## Overall flow

Three stages: stage 1 = a scan of every item (broadly, with an inexpensive model), stage 2 = examination of discrepancies only (a different model + the manual's original text required, to eliminate false positives), stage 3 = automatic sorting and resolving questions with the operator.

```mermaid
flowchart TD
    A[export-products.js\nxlsx → work/products/*.json] --> B[Stage 1: workflow.js via Workflow\nargs: workDir + ids\noptional: concurrency/model/effort]
    B --> C[Agent: 1 product = 1 agent\nfetch official page → verify\nwrite result to work/results/product-NNN.json]
    C --> D[validate-results.js\ncheck result files against actual xlsx values]
    D -->|invalid moved to results-invalid/| D
    D --> E{missingIds empty?}
    E -->|No: incomplete items remain| B
    E -->|Yes| L[Main session: open the failed rows a site refused\nin the operator's Chrome through Claude in Chrome\nwrite work/results/product-NNN.json]
    L -->|rows still unreadable stay failed| F[export-contested.js\nextract mismatches to work/contested/\nknown holds/unit differences excluded, prices isolated]
    F --> G[Stage 2: recheck-workflow.js via Workflow\ndifferent model + manual/PDF original text required\nwrite verdicts to work/rechecks/]
    G --> M[Main session: check the items refused by the site\nin the operator's Chrome through Claude in Chrome\nupdate their verdicts in work/rechecks/]
    M --> H[partition-rechecks.js\nxlsx_correct → automatic hold, appended to known-holds.json\npage_correct/judgement needed → question candidates]
    H --> I[Stage 3: confirm with the operator via AskUserQuestion\npresent original-text quotes + proposed corrections]
    I --> J[write the decisions as a\ncorrections JSON for the round]
    J --> K[apply-corrections.js dry-run → consent → --apply\napply to xlsx → export, re-verify changed rows only\nbefore the pull request is merged]
    K --> A
```

For a large cycle like the first one (hundreds of discrepancies), the bulk review with `propose-corrections.js` + `build-report.js` (discrepancy table = model/column/proposed correction/reason for change/value before, progress in work/review-state.json) can be used instead of stage 2. On either path, settled decisions are recorded in corrections-gen.py and applied with apply-corrections.js.

## Design for resilience to interruption (against resource shortages and usage limits)

- **Checkpoint = result file**: each agent writes `work/results/product-NNN.json` itself when it finishes verifying. Even if the workflow itself or the session dies, completed items remain as files. The workflow's return value is only a progress summary; the files are the authoritative data.
- **A work area that does not disappear**: `work/` is inside the repository (outside git). The per-session scratchpad under /tmp disappears when the session restarts, so it is not used (in the first run, 273 files were lost → agents rebuilt rows from the xlsx on their own → contamination shifted by one row occurred).
- **Recovery does not depend on caches**: on resuming, `validate-results.js` computes `nextIds` from the presence and soundness of the result files, and only those ids are passed to `workflow.js` for a re-run. It can recover even when the Workflow tool's `resumeFromRunId` cache cannot be used (another session, after a script change).
- **Serial execution by default**: an interruption loses only the 1 item in progress. It can be parallelized with `args.concurrency` (a worker-pool scheme. An interruption loses at most concurrency items in progress, all recovered via validate → nextIds). The upper limit on concurrent runs is the Workflow runtime's allowance = min(16, CPU cores − 2).
- **Circuit breaker**: if agents fail `maxConsecFail` times in a row in completion order (default 5), the items not yet started are cut off. This avoids pointlessly failing all remaining items while a usage limit is in effect. After the limit lifts, the stage that was cut off continues from where it stopped (stage 1: validate → nextIds; stage 2: the ids in contested-index.json minus those already in rechecks/). The cut-off's log line ends with the last failure (the message of an error `agent()` threw, a null return, or a missing input file), and the return value lists the message of each thrown error in `agentErrors` with its idx, so a cause that would come back on restart can be told from a usage limit.
- **Model/effort selection**: `args.model` / `args.effort` set the model and effort per agent (inherited from the session when omitted). Verification is a mechanical task, so a lower model is acceptable. Note that validate detects contamination but cannot detect missed discrepancies (false negatives).

## Fetch ladder and the refusal rule

Agents try fetching in the following order and leave a log of the attempts in the result's `attempts`:

1. WebFetch
2. `curl -s --compressed` with curl's own User-Agent (no browser User-Agent or other headers that pretend to be a browser) and without `-L`: curl prints the status and the redirect target, and the agent requests the target only when its host is not on the lists below
3. headless Chrome (`--headless=new --dump-dom --virtual-time-budget=15000`, no `--user-agent`) — only for a page that answered without a refusal or a redirect (Chrome follows a redirect by itself) but renders its specs with JavaScript
4. A headless Chrome screenshot (`--headless=new --screenshot=<path> --window-size=1280,2000 --virtual-time-budget=20000`, no `--user-agent`) — only for a page fetched without a refusal that states its values only in images. The image is read with the Read tool; values that could be read are used for verification, and items that cannot be read are recorded as unconfirmed (not_stated)
5. On 404/redirect, search for the correct page from sitemap.xml on the same official domain and links on the 404 page (record the correct URL as `wrong_page`)
6. The Specifications page on the same official site, datasheet/manual PDFs (parsed with `pdftotext -layout`), from a host that has not refused. For Supported OS, whatever the product page states: the user guide or manual, and any compatibility table or support article of the official site that names the operating systems or devices, searched for iPhone, iPad, Android and Chromebook (a product page often names only computers while these name phones and tablets). An operating system named only for a control, remote or editor app is not counted, unless the maker says that the app and USB audio run at the same time over the same USB connection. This step makes at most 4 fetches in total, those for Supported OS included
7. Only when the domain of the listed URL has been retired, an official domain owned by the same brand (e.g. focusritepro.com → focusrite.com). Retail and review sites are forbidden

Stage 2 (`recheck-workflow.js`) uses 1 to 3 and, only when every official site fails, the Wayback Machine copy of the same official URL, never of a URL whose host refused.

In both stages, agents save each permitted PDF and its acquisition record under `work/pdf-inbox/` before extracting text. The main session follows the [PDF archive procedure](../../.claude/skills/verify-products/pdf-archive.md) to preserve originals, update the indexes and check their links, and [preserves the research records](../../.claude/skills/verify-products/research-records.md) even when no PDF was saved, before removing the worktree. Only verified duplicates covered by the operator's cleanup instruction may be removed from Downloads.

**Refusal rule**: no step gets past a site's refusal. A refusal is an answer that keeps automated clients out: HTTP 403 or 429, a Cloudflare "Just a moment" page or any other challenge or interstitial, a CAPTCHA, a "security verification", "access denied" or bot-check page. Once a host refuses an agent, the agent fetches nothing more from that host for that row — no other method, browser User-Agent, headless Chrome, reader or cache proxy (r.jina.ai or any other), archived copy of the page (the Wayback Machine or any other), screenshot, or waiting until a challenge passes — and records the row as `failed` (stage 2: the item as `judgement_required` with "refused by the site" in its note).

**Hosts that refused before**: `REFUSED_DOMAINS` (each with its subdomains) and `REFUSED_HOSTS` at the top of `workflow.js` and `recheck-workflow.js` list the hosts that refused automated requests in earlier runs. The prompts of both stages tell the agents to send them no request, also as the target of a redirect (curl runs without `-L`, and a redirect target is checked before it is requested), and to record a page on one of them as `not fetched (refused in an earlier run): <URL>`, so a run does not ask each of those hosts again row by row. After a run, add every host that refused in it to both scripts in the same change (`tests/verify-known-refusals.test.js` checks that the two scripts list the same hosts, sorted). A 403 to a URL the agent guessed is not a refusal (cdn-data.motu.com answered S3 `AccessDenied` for file names that do not exist, and static.roland.com 403 for guessed manual paths), and a refusal reached through a redirect counts for the host that refused (www.prismsound.com redirects to prismsound.io). The lists were first drawn from the records up to 2026-12-19, which leave off two hosts that refused in one run and served every automated request of the runs after it: rode.com and mackie.com.

Those rows are then checked by the main session, not by agents, in the operator's own Chrome through the Claude in Chrome extension, one row at a time in one tab, and their result files are written in the usual schema with `Chrome (operator's browser, Claude in Chrome): <URL> → <result>` lines in `attempts`. Claude never completes a challenge or CAPTCHA there: the operator passes it, or the row stays `failed`. The procedure is in "Pages a site refuses" of the verify-products skill. Rows that cannot be read there either stay `failed`, and the report lists them in its "Could not be fetched / unverified" section, stating that this does not mean the data is wrong.

## Contamination prevention and soundness validation

- Agent rule: **if the input file cannot be read, do not verify and finish with `failed`** (rebuilding rows from the xlsx or other sources is forbidden). Copy the input file's values into `brand` / `model` (proof of origin).
- `validate-results.js` checks every result file against the actual xlsx values:
  - whether the copied brand/model match the corresponding row (detects verifying a different row = contamination)
  - whether the `xlsx_value` quoted in a mismatch is consistent with the corresponding row's actual value
  - wording that suggests missing input or rebuilding (warning)
- Invalid files are moved to `work/results-invalid/`, automatically treated as incomplete, and re-verified on the next run.

## Operating procedure

```bash
# 1. Generate the input from the xlsx (safe to re-run. Always re-run when the xlsx is updated.
#    Old results of rows whose verified columns (every column except Measurement Reports) changed since the previous export are automatically moved to results-retired/ and become re-verification targets.
#    When rows were added, removed or reordered, the result and recheck files first follow their Brand + Model to the new idx,
#    and those of removed rows go to results-retired/ and rechecks-retired/)
node tools/verify/export-products.js

# 2. Start the Workflow in Claude Code (ids: everything the first time, state.json's nextIds when resuming)
#    Workflow({ scriptPath: "<repo>/tools/verify/workflow.js",
#               args: { workDir: "<repo>/tools/verify/work", ids: [...],
#                       concurrency: 8, model: "sonnet", effort: "high" } })
#    concurrency / model / effort are optional (when omitted: serial / inherited from the session / inherited from the session)

# 3. Soundness validation and computing the incomplete ids
node tools/verify/validate-results.js

# 4. Repeat 2-3 until nextIds (= missingIds) is empty.
#    failed (refused by the site, etc.) may remain: they are not in nextIds. Check them in the operator's Chrome
#    ("Fetch ladder and the refusal rule"); the rows still failed after that are listed in the report as unverified.
#    Add --retry-failed / --include-partial only when you want to retry failed / partial that were not refusals
#    (the old results of those targets are moved to results-retired/ and put into nextIds). Neither sends back a result a site
#    refused ("refused by the site" in its notes, or an attempt that ended in HTTP 403 / 429, a challenge or a CAPTCHA),
#    nor one the check in the operator's Chrome read: it stays the current result, and validate lists it as kept

# 5. Stage 2: examine only the discrepancies to eliminate false positives (the standard path), after the rows stage 1 left
#    failed because a site refused them have been checked in the operator's Chrome (4 above)
node tools/verify/export-contested.js             # extract mismatches to work/contested/.
#    Discrepancies that are known holds (work/known-holds.json) or only unit differences are excluded automatically,
#    and Reference Price discrepancies are isolated in work/price-diffs.json (to the report's bulk-decision section)
#    → Workflow({ scriptPath: "<repo>/tools/verify/recheck-workflow.js",
#                 args: { workDir: "<repo>/tools/verify/work",
#                         ids: <the array in work/contested-index.json>,
#                         concurrency: 2, model: "<a model different from stage 1>", effort: "high" } })
#    The parallelism of stage 2 is capped at 2 (fixed in the script). Parsing manual PDFs + headless Chrome
#    is memory-heavy, and a higher parallelism can bring down the whole Claude Code process
#    Agents must consult the manual/datasheet PDF, and for each contested column return
#    a verdict (xlsx_correct / page_correct / judgement_required) + an original-text quote + a proposed correction

# 6. Stage 3: sorting and resolving questions. First check the judgement_required items whose note says "refused by the site"
#    in the operator's Chrome and update their verdicts in work/rechecks/product-NNN.json ("Fetch ladder and the refusal rule")
node tools/verify/partition-rechecks.js           # → work/corrections-recheck.json + draft questions
#    It reads only the current examination (ids in contested-index.json, files written after it; leftovers of an earlier
#    cycle are skipped). xlsx_correct becomes an automatic hold (no question needed) and is appended to work/known-holds.json
#    with the cell value (excluded automatically from the next cycle on while the cell keeps that value; an earlier automatic hold of the same model and column gets the new value). Only page_correct / judgement_required go to AskUserQuestion per model
#    (original-text quote + proposed correction + apply correction/no change). Write the operator's decisions as a corrections
#    JSON for the round ([{ idx, column, current, proposed }]); a permanent "no change needed" the operator decides is appended
#    to known-holds.json as { brand, model, column, note }.
#    Do not re-run corrections-gen.py as a whole: it rewrites known-holds.json from its KNOWN_HOLDS list plus the holds in the
#    current corrections-recheck.json, so every other entry is lost (on 2026-10-10 a re-run shrank known-holds.json from 99 to 44),
#    and the entries it writes carry no value, so they cover their column whatever the cell holds

# 7. Applying to the xlsx (requires the operator's consent) and confirming consistency
node tools/verify/apply-corrections.js tools/verify/work/corrections-round<N>.json          # dry-run
node tools/verify/apply-corrections.js tools/verify/work/corrections-round<N>.json --apply  # after consent
node tools/verify/export-products.js              # old verification results of changed rows are moved aside automatically → re-verify only those rows to confirm consistency,
#    in the worktree of the change and before its pull request is merged (verify-products "Creating proposed corrections and applying them to the xlsx")
```

Pre-lint (optional): `node tools/verify/lint-columns.js` detects contradictions between xlsx columns (S/PDIF optical > number of optical ports, ADAT ch not a multiple of 8, etc.) without agents.

### Bulk-review path for large cycles (when there are hundreds of discrepancies, such as the first run)

```bash
# 5'. Creating proposed corrections (when there are high-confidence discrepancies, do this before generating the report)
node tools/verify/propose-corrections.js          # --all also includes low
#    → edit proposed (the raw text stated on the page) in work/corrections-proposal.json into the
#      "corrected cell value" in the xlsx cell format, and save it as work/corrections-edited.json:
#      [{ idx, brand, model, column, confidence?, current, proposed, note?, hold?, unreviewed?, missing? }]
#      - brand / model: apply-corrections.js rejects an entry whose brand / model is not the row at idx
#      - proposed: the corrected cell value. "" blanks the cell (the convention for not equipped / not applicable / unpublished is blank, not 0 or No)
#      - note: a supplement shown in the report / hold: the reason to hold off applying (skipped by apply)
#      - unreviewed: awaiting the operator's confirmation (skipped by apply. Removed by the boundary update of review-state)
#      - missing: a mark for entries from filling blanks (rendered in the report's "Candidates for filling blanks — unconfirmed" section)
#      - Bulk corrections not derived from discrepancies (unifying formats, applying row merges, filling blanks, etc.) can also be added with the same schema
#        (their confidence keys do not match, so they do not appear in the report's discrepancy tables and only take effect in apply)
#    The progress of the operator's review is in work/review-state.json
#    ({ highReviewedUntilIdx, lowReviewedUntilIdx, missingReviewedUntilIdx }).
#    build-report.js hides discrepancy rows in the range already reached and shows only those not yet confirmed.
#    Of missing_in_xlsx (filling blanks), items that cannot be converted mechanically are output as pending to
#    work/missing-pending.json, and build-report.js renders only the pending ones in the "Stated on the official page but blank in the xlsx — held" section

# 6'. Generating the report (product-page-verification-report.md at the repository root. Outside git,
#    regenerated and overwritten on every update, and deleted once the verification cycle is complete)
#    The column layout of the discrepancy tables (the value after the change goes on the left) and the display rules follow what build-report.js generates
#    (operational details in the "Report" section of .claude/skills/verify-products/SKILL.md).
#    Matches with known holds (known-holds.json) are excluded automatically, and price discrepancies are split into a separate section
node tools/verify/build-report.js

# 7'. Applying to the xlsx is the same as step 7 of the standard path (pass corrections-edited.json)
```

When a run is cut off by a usage limit, the procedure is the same: after the limit lifts, restart stage 1 via validate → nextIds, and stage 2 with the ids in contested-index.json minus those already in rechecks/.

To run completely from 0 (from a state with no results), move the existing `work/results/` to `work/results-archive-<date>/` before entering step 1 (validate computes every item as missingIds).

## Schema of the result files (work/results/product-NNN.json)

| Key | Content |
|---|---|
| brand / model | Copy of Brand / Model from the input file (for origin validation) |
| fetch_status | ok / partial / wrong_page / failed |
| attempts | Fetch attempt log (an array of "method: URL → result") |
| sources | URLs of the pages actually used for verification |
| mismatches | { column, xlsx_value, page_value, confidence: high/low, evidence } |
| not_stated | Names of columns that could not be confirmed from the page |
| missing_in_xlsx | Items with a published value on the page where the xlsx is blank (up to 6) |
| notes | Verification sources and caveats (3 sentences or fewer) |

## Schema of the examination results (work/rechecks/product-NNN.json)

| Key | Content |
|---|---|
| brand / model | Copy of the contested input (for origin validation) |
| fetch_status | ok / partial / failed |
| attempts / sources / notes | Same as the result files |
| verdicts | { column, verdict: xlsx_correct/page_correct/judgement_required, reason: page_omission/marketing_simplification/unit_difference/counting_convention/page_error/xlsx_error/ambiguous, quote (original-text quote + URL), proposed?, note? } |

## Directory structure

```
tools/verify/
├── README.md              ← this document
├── README.ja.md           ← Japanese version of this document
├── lib.js                 ← shared helpers for node scripts (STATUSES/plain/readHeaders/scanResults, etc. The 2 Workflow scripts cannot import it, so they are out of scope)
├── export-products.js     ← xlsx → work/products/*.json
├── workflow.js            ← stage 1: scan of every item (for the Workflow tool. Not run with node)
├── validate-results.js    ← soundness validation, computing nextIds (work/state.json)
├── export-contested.js    ← stage 2 input: extracts mismatches to work/contested/ (known holds/unit differences excluded, prices isolated)
├── recheck-workflow.js    ← stage 2: examination of contested items (for the Workflow tool. Not run with node)
├── partition-rechecks.js  ← stage 3 input: sorting verdicts → work/corrections-recheck.json + draft questions
├── lint-columns.js        ← pre-lint of consistency between columns (no agents needed)
├── build-report.js        ← report generation (known holds excluded automatically, prices in a separate section, pending/applied removals matched by the saved names in removals.json, unaffected by idx shifts)
├── propose-corrections.js ← generates xlsx correction proposals from mismatches (for the bulk review of large cycles)
├── apply-corrections.js   ← applies an agreed correction list to the xlsx (dry-run by default)
└── work/                  ← work area outside git
    ├── pdf-inbox/         ← PDFs and acquisition records by stage and product
    ├── products/          ← verification input (JSON per product)
    ├── results/           ← verification results (the authoritative checkpoints)
    ├── results-invalid/   ← where results rejected by validation are moved
    ├── results-retired/   ← where old results replaced by a retry or an xlsx update are moved
    ├── contested/         ← stage 2 input (only models with contested items. export-contested recreates it every time)
    ├── rechecks/          ← stage 2 results (checkpoints)
    ├── rechecks-retired/  ← where stage 2 results of rows removed from the xlsx are moved
    ├── contested-index.json      ← target ids of stage 2
    ├── price-diffs.json          ← isolated reference-price discrepancies (the report's bulk-decision section)
    ├── known-holds.json          ← permanent suppression of known holds (the authoritative copy. partition-rechecks.js appends the automatic holds with the cell value they cover)
    ├── corrections-recheck.json  ← stage 3 sorting result (automatic holds + unreviewed proposed corrections. Intermediate output)
    ├── rows-full.json     ← every xlsx row (idx 0 = sheet row 2)
    ├── state.json         ← validate's tallies, nextIds
    ├── corrections-proposal.json ← correction proposals from propose-corrections.js (raw text stated on the page)
    ├── corrections-gen.py        ← script accumulating proposed corrections and the operator's decisions of the bulk-review path (FIX/HOLD/KNOWN_HOLDS/rounds, etc.). Re-running it rewrites known-holds.json from its KNOWN_HOLDS plus the current corrections-recheck.json holds
    ├── corrections-edited.json   ← output of corrections-gen.py (inserted into the report + apply input. Do not edit directly)
    ├── corrections-round*.json   ← the operator's decisions for each round (output of gen. Apply input)
    ├── review-state.json         ← the idx the operator's review has reached (the range already reached is omitted from the report)
    └── missing-pending.json      ← items of filling blanks that cannot be converted mechanically and await the operator's decision
```
