---
name: verify-products
description: Operational skill for the tools/verify pipeline, which automatically verifies the product specs in data/audio_interfaces.xlsx against the official product pages. Always use this skill for requests about verifying product data, checking the verification state, recovering from an interruption or generating the report, such as 「スペック照合」 (spec verification), 「製品データを検証」 (verify product data), 「照合を再開/続き」 (resume/continue verification), 「未照合の再試行」 (retry unverified), 「照合レポート生成」 (generate the verification report), 「xlsx 更新後の再照合」 (re-verify after an xlsx update), 「データを全件検査」 (inspect every row of the data) or 「カタログの正確性チェック」 (catalog accuracy check). Even without the word verification, requests like 「データが公式と合っているか確認して」 (check whether the data matches the official specs) are in scope for this skill. A request to update the data as a whole (「データを更新」) goes to the update-data skill, which runs this skill as one of its stages. Use Hardware-only verification for extra sheet evidence.
---

# Operating the automatic product spec verification

Verify every model in the xlsx against the official product pages with the `tools/verify/` pipeline. Read `tools/verify/README.md` first for the design details and the result schema. What follows are the key points for operational decisions.

## Hardware-only verification

For hardware research, use this section independently of ordinary row verification. The first-sheet export and its cached verdicts exclude all six hardware sheets. Leave site assumptions outside the evidence audit. A change to a hardware source requires rechecking the affected observations even if the product row is unchanged.

