# Reusing hardware research

Use this procedure for discovery step 4c and hardware-only verification. The current catalog, column contract and refusal rules govern the run.

## Select and check a copy

Start in the checkout for this run. Keep new work separate from saved research. For a new run, create an ignored directory and export the current catalog. Stop if setup or export fails. Keep the shell in this checkout for relative run paths. When resuming, keep the existing checkpoints and compare them with a fresh export.

```sh
mkdir -p work/hardware
run=$(mktemp -d "work/hardware/$(date +%Y-%m-%d).XXXXXXXX")
node tools/hardware.js targets > "$run/targets.json"
```

Look for the **full copy** first. A linked worktree does not share ignored files with the primary checkout. Use the first worktree reported by Git, even when the current branch or directory is different. Never create an empty archive in a linked worktree as a substitute.

```sh
primary=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
full="$primary/work/hardware/archive"
```

Confirm that `primary` is nonempty, `$full` exists and `git -C "$primary" check-ignore -q work/hardware/archive/` succeeds. If discovery fails, treat the full copy as unavailable. Consult the operator's local placement rules for the separate records checkout and trusted validation tools.

Select the requested snapshot or the most recent applicable `YYYY-MM-DD` directory, comparing same-day suffixes such as `-2` numerically. Treat related stage directories as part of that run. Keep dates and revisions separate.

Set `reader` to the absolute path of the trusted Python reader in the selected root and `snapshot` to the dated directory name. Check each copy **before** reading its records or opening its files. Use only trusted local checks. Never run code from downloaded documents.

| Location | Required checks | What it can supply |
|---|---|---|
| Full copy in the primary checkout | Run `python3 -B "$reader" verify "$snapshot"` and each applicable stage check (review, visual, readiness, organized results and submission) with `python3 -B` in a subshell rooted at the full copy. Check every exit status. | Records, original documents, extracted text, page images, search data and local HTML indexes. |
| Separate records-only Git checkout | Run `python3 -B "$reader" records` without a date. This checks the retained files, manifests and submission. | Records, source URLs, hashes and prior decisions. Missing originals are expected here. Never count a page as inspected from these records alone. |

If the full copy is absent, incomplete or fails validation, record why and try the separate records checkout. Select its own reader, validate it independently and confirm the chosen date is present. Never run `records` on a damaged full copy or use `verify` on a records-only checkout. Report failed checks and set that copy aside. If neither is usable, report the gap and continue from current official sources. No public build, test or catalog-only task depends on either location.

## Match current targets

1. After validation, use `python3 -B "$reader" show "$snapshot" "$brand" "$model" "$url"` for one exact match or `python3 -B "$reader" batch "$snapshot" > "$run/prior.json"` for the whole run. Keep this historical output separate from the current batch. If checking a previous submission against a workbook, use its recorded revision. Use the current workbook for current targets. Read the later stage decisions and outstanding issues alongside the original observations. For a full copy, use the source index and content hash to locate the original, extracted text and page images. Check the cited page and diagram against the original. Record missing files separately from facts absent on inspected pages.
2. Compare the saved field list and identities with `$run/targets.json`. Run `node tools/hardware.js check "$run/prior.json" > "$run/prior-audit.json"` for a comparable batch. Inspect errors, missing models, conflicts, `unresolvedDimensions` and `unresolvedStages`. Competing values, unresolved length sets and incomplete or inconsistent stage records each cause a nonzero exit. Separate known disagreements from changes since the snapshot. A structural check cannot confirm a product fact.
3. Match brand, model, generation, fitted option and product URL. Resolve redirects, variants, revised documents and field-list changes explicitly. Never join by worksheet position or series name. Start from unresolved fields, failed URLs and competing excerpts. Preserve original dates and verdicts separately.
4. Prior records identify leads and can reproduce old analyses. They cannot satisfy independent verification, supply a currently refused page, refresh a date, authorize a fallback rate or approve a workbook change. Reopen the official source under the refusal rules. Match identity, destination, revision and hash before reusing a page index. Re-extract changed content and recheck affected fields, retaining the previous version.

## Collect documents