- Use [discover-products step 4c](../discover-products/SKILL.md#4c-hardware-evidence-on-explicit-request) for the input format. Reuse the dated run directory from collection or create one for an independent run. [Select and check a copy](hardware-research.md#select-and-check-a-copy) before reuse. Prefer the primary checkout's full copy (`verify` and the applicable stage checks). Use `records` only for a separate records-only checkout.
- Run `node tools/hardware.js check "$run/batch.json" > "$run/audit.json"` on the current observations, including competing values. This checks structural coverage against the entire current catalog. For a subset, also compare the reported missing models with the deliberately excluded set. Investigate duplicate or unknown products, changed URLs, wrong units/types, invalid references, conflicts and missing models. Missing optional fields remain open. A passing check establishes no factual verdict.
- [Match current targets](hardware-research.md#match-current-targets) and reconcile revisions, PDF page coverage and visual checks. A record without the original cannot establish that a page was inspected in this run. Separate missing evidence, missing review and cost-model limitations. For gaps, [identify the deciding evidence](hardware-research.md#find-evidence-for-an-open-question) and seek it under the same refusal rule. Never promote archived values or reuse prior price approvals.
- Reopen the official source independently under the same refusal rule. Match the exact model, printed heading, PDF page number where applicable, excerpt, value, units and conditions. Reopen missing locations under the refusal rule. Withhold any observation you cannot locate and keep incomplete products in staging. [Check the dimensions](hardware-research.md#check-the-dimensions) and inspect `unresolvedDimensions` separately from missing optional fields. For a partial estimate verify the cited omission, all non-dimensional evidence and both modes as described in the dimension checks. Distinguish panel material from case material, and separate adapter output from device input. Check that only a documented included adapter adds an adapter charge. Recount physical sockets and signals separately. Trace shared, switched, exclusive and parallel routes to their owner. Compare analogue totals with the catalog. Require direct part evidence. Never translate a software feature into a dedicated processor count.
- [Trace the circuit stages](hardware-research.md#trace-circuit-stages) independently. [Locate switches and branches](hardware-research.md#locate-the-switch-or-branch) before accepting shared conversions. Reconcile conflicting panel labels and check the selected variant against the order table and bilingual scope note. Reproduce both bounds of every `Maximum Quantity` and confirm the same aggregate comparison chip count.
- Record a verdict per observation (`confirmed`, `conflict` or `unconfirmed`) with its source, date, record, field, value and reason. Retain competing evidence. Report coverage by product, field and verdict, listing refusals and incomplete paths separately. Distinguish a missing specification on a reviewed page from a document that was never opened, an access failure and a value still awaiting verification. Report the number of models in each group and list outstanding sources per model. Keep working files out of public Git. For authorized preservation, [verify the full copy and the separate records](hardware-research.md#save-a-new-snapshot) for all targets, including zero-observation models. Do not reuse the catalog corrections writer for this data.
- [Check the confirmed proposal against its scope](hardware-research.md#check-a-proposal-against-its-scope) separately from the full audit. In a read-only projection through `readHardware`, verify all six quantities and their evidence, both subtotals, citations, input buffer costs and socket totals. For each converter range confirm identical cost lines and shares at both endpoints in both modes. Check the displayed range in both languages. Compare existing products in both languages and modes with the pre-change results. Reconcile non-circuit requirements before counting ready products. Report verified digital-only products without comparable parts separately.
- For a write, verify the price record from discover-products step 4c against every reference part that would appear across the entire resulting workbook. Reconcile source, part family and suffix, quantity tier, currency, unit price and date. Check the refusal record and approval for any fallback. Reject distributor offers, missing variants that leave the minimum unresolved and estimates that use an unverified rate. Preserve the distinction between a direct reading, a manufacturer listing on Findchips and an unchecked example. Check the English and Japanese method tables and generated pages, including source links and dates. An unverified example must have no check date. Keep the price audit separate from Hardware Evidence.
- Only after explicit approval, map confirmed observations to the five evidence sheets per [the column contract](../../../docs/hardware-columns.md). Mapping must wait for the price check in [discover-products step 4c](../discover-products/SKILL.md#4c-hardware-evidence-on-explicit-request). Use `device` with field `*` only for dimensions present in the proposal, and specific fields for other device facts. Verify the locator of every row, including function notes. Merge rows with identical evidence keys only after reconciling their notes. Preserve separate locations for distinct evidence. Add the bilingual explanations and source links, keep site assumptions separate in Hardware Assumptions, flag unpriced functions, then build and test. A partial research record alone stays in staging.

## Grasping the state (always do this first)

```bash
node tools/verify/validate-results.js        # soundness validation + computing incomplete ids
```

- `nextIds` in `work/state.json` are the re-run targets (unverified + invalidated by validation). Verification is complete when missingIds is empty; `failed` items remain where a site refused the agents, and they are checked in the operator's Chrome ("Pages a site refuses" below)
- Add `--retry-failed` / `--include-partial` only when retrying failed / partial (the old results of those targets are moved to results-retired/ and put into nextIds). Neither sends back a result a site refused ("refused by the site" in its notes, or an attempt that ended in HTTP 403 / 429, a challenge or a CAPTCHA), nor one the check in the operator's Chrome read (an attempt labelled `Chrome (operator's browser, …)`): validate keeps it as the current result and lists it as `kept, a site refused them`
- If `work/` is missing or empty, this is the first run: start with `node tools/verify/export-products.js`
- Always re-run export after updating the xlsx too. Old results of rows whose verified columns (every column except Measurement Reports) changed since last time are moved aside automatically and become re-verification targets. When rows were added, removed or reordered (apply-product-changes.js), the result and recheck files first follow their Brand + Model to the new idx, so rows whose content did not change keep their results

## Running verification

Start it with the Workflow tool (not run with node):

```
Workflow({
  scriptPath: "<absolute repository path>/tools/verify/workflow.js",
  args: { workDir: "<absolute repository path>/tools/verify/work", ids: <nextIds from state.json>,
          concurrency: 8, model: "sonnet", effort: "high" }
})
```

- Always pass ids from validate's nextIds instead of relying on the workflow's cache. This is the only means of recovery, and it holds even from another session or after a script change
- The authoritative results are `work/results/product-NNN.json` (checkpoints written by the agents). The workflow's return value is only a progress summary
- `concurrency` (default 1 = serial) / `model` / `effort` (default inherited from the session) are optional. The authoritative description of interruption, limits and lower-model risk when parallel is tools/verify/README.md "Design for resilience to interruption (against resource shortages and usage limits)"
- Which model to use for a first verification is the operator's decision
- The agents stop at a site's refusal and record the row as `failed` (the refusal rule in the prompts of `workflow.js` and `recheck-workflow.js`). Those rows are not retried by agents: they go to "Pages a site refuses" below

## Examining discrepancies and resolving questions (stages 2 and 3 — the standard path)

Once validate for the all-item scan (stage 1) is complete, the rows it left `failed` because a site refused them have been checked in the operator's Chrome ("Pages a site refuses" below), and mismatches remain, do not show them to the operator as they are; insert an examination to eliminate false positives (measured: 13 of 28 high-confidence items were false positives, and the examination costs about 5% of the scan):

```bash
node tools/verify/export-contested.js   # extract contested items. Known holds/unit differences excluded automatically, prices isolated
```

```
Workflow({
  scriptPath: "<absolute repository path>/tools/verify/recheck-workflow.js",
  args: { workDir: "<absolute repository path>/tools/verify/work",
          ids: <the array in work/contested-index.json>,
          concurrency: 2, model: "<a model different from stage 1>", effort: "high" }
})
```

- Use a **different model** from stage 1 to break the correlation of misreadings (if stage 1 is sonnet, stage 2 inherits from the session, etc.). Examination agents must consult the manual/datasheet PDF
- Parallelism is **capped at 2** (fixed in the script). PDF parsing + headless Chrome is memory-heavy, and a higher parallelism can bring down the whole process
- Recovery: results are checkpoints in `work/rechecks/product-NNN.json`. After an interruption, restart with the ids in contested-index.json minus those already in rechecks/
- Before partitioning, check the `judgement_required` items whose note says "refused by the site" in the operator's Chrome ("Pages a site refuses" below) and update their verdicts in `work/rechecks/product-NNN.json`. An item the operator's Chrome cannot show either stays `judgement_required`

```bash
node tools/verify/partition-rechecks.js  # outputs the verdict sorting + draft questions
```

- It reads only the current examination: the ids in contested-index.json, from files written after export-contested wrote it (results of an earlier cycle left in rechecks/ are skipped)
- `xlsx_correct` is an automatic hold — **do not ask** (settled as a false positive). partition-rechecks.js appends it to `work/known-holds.json` with the cell value, so export-contested and build-report leave it out from the next cycle on while the cell keeps that value
- Confirm only `page_correct` / `judgement_required` with the operator via AskUserQuestion. Group by model, at most 4 questions per batch, include an original-text quote + a proposed correction in each question, and base the choices on "apply correction / no change" (the flow used in this session)
- Write the operator's decisions as a corrections JSON for the round (`[{ idx, column, current, proposed, note }]`, idx from the current rows-full.json) and apply it with apply-corrections.js (dry-run → consent → `--apply`)
- Permanent "no change needed" items the operator decides (an error on the page side, a unit difference, a counting policy) are appended to `work/known-holds.json` as `{ brand, model, column, note }`. export-contested and build-report exclude them automatically from the next cycle on
- Do not re-run `corrections-gen.py` as a whole: it rewrites known-holds.json from its `KNOWN_HOLDS` list plus the holds in the current corrections-recheck.json, so every other entry is lost, and the entries it writes carry no `value`, so they cover their column whatever the cell holds
- Reference-price discrepancies are isolated in work/price-diffs.json. Ask for a bulk decision in the report's "Reference-price discrepancies" section
- Pre-lint (optional): `node tools/verify/lint-columns.js` detects contradictions between columns without agents

## Handling interruptions and failures

- When a workflow ends with `aborted: true` (cut off after consecutive failures) or a usage-limit error, first read the `Last failure:` that ends the cut-off log line, and `agentErrors` in the return value: `input file missing` points at the `workDir` argument, and a thrown error other than a usage limit comes back on restart, so fix its cause before restarting. Then, after the limit lifts, restart the stage that was cut off by its own rule: stage 1 (`workflow.js`) from validate → nextIds, stage 2 (`recheck-workflow.js`) with the ids in contested-index.json minus those already in rechecks/. No other recovery operation is needed
- When validate detects invalid files, check the cause (verifying a different row, a contradiction in the quoted value). Invalid files are moved to `results-invalid/` automatically and put into nextIds, so no individual treatment is needed
- Remaining `failed` items are rows a site refused (bot protection) or that no allowed fetch could read. A refusal comes back, so they are not sent back to the agents: `--retry-failed` / `--include-partial` retire only the failures that were not refusals (a timeout, a page that has since moved) and keep the refused rows. Check the refused rows in the operator's Chrome as in "Pages a site refuses" below; the rows that still cannot be read stay failed, and the report lists them in its "Could not be fetched / unverified" section

## Pages a site refuses: checking them in the operator's Chrome

No step of the verification gets past a site's refusal. A refusal is an answer that keeps automated clients out: HTTP 403 or 429, a Cloudflare "Just a moment" page or any other challenge or interstitial, a CAPTCHA, a "security verification", "access denied" or bot-check page. The agents of both stages stop fetching a host once it refuses them and record the row as `failed` (stage 2: the item as `judgement_required` with "refused by the site" in its note). Only the main session checks the remaining rows in the operator's own Chrome. Workflow agents and subagents never perform this check. Use the Claude in Chrome extension for ordinary verification. For hardware-only research, the main Codex session may use the Codex Chrome extension in the operator's already open Chrome with the operator's permission for that run.

1. For hardware-only checks with the Codex Chrome extension, confirm permission for this run and follow [the document procedure](hardware-research.md#collect-documents) in the existing browser. For the Claude in Chrome workflow, read the `anthropic-skills:chrome-browser` skill, then load the `mcp__claude-in-chrome__*` tools in one ToolSearch call (the core set plus `get_page_text`)
2. Use one tab and check one row at a time. For hardware-only research, open the refused official page or document. For ordinary verification, start with the row's Product Page URL from `work/products/product-NNN.json` and check the Specifications page or an official manual or datasheet if the page gives few specs. Read only what Chrome displays. With Claude in Chrome, use `get_page_text`.
3. If Chrome shows a challenge, a CAPTCHA or a sign-in prompt, neither Claude nor Codex may complete it, click any part of it or wait it out. Ask the operator to handle it in that tab and resume only after they confirm, or leave the item unverified. Never sign in or act on an account. For a cookie banner that hides the text, choose the most privacy-preserving option.
4. Keep earlier attempts in order. Append each check as `Chrome (operator's browser, Claude in Chrome): <URL> → <result>` or `Chrome (operator's browser, Codex extension): <URL> → <result>` according to the extension used.
   - For hardware-only research, keep the attempt in the dated research record and follow [Hardware-only verification](#hardware-only-verification).
   - For ordinary verification, follow step 4 of the `workflow.js` prompt (counting conventions, notation variants as matches, mismatches only for a clearly different value). Write `work/results/product-NNN.json` in the usual schema. Copy `brand` and `model` from the input file, keep the full history in `attempts`, list the URLs read in `sources` and include "checked in the operator's Chrome" in `notes`. For a stage 2 item, write the verdict with its quote into `work/rechecks/product-NNN.json` the same way.
5. For ordinary verification, run `node tools/verify/validate-results.js` after the batch.

Rows the operator's Chrome cannot show either (a challenge the operator did not pass, a page that is gone) stay `failed` in ordinary verification. For hardware-only research, retain the original refusal and record the outcome of the Chrome check separately.

## Full run from 0

The procedure is as described at the end of the "Operating procedure" section of tools/verify/README.md (move `work/results/` to `work/results-archive-<date>/` before running export). Old results are not deleted (only moved aside).

## Report

```bash
node tools/verify/build-report.js            # → product-page-verification-report.md at the repository root
```

- Always run validate before generating (prevents invalid files from getting in). Do not copy the report's figures into AGENTS.md or elsewhere (the counts change quickly)
- The report is outside git. Regenerate and overwrite it on every update, and delete it after the verification cycle is complete (once apply, row deletion and re-verification are done). Identify which version it is by the generation time in the header (only the latest version ever remains)
- The "Could not be fetched / unverified" section lists the rows that are still `failed` after the check in the operator's Chrome. Generate the report after that check
- Model names of pending removals (`work/removals.json`) are displayed by the brand/model saved at the time, and matching against current rows is also done by name. When regenerated after the rows are deleted, those entries move to the "Removed (… — applied)" section (the saved idx shifts when rows are deleted or added, so it is used for neither display nor exclusion)
- The discrepancy table has the form "model | column | **proposed correction (after)** | reason for change (stated on the official page + supplement) | before (xlsx)". The value after the change is placed on the left so the operator can approve easily. The proposed-correction column is filled from `work/corrections-edited.json` (items without one show 「—」), so when high-confidence discrepancies appear, finish creating the proposed corrections below before generating the report
- Review progress is saved in `work/review-state.json` (`{ highReviewedUntilIdx, lowReviewedUntilIdx, missingReviewedUntilIdx }`). The report omits discrepancy rows in the range already reached as confirmed and shows only those not yet confirmed (reducing cognitive load)
- For filling in "stated on the official page but blank in the xlsx" (missing_in_xlsx), add to corrections-edited.json only what mechanical conversion makes certain (a single number, DR/EIN explicitly A-weighted, THD+N with %/dB, gain range, Yes-type values), and output ambiguous ones (multiple values, unknown conditions, an EIN figure for a row whose other EIN column already holds one, needs text editing) to `work/missing-pending.json` as pending. The report renders only the pending ones in a table and waits for the operator's decision
- Rules for settling pending items by hand: for multiple measured values, use the representative value (input side = Mic value, output side = Line/Main Out value, other conditions in note); counts are physical jack counts (Analog Main Output is L/R = 2); RCA jacks are separated into the RCA Input/Output columns (new columns); spec values with no corresponding column are appended to the end of Notes. Items settled by hand are shown with `missing: true` + `unreviewed` in the report's "Candidates for filling blanks — unconfirmed" section, and are confirmed by updating `missingReviewedUntilIdx` in `review-state.json`

## Running the operator's review

- On the bulk-review path, proposed corrections and the operator's decisions (FIX/HOLD/removal/review boundary) are accumulated in `work/corrections-gen.py`. corrections-edited.json is that script's output; do not edit it directly by hand. Running the script also rewrites known-holds.json from its `KNOWN_HOLDS` plus the holds in the current corrections-recheck.json, so copy every entry of known-holds.json into `KNOWN_HOLDS` before running it
- Rules for interpreting the operator's feedback: 「機種 (タブ) 列: 値」 (model (tab) column: value) = change that item's proposed correction to the given value / 「◯◯まで確認」 (confirmed up to ◯◯) = update the corresponding boundary in review-state to that model's idx / a given value identical to the current cell value = an expression of no change (remove the entry or record it with hold) / 「生産終了」 (discontinued) or 「削除」 (remove) = add to REMOVALS
- The standard flow for applying feedback (run these 3 every time):

```bash
python3 tools/verify/work/corrections-gen.py   # regenerates corrections-edited.json and the rest
node tools/verify/build-report.js              # regenerates the report (shows only unconfirmed items)
node tools/verify/apply-corrections.js tools/verify/work/corrections-edited.json   # consistency check via dry-run
```

- When the operator's point and the verification result disagree, cross-check in the order old official manual's original text → official pages in multiple languages (English/Japanese) → multiple retailers, and present it with original-text quotes to ask for a decision. The current official page itself can be wrong (e.g. Prism Sound Titan's Tech Specs reused Atlas's dimensions)
- Examples of sources that served as evidence of discontinuation (row removal): a 301/404 of the official page or a redirect to a successor model, the official list of discontinued products, a discontinued notice on the official page, a distributor's price-list PDF or announcement. After the operator's confirmation, record the reason and source in `REMOVALS`

## Cell format conventions (shared rules for proposed corrections and filling blanks)

- Notation is English only (no Japanese in cell values. A report note may be in Japanese)
- Not equipped / not applicable / unpublished is blank (`proposed: ""`), not 0 or No
- Gain range is the signed `x to y` (e.g. `-18 to +70`). When no range is published (only the span is stated), a single value. A source that states both ends takes the range, not its span (the Babyface Pro FS: "Gain range: -11 dB up to +65 dB" is `-11 to +65`, not 76) A lower bound of −∞ is the exception, written as in the manual: `−∞ to +58`
- THD+N is written with both `-XXX.XdB (0.XXXXX%)` (when only one is published, convert to fill the other and state it in note). When the source prints a percentage and a dB or dBu figure that are not the same ratio, the cell takes the percentage and its dB value (the Qu-16, Qu-24, Qu-32, Qu-Pac and Qu-SB datasheets print 0.0005% beside -89 dBu, 17 dB apart). Figures that differ only because the printed percentage is rounded or cut to one digit are both kept as printed (Volt 2 Gen 2: -112 dB beside 0.0003%, Volt 876: -111 dB beside 0.0002%)
- Supported OS is alphabetical, `/`-separated (e.g. `Android/iOS/macOS/Windows`). It lists each operating system an official source names: iPadOS beside iOS when a source names iPad or iPadOS (the Volt pages: "iPad & iPhone — iPadOS / iOS 16 or newer"; the AG and URX user guides, which connect an iPhone or an iPad), and ChromeOS when a source names Chromebooks (the Revelator io44 manual). Read the user guide and the official support and compatibility pages as well as the product page: they often name the phones and tablets a product page leaves out (the ZEDi user guides, which connect an iPad)
- For measured values with multiple conditions, use the representative value (input side = Mic, output side = Line/Main Out), other conditions go in note
- Counts are physical jack counts (only Analog Main Output follows the L/R = 2 convention). RCA jacks are separated into the RCA Input/Output columns: every analog RCA jack counts there and only there, also when it mirrors a TRS output, so a unit whose only line outputs are RCA jacks keeps Analog Main Output and Analog Line Output blank
- Channel direct outputs (one jack per channel carrying that channel's signal) and control room outputs count in Analog Line Output. An output jack wired in parallel with another output jack (the 1/4" main outputs beside the main XLRs, subgroup outputs 5-8 beside 1-4) is not counted, and neither is an insert send paired with a return jack on the same channel (the Preamp Outs and Line Returns of Quantum 2626), which is an insert and not a direct output. A link output that only connects units of the same model (the LINK SEND of KL-8) is not counted either. An output jack with a switch between headphones and line level counts in both Analog Line Output and Headphone Output
- A smartphone TRRS (4-pole) jack that both receives input and sends audio back to the phone counts 1 in Analog Line Output. A TRRS headset jack counts in Headphone Output instead, and a TRRS jack that only receives input is not an output. A click output is not counted. A unit whose only line output is one stereo jack keeps Analog Main Output blank and counts that jack in Analog Line Output
- A guitar-amp or re-amp output jack counts in Analog Line Output, also on a unit with no other line output. Two jacks on one headphone output count 2 in Headphone Output
- Analog Main Output is at most 2: on a monitor controller with several speaker pairs, and on a unit whose analog outputs are all alike with no dedicated main pair, the main L/R pair is 2 and every other analog line-level output goes to Analog Line Output. `tests/xlsx-main-output.test.js` fails on a row with more than 2
- A 3.5mm (1/8") stereo mini input jack that has its own channel (a dedicated input path) counts as 1 in Line Inputs, also when its path only reaches the headphones and is not recorded (that limit is written in Notes). An alternative jack connected to the same channel as another jack (e.g. a front 3.5mm in parallel with a rear TRS pair) is not counted and is written in Notes
- Mixer channel inputs: a 1/4" line jack on a mono channel, separate from the XLR, counts as 1, and the L/R of a stereo channel as 2. RCA inputs such as 2-track and external monitor count in RCA Input
- Kinds of input jacks:
  - A jack added separately as Hi-Z only (an instrument-only TS jack, a GTR jack, etc.) counts only in Hi-Z Inputs, not in Line Inputs
  - Return-only jacks (aux / FX returns, inserts) are not counted as inputs
  - Dual-purpose jacks (a line jack switchable between line/Hi-Z, an XLR jack for both mic/line, a return jack also usable as a line input, a stereo input doubling as an FX return, etc.) count in each column they serve (line/Hi-Z dual-purpose in both Line Inputs and Hi-Z Inputs, a mic/line XLR in both Mic Preamps and Line Inputs), with a supplement in Notes saying it is dual-purpose. Whether a jack is dual-purpose is decided by the official materials (explicitly stating it accepts both mic and line). An XLR/TRS combo expresses its dual purpose in the Combo Inputs column, so it is not counted in Line Inputs and needs no supplement in Notes
- Spec values with no corresponding column are appended to the end of that model's Notes
- Prices stay as the page's USD figure (decimals kept), before any temporary discount. When the editions of a product differ only in the bundled software, the price is that of the cheapest edition

## Creating proposed corrections and applying them to the xlsx (applying requires the operator's consent)

In a first cycle with hundreds of discrepancies, the bulk-review path of propose-corrections + the report can also be used instead of stage 2 (normally use the examination → question resolution above). On either path, errors settled by verification are complete only once applied to the xlsx. However, **never rewrite the xlsx without consent**:

```bash
node tools/verify/propose-corrections.js     # generates correction proposals work/corrections-proposal.json from mismatches (high)
# proposed in the proposal is the raw text stated on the page. Edit it into the "corrected cell value"
# matching the cell format conventions above, and generate work/corrections-edited.json via work/corrections-gen.py:
#   [{ idx, brand, model, column, confidence?, current, proposed, note?, hold?, unreviewed?, missing? }]
#   - brand / model: apply-corrections.js rejects an entry whose brand / model is not the row at idx
#   - proposed: the corrected cell value. "" blanks the cell
#   - note: a supplement shown in the report (measurement conditions, rounding, etc.)
#   - hold: the reason to hold off applying (e.g. a duplicate row that a column fix does not resolve). Entries with hold are skipped by apply
#   - unreviewed: awaiting the operator's confirmation. Skipped by apply, removed by the boundary update of review-state
node tools/verify/apply-corrections.js tools/verify/work/corrections-edited.json          # dry-run
# → list every change (model/column/old value → new value), present it to the operator and get consent
node tools/verify/apply-corrections.js tools/verify/work/corrections-edited.json --apply  # only after consent
node tools/verify/export-products.js         # old verification results of changed rows are moved aside automatically → re-verify those rows to confirm consistency
```

Merges that involve deleting rows (resolving duplicate rows, etc.) are done in the order: corrections --apply → row deletion with `tools/apply-product-changes.js` → export. Deleting first shifts the idx of the following rows and invalidates the idx in the corrections.
When some corrections use new columns (RCA Input/Output, etc.), add the columns before that (`node tools/add-rca-columns.js --apply`). Without the columns, apply-corrections stops with "column not found".

A correction can reach further than its own cell:

- A price taken from the official page: confirm which generation of the product the page covers before using it
- When a value is corrected, also correct the other cells of the row that state the same fact (the number of optical ports, Notes)
- Rows of one family use the same wording (e.g. Bundled Software)
- When a jack count was wrong on one row, check the rows that share its manual and the rows of other brands written the same way
- A support article, compatibility table or user guide that gives the operating systems or devices of one row often names other models: apply it to every row it names, also rows outside the set being verified (the Focusrite article on iPhone and iPad, the SSL 1 compatibility article and the ZOOM iOS 26 / iPadOS 26 table each named several rows)
- When a row is switched to another generation of the product, remove the Measurement Reports links that measured the old generation, and remove or re-key the known holds that assumed it (holds are keyed by Brand + Model)
- A DR figure whose official source states A-weighted goes in DR Input or DR Output (A-weighted). A figure the source ties to the inputs or the outputs without stating a weighting goes in DR Input (Unknown) or DR Output (Unknown) (Quantum LT 2 and LT 4, the Prism Sound Atlas, Lyra 1, Lyra 2 and Titan). A weighting stated in a note on the spec table's dynamic range row counts for the figures that row marks (the MGX mixers)
- A DR figure the source does not tie to the inputs or the outputs (a system or "digital audio" dynamic range, or a figure from an input through to an output such as the DL16SE's mic input to XLR output) goes in DR (Unknown Conditions), also when it is stated A-weighted
- ADC and DAC (converter) DR figures go in the input or output columns (A-weighted or Unknown, by the stated weighting) only when the source gives no other figure for that side (AudioBox USB 96, the MGX converter for its inputs). An A/D figure beside a microphone input figure, or a D/A figure beside a main or line output figure, goes in DR (Unknown Conditions) (ioStation 24c, Quantum 2626). A figure measured from an input through to an output counts as neither (the MGX "MIC/LINE INPUT to STEREO OUT" figure)
- The DR columns take a figure only when an official document labels it as a dynamic range (Dynamic Range, DR, DNR, or the same in another language). A line that gives one figure both names counts (the AIR 192|4 and 192|6: "Dynamic Range / Signal-to-Noise Ratio"), and so does one official document that labels the figure a dynamic range while another prints it as SNR (the Digiface AES output). A figure labelled only S/N, SNR or signal-to-noise ratio is left out of every DR column (the RME inputs and outputs whose specifications give only an SNR, the RedNet MP8R, the PULSE16 MX spec sheet, the TASCAM US-2x2HR, US-4x4HR and Model 12): a signal-to-noise ratio is not the same measurement as a dynamic range, so it would rank against other products' dynamic range figures
- An EIN figure goes in EIN (A-weighted) only when an official source states A-weighting for that figure: on its own line (A-weighted, A-wtd, @A-wt, dBA, IHF-A, "(A)") or in a note on the spec table's noise rows that marks it (the YAMAHA MG, MGX, DM3 and RUio16-D tables; the DM3: "Hum & Noise are measured with an A-Weight filter"). One such statement is enough when the product page gives the figure with no weighting: read the technical specifications and the manual too (the Clarett+ 2Pre: its product page gives "Noise EIN: -129dBu", its technical specifications "Noise EIN (A-Weighted) -129dBu"). A figure stated unweighted, or with no weighting, goes in EIN (Unknown) (the Quantum LT, TASCAM US-16x08 and Audient ORIA rows, and the Prism Sound rows, whose specifications state every figure unweighted unless marked otherwise), also when the dynamic range lines beside it are stated A-weighted (the Audient EVO, iD44 MkII and iD48 and the Heritage i73 PRO rows). A figure that one official document states A-weighted and another unweighted goes in EIN (Unknown) (the Apogee BOOM: "128dB (a-weighted)" on its product page, "128dB (un-weighted)" in its user's guide). A row holds one EIN figure: when the source gives an unweighted and an A-weighted figure ("-129 dB 130.5 dB A-weighted" on the XENYX mixers, "-137 dBu (40 Ω source, A-weighted) -129 dBu (150 Ω source, unweighted)" on the AIR 192|14), only the A-weighted one is written, in EIN (A-weighted). An EIN figure an official source gives in dBV is written in dBu: add 2.2 dB and round to one decimal (the RodeCaster and Streamer X rows: "-131.5dBV (A-weighted)" is -129.3; the Wave XLR Pro: "-130 dBV(A)" is -127.8; the LEWITT Connect 6: "–133 dBV (A-weighted)" is -130.8). A figure given in dB with no V or u is taken as dBu (the Wave XLR MK.2: "-130 dB"). A dynamic range or a signal-to-noise ratio is not an EIN figure: a row whose official sources give no EIN figure leaves both columns blank (the Babyface Pro FS, whose specifications give its inputs only "Signal to Noise ratio (SNR): 113.7 dB RMS unweighted, 117 dBA")
- A THD+N figure goes in a 1kHz column only when its source states a 1 kHz (or 997 Hz) test tone for that figure. A figure stated with no frequency, or with only a bandwidth or a sweep (20 Hz-20 kHz), goes in THD+N Mic Input (Unknown) or THD+N Output (Unknown), by the side the source states it for. A D/A converter figure is one for the output side (the Apogee Symphony, Audient iD and BiG SiX rows). When the same source also states a figure for a main or line output connector, that figure is used and the converter's is left out (UGM192: the 0.0024% of its line / headphone output, not the -100 dB of its D/A converter). A figure measured from an input through to an output is not one for an output connector, so the converter's figure stays (the BiG SiX: its DAC 0.001%, beside the 0.0015% of its "Overall Channel Signal Chain Specifications", measured from a line input to the main output, which goes in THD+N (Unknown)). THD+N (Unknown) takes a figure the source ties to neither side: a line input, an A/D converter, an unspecified input through to an output, or the whole unit. When the source gives a figure for a line input and one for an A/D converter, the line input's is used and the converter's is left out, as on the output side (the Audient iD2 MK3: the -98 dB of its line input, not the -110 dB of its A/D converter). When it gives one for line-only jacks and one for the line side of combo jacks, the line-only jacks' is used (the ESI Amber i4: the -103 dB of LINE IN 3/4, not the -93 dB of the combo jacks 1/2)
- A THD+N figure measured from an input through to an output goes by the input its line names, never in an Output column: from a mic input it goes in the Mic Input column of its frequency (the Onyx, ProFX and ZED mixers), and from a line input or a mic/line input in THD+N (Unknown) (the ZED, MGX and BiG SiX mixers). A figure that a data sheet lists for its whole system, measured from XLR in to XLR out, is one for the whole unit even when its line names the mic input and the main output (the System section of the Allen & Heath SQ, SQ+, CQ, Qu-5, Qu-6 and Qu-7 data sheets)
- The THD+N columns take a figure only when an official document labels that figure as including noise (THD+N, THD+Noise, or the same in another language). One such label is enough when another official document prints the same figure as THD or Distortion: the specification sheet of the ProFXv3 mixers says Distortion and their manual THD+N, and the manuals of the 1073DPX-D and 1073SPX-D say THD on the English pages and THD+N on the French ones. A figure labelled only THD, Total harmonic distortion, THD & IMD or Distortion is left out of every THD+N column (URX22, UCA202): it excludes the noise, so it would rank as better than a THD+N figure
- Rows that take their THD+N figure from the same line of one manual use the same column (the Onyx and the ProFXv3 mixers)
- When a source states different figures for its outputs, the DR Output and the THD+N Output of a row come from the same output (the Zen Tour: 130 dB and -115 dB, both of its monitor output. The Horizon 16: 132 dB and -122 dB, both of its line outputs)
- A section of a manual that opens with "As AD, but:" lists only what differs from the AD section, so a figure it does not list is the one of the AD section (the microphone inputs of the Fireface 802 FS and UCX II)
- When a source gives a THD+N figure both unweighted and A-weighted, use the unweighted one (the XENYX mixers: 0.005%, not 0.004% A-weighted)

## Running a cycle in a git worktree

`tools/verify/work/` is outside git, so a worktree has its own, and removing the worktree deletes it.

- At the start, copy the main checkout's `tools/verify/work/` into the worktree with the file times kept (`cp -Rp`). The results, the known holds (`known-holds.json`) and `corrections-gen.py` exist only there: a cycle started from an empty folder verifies every row again, and every discrepancy that was settled as a hold comes back as contested
- The Workflow tool reads `scriptPath` only inside the session's working directory. To run the worktree's `workflow.js` or `recheck-workflow.js`, copy it under `tools/discover/work/` of the checkout the session runs in, and pass the worktree's `tools/verify/work` as `workDir`
- Before stage 2, move the files an earlier cycle left in `work/rechecks/` to a dated archive folder. The restart rule (the ids in contested-index.json minus those already in rechecks/) counts a leftover as done
- After the pull request is merged and before the worktree is removed: run `git pull --ff-only` on the main branch of the main checkout first, so that it holds the merged xlsx (run against the xlsx from before the merge, export-products.js retires the result of every row the pull request changed). Then move what the main checkout has in `tools/verify/work/` to `tools/verify/work/archive-main-<date>/`, copy the worktree's `tools/verify/work/` in its place with the file times kept (`cp -Rp`), and run validate-results.js and export-products.js (it must retire nothing) in the main checkout. Run export-contested.js there only when stage 3 is finished, to confirm that nothing is contested: it rewrites `contested-index.json`, and partition-rechecks.js then skips the results in `work/rechecks/` that were written before it

## Prohibitions (preventing past incidents from recurring)

- Do not get past a site's refusal, in the agents' prompts, in subagents or in the main session: no browser User-Agent or other headers that pretend to be a browser, no reader or cache proxy (r.jina.ai or any other), no archived copy of a refused page (the Wayback Machine or any other), no headless Chrome or screenshot used against a host that refused, no waiting or retrying until a challenge passes, and no completing a challenge or CAPTCHA, also in the operator's Chrome. A refused row goes to "Pages a site refuses"
- Do not put verification inputs or results in /tmp or a per-session scratchpad (they disappear when the session restarts, which caused a data-contamination incident)
- Do not put the proposed-correction generator script or the operator's decision data (FIX/HOLD/REMOVALS, etc. in corrections-gen.py) in a scratchpad either. Hundreds of operator decisions cannot be reproduced once the session is gone. Their place is `work/corrections-gen.py`
- Do not allow agents a fallback behavior when input is missing (such as rebuilding rows from the xlsx). Keep this rule even when changing the workflow.js prompt
- Do not change workflow.js's agent prompt/opts without good reason (it invalidates the resumeFromRunId cache of the same run). After changing them, always confirm the soundness of every item with validate