- Inspect specifications, manuals, connection and signal diagrams, dimension drawings and package contents. Record requested and final URL, date, method, outcome and exact models. Distinguish unvisited, skipped, refused, failed, redirected, title or cover only, image only, wrong model and read. A readable product page does not establish that its manuals were inspected.
- On refusal stop automation on that host. Follow [the operator's Chrome procedure](SKILL.md#pages-a-site-refuses-checking-them-in-the-operators-chrome) in the main session with permission, using one tab in existing Chrome. Keep the original failure. Never replay credentials, use an archive or proxy to evade a refusal, bypass a challenge or wait it out.
- When an official PDF displays but text or export is unavailable, use the normal download link or the viewer's Save control if permitted, one file at a time. Obtain permission immediately before foreground pointer or keyboard input. Never override a browser warning, change settings or overwrite a file. Check source, filename, completed download, PDF signature, byte size, SHA-256 and page count. HTML saved with a PDF filename is a failed acquisition.
- Index each page by one-based PDF position, recording any different printed number separately. Cross-check page counts independently where possible. Extract layout-preserving text per page. For a full review render and inspect every page, including tables, footnotes, scanned pages, weak or empty text layers and diagrams. OCR provides leads. Record actual page coverage and visual checks. Printed numbers may repeat. Preserve the exact heading and short excerpt or diagram label for each observation, including function notes. Keep the display label separate. Withhold unlocatable facts.

   For a PDF, use the printed page number after `p.` or the printed range after `pp.`. Count PDF pages from 1. Add `(PDF p. M)` when the printed number differs from the PDF position or one PDF page shows a spread. If the page has no printed number, use its PDF position alone (`p. M — heading`). The cited page, or the last page of a range, must show the quoted evidence. If the evidence continues from the preceding page, keep the heading printed there.

   - `p. N — heading` for matching numbers, e.g. `p. 44 — Output Channels`.
   - `pp. A–B — heading` when the heading is on page A and the evidence continues onto page B, e.g. `pp. 9–10 — 5.1 Connectors – Controls – Display`.
   - `p. N (PDF p. M) — heading` for printed page N at PDF position M, e.g. `p. 27 (PDF p. 14) — 6. Recording Process`.
   - `pp. A–B (PDF p. M) — heading` for printed pages A and B on one PDF page, e.g. `pp. 17–18 (PDF p. 10) — Mic Pre’s and Line Level Inputs`.

## Check the dimensions

1. Match the model, generation, units and mounting conditions. Separate bare cases, rack ears, feet, controls, connectors and packaging. Check each figure against the table, including paired inch and metric values. Preserve both versions if they disagree. A close conversion or the same rounded cost cannot resolve a conflict.
2. Follow [Hardware](../../../docs/hardware-columns.md#hardware). A normal width, height and depth set leaves `Length (mm)` blank. When the front edge is unclear, require explicit height, length and exactly one of width or depth at the same location. Stage each value in mm under its published name with the same URL, date and exact heading including any PDF page locator. Keep the excerpt with the original names, numbers and units. Never infer height from ordering, pictures or relative sizes. Changing the column list does not give an old observation a new meaning.
3. Check `unresolvedDimensions` and `conflicts`. A mixed, incomplete or scattered length set must fail. A matching location still needs independent verification of the excerpt and conditions. Confirm one `device` / `*` citation for the three values at that location. In memory, swap the horizontal sides and verify the unrounded footprint and surface area, both price modes and the two language labels. The page must keep length and its published companion and disclose the unknown front edge. Check the signal paths and all remaining evidence separately before proposing a model.

4. For an explicitly scoped estimate, keep the full audit including all competing measurements. Create a separate proposal. If width and depth are both confirmed at one location for the same configuration but height is unresolved, retain just those two values and their joint `device` / `*` citation. Otherwise, if the footprint is unresolved, omit all four dimension fields and their joint citation. Never discard conflicts on other fields to obtain a pass.
5. In either partial case require a bilingual `function:enclosure` / `*` explanation citing the actual source locations checked, no enclosure assumptions, and individual evidence for other populated device fields. Check the proposal again. Verify that neither subtotal includes enclosure costs and that only the trial mode with a verified footprint offers a board rate. Check both languages, missing shares, reset and totals. Report these estimates separately from complete dimensions. Keep models with unverified circuits on hold.

## Trace circuit stages

Follow [Hardware Stages](../../../docs/hardware-columns.md#hardware-stages). Compare the current export with the saved schema. Old observations without stage fields supply leads only. Do not add zero stages to migrate an old model. Use the simple path calculation only when the source supports its assumptions.

1. Trace each channel through the signal diagram, including effects, analogue summing, individual tracks, USB and recorder branches, phone returns, click, inserts and monitor switches. A channel copied after conversion consumes one converter channel. The same mix sent to several outputs can have separate drivers. Document the point of conversion. USB counts, jack shape and the capacity of a fitted part cannot establish quantities.
2. Give every analogue row a role when using stages. Internal In and Internal Out require evidence of an internal analogue signal, zero sockets and a blank socket group. Require a socket group on all other analogue rows. Split a TRRS jack into input and output paths. Give exactly one row the physical count and the other zero. Set signal sharing separately. Check both function notes. An insert send/return stays an Insert. Check for physically separate jacks on a headset connection. Do not sum alternate modes or discard separate installed circuits.
3. Record Kind, Quantity and Path IDs for each stage, including a sourced zero with no paths for an absent kind. Use a single stage for a shared circuit, even with several path IDs. Check preamps independently of connector shape, analogue stages before a mix, ADC and DAC channels, driven line channels and stereo headphone amplifiers. Keep unknowns distinct from zero. Check whether a comparison part applies and disclose unpriced special functions in both languages.
4. Reopen the source for every stage, including zeros. Preserve the heading, printed page, PDF position, diagram labels and quote. Use `stage:<id>` with `*` or `Quantity` in Hardware Evidence. A bounded converter needs `*` supporting both limits or separate `Quantity` and `Maximum Quantity` evidence. Compare physical and functional totals to the catalog and explain differences. Do not collapse citations from distinct locations. A digital-only model may have an unpriced reference view. Do not invent analogue rows or prices.
5. Export a new targets file and run the audit. Resolve conflicts and incomplete stages before a read-only projection through `readHardware`. A structural pass cannot prove identity, completeness or approval. Keep prior values separate and retain one reason per withheld field.

### Bounded converter counts

- Trace shared and separate conversion for the same documented signals. Use `Routing=Possible` only with a named parent and both path IDs on the same bounded ADC or DAC stage. Check the lower and upper limits against the original diagram or signal descriptions. Keep unknown amplifiers, sockets, input stages, drivers and configurations on hold.
- Sum minima and maxima by direction across the entire product, including exact rows in both sums. Compute `ceil(max(adc / 4, dac / 8))` twice. Reject a change in comparison chip count. Never round by stage, average the bounds or write the minimum as an exact value. Verify the displayed uncertainty in both languages and check the costs at both endpoints.
- For conflicting connector counts, keep the disagreement in the run record. Check the exact variant’s labelled panel against its signal diagram and regional specifications. Count separate jacks even when they feed one circuit. For a configurable product require the selected order code, configuration-specific evidence and a bilingual explanation of which version is priced. Keep alternate cards out of the count.

## Reconcile and preserve

- Compare labelled axes and units, drawing versus table, protrusions, rack configurations, typical versus maximum power, supply ratings versus consumption and adapter inclusion. Keep missing heights and unitless values unresolved. Preserve the two horizontal labels when [the dimension checks](#check-the-dimensions) pass. Distinguish remote phantom control from local supply. Trace shared versus summed inputs, parallel outputs, headphones using one amplifier, inserts, USB/SD exclusions and talkback. Check the cost model can represent the verified path. Never infer converters or chips from connectors or software.
- Record field, status, reason and next check. Distinguish no investigation recorded, not located in examined documents, unavailable, refused or skipped, ambiguous, conflicting, pending independent review, confirmed and explicitly inapplicable. A blank alone proves none of these causes. Retain competing values. Separate historical failures from URLs still unresolved after later readings. Count models, fields, observations, URLs and pages separately and note overlaps and optional fields.

## Save a new snapshot

Preserve a snapshot only with the operator's authorization. Use separate destinations for originals and Git records.

1. Prepare a new dated snapshot in the full copy. Use a fresh numeric suffix for another run on the same day. Never overwrite an earlier snapshot or its manifests. Keep all models, including previous registrations, failed attempts and rows with no observations. Include evidence, URLs, revision hashes, permitted originals, page text and visual checks. Deduplicate identical bytes while retaining URLs and variants. Remove cookies, signed query parameters, user paths, browser state and unrelated logs.
2. With the full copy's trusted reader, run `python3 -B "$reader" seal "$snapshot" --apply`, then `python3 -B "$reader" verify "$snapshot"` and the matching stage checks. Stop the transfer if any check fails.
3. Copy the new dated directories to unused paths in the separate records checkout. Retain records, indexes, manifests and reusable tools. Exclude `objects/`, `search/` and `*.html` at every depth. Preserve all manifest entries, including those for files kept only in the full copy. Compare the file inventory and hashes with the verified source. The retained files and manifests must be byte-identical.
4. Switch to the records checkout's reader and run `python3 -B "$reader" records` in isolation. Confirm the missing counts by kind and compare `show` or `batch` output with the full copy. Report any discrepancy. If either destination is unavailable, keep the work in the ignored run directory and report which steps remain incomplete.

Keep archived source material and research checkpoints out of public Git, builds and PR attachments. Saving records does not authorize a workbook write. Repeat discovery step 4c before any write, including its rate check and approval.
