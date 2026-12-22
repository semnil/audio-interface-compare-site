# Reusing hardware research

Use this procedure for discovery step 4c and hardware-only verification. The current catalog, column contract and refusal rules govern the run.

## Select and check a copy

Start in the checkout for this run. Keep new work separate from saved research. For a new run, create an ignored directory and export the current catalog. Stop if setup or export fails. Keep the shell in this checkout for relative run paths. When resuming, retain the old checkpoints, [check the workbook](#check-the-workbook) and compare against a fresh export without overwriting prior files.

```sh
mkdir -p work/hardware
run=$(mktemp -d "work/hardware/$(date +%Y-%m-%d).XXXXXXXX")
git rev-parse HEAD > "$run/revision.txt"
shasum -a 256 data/audio_interfaces.xlsx > "$run/workbook.sha256"
node tools/hardware.js targets > "$run/targets.json"
```

Look for the **full copy** first. A linked worktree does not share ignored files with the primary checkout. Use the first worktree reported by Git, even when the current branch or directory is different. Never create an empty archive in a linked worktree as a substitute.

```sh
primary=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
full="$primary/work/hardware/archive"
```

Confirm that `primary` is nonempty, `$full` exists and `git -C "$primary" check-ignore -q work/hardware/archive/` succeeds. If discovery fails, treat the full copy as unavailable. Consult the operator's local placement rules for the separate records checkout and trusted validation tools.

Local PDF collections such as `YYYY-MM-DD-pdf-<run>` have their own [manifest and index checks](pdf-archive.md#store-and-index-the-pdfs). Use them only to locate documents under the same reuse rules. They are not reader snapshots.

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

## Find evidence for an open question

Start each model checkpoint with the field or cost line that could change. Write the competing readings, their effect on the counts and the observation that would distinguish them. For a missing fact, name the condition that would establish it. For example, a talkback switch can select the source before conversion or select between two converted signals. Look for the selector relative to the analogue-to-digital converter (ADC).

Search the manufacturer's product, support and regional sites with the quoted model, including its suffix, and one term below at a time. Try the manual's own language. Follow child pages for setup, routing and troubleshooting, and look for separate block diagrams and revision-specific downloads. Check the model list, diagram boundary, mode and footnotes on the actual page. Search hits and sibling models supply leads only. Observe the [document and refusal rules](#collect-documents) throughout.

| Open question | Search terms and source | Deciding observation |
|---|---|---|
| Which configuration? | Ordering code, `Key features`, `Rear panel` | Match the installed card or suffix to the order table and the labelled panel. Check regional, operating system and firmware variants separately. |
| Which input is active? | `Block Diagram`, `Selector`, `HEADSET`, `takes precedence`, `talkback disabled` | Follow each source to the switch, gain block and `A/D` symbol. Check what plugging in or enabling a source disconnects. |
| How many sockets and signals? | `25-pin`, pinout, `AUX Output`, `stereo output jack` | Match front and rear drawings to the channel table. A single connector can carry multiple channels. Check the table image even if its text extraction is empty. |
| What drives each output? | `Routing`, `HP1`, `HP2`, `independent`, headphone amplifier specification | Match playback assignments to `D/A` symbols, line drivers, stereo amplifiers and jacks. Independent volume or the same mix alone cannot locate a split. |
| What is local? | `Stereo Line Inputs`, `Signal Flow`, expansion and sample-rate tables | Separate local channels and dedicated talkback from optional expansion, digital streams and track copies. Verify a digital-only path end to end. |
| Which gain or power figure? | `Mic gain`, `Boost`, `digital gain`, `Max Power Consumption`, bundled items | Compare the analogue gain range with the control description. Match device draw to its operating condition. Check adapter rating and inclusion separately. |
| Which dimensions describe the body? | `Chassis Only`, `without box`, `length x width x height`, outline drawing | Match axis labels, units and mounting conditions across the table and drawing. Follow the [dimension checks](#check-the-dimensions) for discrepancies. |

Save the source locations supporting each interpretation, the deciding line or diagram endpoints and what remains unknown. For example, record the original AUX table heading and stereo label for the output channel count, and cite the panel separately for the socket. If the evidence is inconclusive, specify the next document or label needed. Record progress per field even when another field on the same page is confirmed.

## Collect documents

- Inspect specifications, manuals, connection and signal diagrams, dimension drawings and package contents. Record requested and final URL, date, method, outcome and exact models. Distinguish unvisited, skipped, refused, failed, redirected, title or cover only, image only, wrong model and read. A readable product page does not establish that its manuals were inspected.
- On refusal stop automation on that host. A host on the lists at the top of tools/verify/workflow.js (`REFUSED_DOMAINS`, `REFUSED_HOSTS`) counts as refused before the run starts: send it no automated request, also as the target of a redirect (curl without `-L`, each redirect target checked before it is requested). Follow [the operator's Chrome procedure](SKILL.md#pages-a-site-refuses-checking-them-in-the-operators-chrome) in the main session with permission, using one tab in existing Chrome. Keep the original failure. Never replay credentials, use an archive or proxy to evade a refusal, bypass a challenge or wait it out.
- When an official PDF displays but text or export is unavailable, use the normal download link or the viewer's Save control if permitted, one file at a time. Obtain permission immediately before foreground pointer or keyboard input. Never override a browser warning, change settings or overwrite a file. Check source, filename, completed download, PDF signature, byte size, SHA-256 and page count. HTML saved with a PDF filename is a failed acquisition.
  Match the digest of the research copy to the completed download before using it. Follow [PDF storage, indexing and download cleanup](pdf-archive.md) for both automated and permitted browser downloads, even when no proposal is accepted.
- Index each page by one-based PDF position, recording any different printed number separately. Cross-check page counts independently where possible. Extract layout-preserving text per page. For a full review render and inspect every page, including tables, footnotes, scanned pages, weak or empty text layers and diagrams. OCR provides leads. Record actual page coverage and visual checks. Printed numbers may repeat. Preserve the exact heading and short excerpt or diagram label for each observation, including function notes. Keep the display label separate. Withhold unlocatable facts.

   For a PDF, use the printed page number after `p.` or the printed range after `pp.`. Count PDF pages from 1. Add `(PDF p. M)` when the printed number differs from the PDF position or one PDF page shows a spread. If the page has no printed number, use its PDF position alone (`p. M — heading`). The cited page, or the last page of a range, must show the quoted evidence. If the evidence continues from the preceding page, keep the heading printed there.

   - `p. N — heading` for matching numbers, e.g. `p. 44 — Output Channels`.
   - `pp. A–B — heading` when the heading is on page A and the evidence continues onto page B, e.g. `pp. 9–10 — 5.1 Connectors – Controls – Display`.
   - `p. N (PDF p. M) — heading` for printed page N at PDF position M, e.g. `p. 27 (PDF p. 14) — 6. Recording Process`.
   - `pp. A–B (PDF p. M) — heading` for printed pages A and B on one PDF page, e.g. `pp. 17–18 (PDF p. 10) — Mic Pre’s and Line Level Inputs`.

### Verify a reprinted manual

1. Check [the reprint conditions](../../../docs/hardware-columns.md#earlier-manual-reprints) independently. Verify that the original is gone (for example HTTP 404), current manufacturer documents omit the recording tap and use of the earlier edition is approved. A refused or unvisited document cannot qualify. Keep the failed URL and outcome. The rules for browser access, downloads and refusals also apply to the copy.
2. Open the manufacturer's manual on the named host. Check the cover, exact model and edition, printed page, heading, figure and adjacent text. Match the diagram labels and layout against the current manufacturer panel. Compare connector type, impedance and maximum level with current technical specifications. Stop on ambiguity or contradiction. For X1222USB verify the RCA pair, about 1 kΩ and +22 dBu on page 14. Page 9, Fig. 2.10 and the CD/TAPE OUTPUT text place the recording tap before graphic EQ and XPQ. The 2-TR/USB RTN fader adjusts an input. Check printed sides of spreads visually. For QX1204USB the Specifications table is on printed page 38, left side of PDF page 20.
3. Check one `function:output` / `Reprint` record, two distinct same-day current citations on hosts other than the reprint host and identical bilingual notes. Check the visible copy label and the limitation on applying the old routing to current units. Reject copy URLs on observed fields or stages. Count copies of one edition once. Verify the additional two recording drivers separately from the internal return. The automated checks cannot establish edition identity or the diagram's meaning.

## Check the dimensions

1. Match the model, generation, units and mounting conditions. Separate bare cases, rack ears, feet, controls, connectors and packaging. Check each figure against the table, including paired inch and metric values. Preserve both versions if they disagree. A close conversion or the same rounded cost cannot resolve a conflict.
2. Follow [Hardware](../../../docs/hardware-columns.md#hardware). A normal width, height and depth set leaves `Length (mm)` blank. When the front edge is unclear, require explicit height, length and exactly one of width or depth at the same location. Stage each value in mm under its published name with the same URL, date and exact heading including any PDF page locator. Keep the excerpt with the original names, numbers and units. Never infer height from ordering, pictures or relative sizes. Changing the column list does not give an old observation a new meaning.
3. Check `unresolvedDimensions` and `conflicts`. A mixed, incomplete or scattered length set must fail. A matching location still needs independent verification of the excerpt and conditions. Confirm one `device` / `*` citation for the three values at that location. In memory, swap the horizontal sides and verify the unrounded footprint and surface area, both price modes and the two language labels. The page must keep length and its published companion and disclose the unknown front edge. Check the signal paths and all remaining evidence separately before proposing a model.

4. For an explicitly scoped estimate, keep the full audit including all competing measurements. Create a separate proposal. If width and depth are both confirmed at one location for the same configuration but height is unresolved, retain just those two values and their joint `device` / `*` citation. Otherwise, if the footprint is unresolved, omit all four dimension fields and their joint citation. Never discard conflicts on other fields to obtain a pass.
5. In either partial case require a bilingual `function:enclosure` / `*` explanation citing the actual source locations checked, no enclosure assumptions, and individual evidence for other populated device fields. Check the proposal again. Verify that neither subtotal includes enclosure costs and that only the trial mode with a verified footprint offers a board rate. Check both languages, missing shares, reset and totals. Report these estimates separately from complete dimensions. Hold any unverified circuit outside the [approved design procedure](#compare-circuit-designs).

## Check controls and power

- Match the panel diagrams to the control descriptions for the exact version. Count each independent physical push button on the device once in `Buttons`, including a push-button power switch. Exclude rocker and slide switches, on-screen controls and optional remotes. A second function or a long press adds no button. Count a push encoder once in `Encoders` and omit its push action from `Buttons`. Count other rotary knobs in `Knobs`. Check all relevant panels before entering a total. Keep lower bounds and unresolved classifications out of the affected fields. If the manual and specifications disagree on encoder versus potentiometer, report both readings and retain independently established button totals.
- For `DC Input (V)` and `DC Input (A)`, verify the rating at the device under the same supply condition, including any existing counterpart. Record the connector, USB power mode, original units and any maximum or minimum qualifier in research. Convert mA to A. Never combine USB current with a barrel input voltage or substitute adapter output for device input. Preserve conflicting or incompatible conditions separately. Use stated consumption for `Device Power (W)`, never voltage times current. Check `Adapter Power (W)` and adapter inclusion independently.

## Check enclosures and processors

For an existing `Case basis` of `Comparison`, both material and process must remain unknown. If either becomes known, propose removing the incompatible comparison and show the lost reference amount separately from any subtotal change. Never turn it into `Sheet` automatically. Check eligibility and obtain approval for the assumption independently. A finish alone establishes neither material nor process. For a published `Case Finish` explanation check both `Note EN` and `Note JA`. Verify the rendered terms in both languages, distinguishing general machining from machining out of a block.

1. Match the official materials to the exact model, generation, configuration and region. Check series coverage and diagrams alongside individual pages. For each requested model track housing material, process and physical DSP count separately. Save exact headings, PDF pages, quotes and dates. Separate refusals, unavailable documents, sections searched without a statement, partial evidence and conflicts. Retain leads on products without an estimate in research. Never add a partial Hardware row just to carry a finding.
2. Check `device` field citations for the body. A metal frame, aluminum knob, painted finish or one-piece case does not prove a housing process. Verify the three axes together and recalculate the six-face area. Use [the column contract](../../../docs/hardware-columns.md#enclosures-and-dedicated-processors). Test both limits of 34.8–3,300 cm², missing height, incompatible processes and the distinction between Sheet and Comparison. Check that the board uses the footprint independently. Verify that a process quotation, tooling share and area estimate never overlap. Require explicit tooling scope and good units for a production allocation. Keep unknowns outside the chart and price-band examples outside specifications.
3. Check each `part:<id>` against the manufacturer's processor diagram or count statement. Verify that the identified chip is dedicated. Never count effects, cores, instances, accelerator capacity, shared logic or FPGA chips as additional DSPs. Prefer exact field citations over a wildcard. For an unstated count cite only the observed fields, omit Quantity and keep any approved `DSP count` in assumptions. Reject a simultaneous Quantity, ambiguous groups or double charges. Check the SHARC rate separately from the other families. A rate is a benchmark for the function and does not imply chip identity or performance.
4. Run the observation audit and then project the changes with all existing rows through `readHardware`. For an incremental audit explicitly name the selected fields. A partial observation does not certify the rest of the device. Reconcile by model the unchanged paths and circuit alternatives, processor count times checked cents in both modes, and the rounded sheet amount. For `Case basis = Sheet`, include it in the trial subtotal only for documented `Sheet metal` fabrication. If the process is unknown, check that both charts exclude the amount and only the separate trial reference subtotal adds it once. For `Comparison`, expect no such subtotal. Check omitted amounts, tooling examples at 1,000, 10,000 and 100,000 units, each alternative share and subtotal after rate edits, invalid input and reset. Verify that the two languages agree and the comparison-only case never enters either chart.

## Trace circuit stages

Follow [Hardware Stages](../../../docs/hardware-columns.md#hardware-stages). Compare the current export with the saved schema. Old observations without stage fields supply leads only. Do not add zero stages to migrate an old model. Use the simple path calculation only when the source supports its assumptions.

1. Trace each channel through the signal diagram, including effects, analogue summing, individual tracks, USB and recorder branches, phone returns, click, inserts and monitor switches. A channel copied after conversion consumes one converter channel. The same mix sent to several outputs can have separate drivers. Document the point of conversion. USB counts, jack shape and the capacity of a fitted part cannot establish quantities.
2. Give every analogue row a role when using stages. Internal In, Internal Out and Mixer Out require evidence of an internal analogue signal, zero sockets and a blank socket group. Require a socket group on all other analogue rows. Split a confirmed two-way TRRS jack into input and output paths. Give exactly one row the physical count and the other zero. Set signal sharing separately. Check both function notes. An insert send/return stays an Insert. Check for physically separate jacks on a headset connection. Do not sum alternate modes or discard separate installed circuits.
3. For verified counts record Kind, Quantity and Path IDs for each stage, including a sourced zero with no paths for an absent kind. Use a single stage for a shared circuit, even with several path IDs. Check preamps independently of connector shape, analogue stages before a mix, ADC and DAC channels, driven line channels and stereo headphone amplifiers. Keep unknowns distinct from zero. Check whether a comparison part applies and disclose unpriced special functions in both languages.
4. Reopen the source for every stage, including zeros. Preserve the heading, printed page, PDF position, diagram labels and quote. For verified counts use `stage:<id>` with `*` or `Quantity` in Hardware Evidence. A bounded converter needs `*` supporting both limits or separate `Quantity` and `Maximum Quantity` evidence. Compare physical and functional totals to the catalog and explain differences. Do not collapse citations from distinct locations. A digital-only model may have an unpriced reference view. Do not invent analogue rows or prices.

### Locate the switch or branch

Trace each source forward and each destination back to the branch. Record which socket, input stage, converter, driver and amplifier each route uses. Keep the signal relationship separate from physical socket ownership.

- If two inputs switch into one ADC, count the common conversion once. If each passes through its own ADC before selection, count both even when only one is audible. A functional replacement or a muted track alone cannot settle the circuit count.
- For a digital-to-analogue converter (DAC) feeding several outputs, locate the split and check downstream drivers separately. Two jacks can share one headphone amplifier. A pair of independent stereo amplifiers can also reproduce the same mix. When the sources leave this open for two headphone jacks under one level control, apply the counting rule in [Hardware Stages](../../../docs/hardware-columns.md#hardware-stages).
- For example, a rear panel drawing and a specification of one stereo AUX output establish `Sockets=1` and `Output Channels=2` in separate observations. To count DAC channels, also trace the main and headphone outputs. With three stereo pairs, document whether a shared pair (two channels) and separate pairs (six) are both possible before using a bound.

### Bounded converter counts

- Trace shared and separate conversion for the same documented signals. Use `Routing=Possible` only with a named parent and both path IDs on the same bounded ADC or DAC stage or the same converter stage varied in approved designs. Check the lower and upper limits against the original diagram or signal descriptions. Hold missing sources, socket counts, main mic preamp counts and configurations. Compare an uncertain drive stage only on an established path under the rules below.
- Sum minima and maxima by direction across the entire product, including exact rows in both sums. Compute `ceil(max(adc / 4, dac / 8))` twice. Reject a change in comparison chip count. Never round by stage, average the bounds or write the minimum as an exact value. Verify the displayed uncertainty in both languages and check the costs at both endpoints. For example, at four ADC channels, two to six DAC channels require one comparison chip throughout. Four to ten DAC channels would change the count from one to two. Reject the latter as a range. It requires explicit designs or remains on hold.
- For conflicting connector counts, keep the disagreement in the run record. Check the exact variant’s labelled panel against its signal diagram and regional specifications. Count separate jacks even when they feed one circuit. For a configurable product require the selected order code, configuration-specific evidence and a bilingual explanation of which version is priced. Keep alternate cards out of the count.

### Verify TRRS

1. Independently reopen the exact model's manual, panel, level controls, mode descriptions and FAQ. Match [one approved layout](../../../docs/hardware-columns.md#trrs) and the catalog counts. Require a documented analogue phone send, fixed main preamps, exclusive combo alternatives and two headphone jacks carrying the same mix under common control. Distinguish phone playback via USB from a return over the same analogue jack. Treat CTIA as the basis of the assumption only. A documented mono phone send such as GO:MIXER PRO-X uses the ordinary rules.
2. Check `Phone Send`, and speaker and AUX when present, for separate citations of `Role`, `Interface`, `Domain`, `Sockets` and `Socket Group`. Reject wildcard evidence, channel counts, routing or parent here. Verify the camera's two channels separately while leaving its source open. Do not discount a driver for an unknown feed. Require one `TRRS` entry of 1 with both reasons in `circuits`. Reject extra signal exceptions, fictitious paths and changes to physical counts.
3. Verify the six stage groups against the linked paths. Mic preamps and the stereo headphone amplifier stay fixed. For input stages, A/D, D/A and line drivers check blank observed quantities and path-only citations. Recompute the [four totals](../../../docs/hardware-cost.md#trrs) from base and overrides. D/A equals drivers plus two. Charge a driver per non-headphone output signal. Check all permitted combinations once, including the base.
4. For P2 check main and camera L/R plus one LIVE send. Compare zero, one and two additional input stages with matching A/D on the same jack. Require one comparison chip throughout, zero published differences and trial differences of one and two input rates. Do not infer the P1 camera connection.
5. For E2 Gen2 check two XLR inputs, two STREAM OUT jacks, assumed stereo AUX, Sing Along and the receive-only Bluetooth FAQ. Leave phone returns out. Cross two or one speaker signals with zero or two additional input stages and A/D after reception. The extra pair increases A/D from four to six and adds one comparison chip. Mono saves one driver. Verify the combined change and keep receiver costs separate.
6. Project through `readHardware` and check the warning, phone-standard link and signed differences on both language pages before and after rate changes, invalid input and reset. Reject a missing design, unsupported sharing, an unexplained switch or variant, or any other uncertain layout.

### Verify the guide output

1. Reopen both official documents under the refusal rules. Check model, revision, panel labels, available settings and source selection. Apply the [guide output rule](../../../docs/hardware-columns.md#guide-output) only if one additional balanced line mode on an existing headphone jack is the sole disputed function. Absence from a guide does not disprove a feature. Reject incomplete guide routes, uncertain signal counts, unverified switches within the selected configuration or a conflict over the connector itself. A missing source cannot qualify.
2. Recount one independent stereo headphone output and all independent line outputs against the first sheet. Trace each output once to D/A and once to the appropriate driver or amplifier. Require fixed quantities and one bilingual `Guide output` entry with numeric value 1 in `circuits`. Reject additional circuit or signal assumptions and ranges. Keep enclosure and DSP decisions separate. The batch audit checks stages. Inspect the two proposed `function:output` citations separately and run `readHardware` on the projection. Require one `Guide` and one `Specification`, distinct documents, the same date, precise headings and matching bilingual notes. Check that every path and fixed stage cites that day's guide. Reject a reprint or identification by URL fragments alone.
3. For [SSL ALPHA 8](../../../docs/hardware-cost.md#ssl-alpha-8) match the guide's panel tutorials and settings 2 and 5 to the product page's Headphone Output. Confirm eight rear outputs and three headphone settings (+18, +10 and 0 dBu). Keep the +24 dBu mode unconfirmed. Hold and reassess if the manufacturer documents the switch. Confirm eight A/D and ten D/A channels, two AD1938 equivalents, nine output sockets and one stereo amp in both designs. Compare eight rear drivers with one more for the same jack. Reuse costs zero extra. A dedicated driver adds the current ADA4075-2 rate. Check both languages, both modes, edited trial rates and reset. Verify the guide limitation and citations beside the estimate. Keep first-sheet specifications unchanged.

### Verify unconfirmed headphone signals

1. Check [the single-jack conditions](../../../docs/hardware-columns.md#unconfirmed-headphone-signals). Check one Headphone Output and no Analog Main Output, Analog Line Output or RCA Output on the catalog row. Confirm the monitor source, physical socket, routing and absence of any other analogue output. Reopen the signal and jack descriptions. Keep any competing routes or further widths on hold. A microphone input described as single-channel or a stereo application mode cannot resolve output width.
2. For [MVX2U Gen 2](https://pubs.shure.com/view/guide/MVX2U-Gen2/en-US.pdf#page=4), check pages 4 and 15. Verify the six individual jack field citations. Reject a wildcard, an asserted output count, a second socket, any branch or any shared socket group. On the dedicated `dac` and `headphoneAmps` stages require only the same path ID, both quantities blank and evidence for Path IDs only. Require a sourced zero for line drivers. The only circuit proposal is `Headphone signals` / `Mono or stereo` with both reasons. Require clean staging and a workbook projection.
3. Independently calculate one and two D/A channels with one SSM6322 equivalent each. Compare every component, group, rate and quantity before rounding. Require identical subtotals and shares for both modes, after a rate edit, at zero and after reset. Verify the unconfirmed status, 1–2 range, both reasons in their respective languages and $0.00 difference on the detail pages. Reject any change, even one hidden by rounding. The catalog must make no new playback claim.
4. Keep signal uncertainty distinct from circuit uncertainty. For ZG01 verify the stereo phone connection and [signal diagram](https://data.yamaha.com/files/download/other_assets/3/1549773/zg01_en_ug_b0.pdf#page=41). The two mic jacks switch into one gain path. Compare 2/2, 3/2 and 3/3 input stages and A/D channels with 3–5 D/A channels. Expect one comparison codec throughout. The additional input stage changes only the trial subtotal. Hold a line output of unknown width if one and two drivers cost different amounts.

### Verify internal return signals

1. Follow [the internal signal conditions](../../../docs/hardware-columns.md#unconfirmed-internal-signals). Trace the internal effect send and return destinations from the current manufacturer's documents. Exclude a physical AUX return, an unknown source or route, other widths and a second unresolved signal. Check the five explicit path fields, no channels, sockets set to zero, no socket group, parent or child, and exactly one dedicated `dac` link with both quantities blank. Cite only `Path IDs` on the stage.
2. Require one bilingual `Internal signals` / `Mono or stereo` proposal outside observations. Reject a headphone assumption or a `Circuit:` override of the return. Recompute totals for each width **inside each design**. Match all components, quantities, rates and groups before rounding. Compare both modes and every share, including an edited trial rate, zero and reset. Reject a mismatch even in one alternative.
3. For X1222USB check the FX controls on page 32 and USB and send specifications on page 49. Three A/D channels and three or four D/A channels fit one AD1938 for each of 18, 19 and 20 input stages. Verify both languages show 3–4 and $0.00 for the return separately from the additional input costs. With seven other D/A channels and three A/D channels, eight and nine outputs need different chip counts. Reject that case.

### Compare circuit designs

1. Consider `inputStages`, `adc`, `dac`, `lineDrivers` and `headphoneAmps` on confirmed paths. For `mic` apply the [auxiliary microphone checks](#verify-auxiliary-microphones). Check the model, physical sockets, switch positions that are known, simultaneous signals, drivers and stereo amplifiers independently. Identify exactly which split or converter placement the source leaves open. Preserve the unresolved fact in the research record. Missing routes and contradictory facts cannot be resolved by inventing designs. Prefer an evidenced invariant range if it fully describes the uncertainty.
2. For an assumed count check `Kind` and `Path IDs` in observations. Cite `stage:<id>` with `Field=Path IDs` only. Withhold `Quantity`, `Maximum Quantity` and wildcard evidence on that stage. No circuit assumption gets a source verdict. Inspect the separate `circuits` array in both batch and proposal. Use [the workbook rules](../../../docs/hardware-columns.md#assumed-circuit-counts). For example a base and alternative for stage `adc` can be recorded as follows.

   ```json
   [
     {"Assumption":"Circuit:base:adc","Value":9,"Reason EN":"Use a dedicated talkback channel.","Reason JA":"通話用に専用の変換回路を使います。"},
     {"Assumption":"Circuit:shared:adc","Value":8,"Reason EN":"Share one conversion channel with talkback.","Reason JA":"通話時は変換回路を1本共用します。"}
   ]
   ```

3. Reject unknown stages, fixed counts or bounds on the target, missing or duplicate keys, invalid or unchanged overrides, missing translations and mismatched reasons within a design. A baseline requires an alternative for each assumed stage except the unchanged driver and D/A totals in the [TRRS camera layout](#verify-trrs). Check that each design applies only its own overrides to the base. Keep one price table for all designs. No monetary fields belong in `circuits`.
4. Check `unresolvedStages` and the workbook projection. Recompute total stage counts and comparison chips per design, including both endpoints of other ranges. Compare subtotals in cents under identical rates. Verify alternative minus base for both modes including zero. An extra two input stages at $1.50 add $0.00 with published prices alone and $3.00 with trial rates. Test an edited rate, zero, invalid draft, mode changes and reset. Check that the base chart, table and percentage order stay consistent. Check static and interactive output in both languages. Reopen the workbook after an approved write and reconcile every circuit row with its approved design.

### Verify auxiliary microphones

1. Independently trace the main inputs, headset, external talkback or other alternate mic in the manufacturer's manual. Check [the workbook conditions](../../../docs/hardware-columns.md#auxiliary-microphones). Match each fixed `mic` row to the input channels on its `Mic` paths, with no gaps or repeats. Compare the positive fixed total to `Mic Preamps` in the current catalog. Reject an unknown main count or a design that changes it.
2. For each `Aux Mic` verify a distinct physical mono input and a single socket owner. Only a headphone output may share the group. Require a whole-row citation or individual evidence for the interface, role, sockets, group, input channels, routing and any parent. Verify `Independent` or the selected `Mic` or `Internal In` parent for `Switched` or `Exclusive`. Trace the input stage even at zero extra charge. Check selection separately from the number of installed circuits. For Razer Audio Mixer use the Master Guide, PDF pages 7, 9, 17 and 21. Chat is virtual playback. Mic Setup selects the physical input. Check Notes independently.
3. Accept only auxiliary paths on an assumed `mic` stage, each once. Check the stage citation for `Path IDs` only. Reject an installed quantity, an assumed upper bound, a nonzero base or more equivalents than linked paths. Keep the main count, sockets, and roles constant. Recheck each design's input stages and converters across the entire device. Leave uncertain routes on hold.
4. In both languages verify zero additional charge in the base, and one SSM2019 reference rate per additional equivalent in both modes. On M62 compare 2 versus 4 equivalents, 4 versus 6 input stages and A/D channels, and 2 D/A channels throughout. The final alternative adds two SSM2019 and one AD1938. Adding trial rates also adds two input stages. Test an edit, zero and reset. Changing the trial rate cannot change the public-rate difference.

### Verify output branches

1. Trace each jack to its documented source in the exact model. Keep selectors, mixed signals, external sends before conversion and independent playback apart. Verify which outputs are simultaneous. Do not infer a driver from an impedance difference or a converter from a volume control. A known source with an unknown drive stage can qualify. Hold a socket with an unknown source unless the [TRRS comparison](#verify-trrs) specifically prices it separately without sharing. For example, recheck RCA and USB separately on QX1204USB and Q1204USB.
2. Follow [output circuit designs](../../../docs/hardware-columns.md#output-circuit-designs). Preserve fixed counts and the shared-mix, shared-level rule. For separate level controls on one mix, compare positive stereo amplifier counts on the linked headphone paths. Reject a count below the independent mixes or above the stereo pairs. Recompute D/A independently. On Aurora(n), two amps to one removes $2.97. A separate D/A pair alone adds $0.00.
3. Check each varied line stage against its channel capacity. An assumed zero keeps its path and socket. Require a named branch and a positive supplying input, line or headphone stage in that design, with the sole exception of [documented analogue mixer sends](#analogue-mixer-sends). Check partial sharing channel by channel. Keep a fixed absent kind as the sole sourced zero with no paths. Reject missing parents, invalid roles and zeros for other assumed kinds. Check joint changes and inheritance, including eight shared sends (−$9.04) plus two independent monitors (+$2.26), net −$6.78.
4. Compare the rendered component quantities and unit rates with each design, including a reference used only by an alternative. Test zero to one and one to zero. For a mono Amp Out, one extra driver adds $1.13 in both modes. The base still counts the headphone amp and the physical jack. Edit a socket rate, enter zero and an invalid draft, switch modes and reset. Check both languages, subtotals, deltas, sorted chart and table. Validate that neither the jack count nor the price of any later component changes with the design.

### Analogue mixer sends

1. Open the manufacturer's block diagram independently. Trace both ends of each channel, including switches and the position of the tap relative to level controls. Confirm that the named analogue mixer output actually supplies the send. Matching citations alone cannot prove connectivity. A generic `Internal Out`, digital bus or jack description cannot justify a zero.
2. Check that each `Mixer Out` has analogue domain, independent routing, positive output width, no inputs, no parent, zero sockets, no socket group and no stage membership. Require at least one child. Every child must be a `Send` with `Shared`, `Parallel` or `Switched` routing, within the parent width. Each send belongs to exactly one line-driver stage. Check its capacity for fixed as well as assumed counts. Confirm the send and return sockets separately.
3. Compare the source's `Role` observation with the send's `Shared With` observation and repeat on Hardware Evidence. Reject missing, wildcard-only or mismatched URL, date or section references. Check the printed page, PDF position and signal labels. Retain `Field=Path IDs` for an assumed driver stage. Do not add a converter or a cost for the mix itself.
4. On KEY-LARGO trace FX MIX through FX MONO to FX SEND and MAIN-FX MIX to the volume pedal send. Keep four balanced drivers, six output sockets and two D/A channels. Check each stereo send separately (+$2.26 each) and both together (+$4.52) at the published rates. Confirm the unpriced mixer explanation in both languages.

## Reconcile and preserve

- Compare labelled axes and units, drawing versus table, protrusions, rack configurations, typical versus maximum power, supply ratings versus consumption and adapter inclusion. Keep missing heights and unitless values unresolved. Preserve the two horizontal labels when [the dimension checks](#check-the-dimensions) pass. Distinguish remote phantom control from local supply. Trace shared versus summed inputs, parallel outputs, headphones using one amplifier, inserts, USB/SD exclusions and talkback. Check the cost model can represent the verified path. Never infer converters or chips from connectors or software.
- Record field, status, reason and next check. Distinguish no investigation recorded, not located in examined documents, unavailable, refused or skipped, ambiguous, conflicting, pending independent review, confirmed and explicitly inapplicable. A blank alone proves none of these causes. Retain competing values. Separate historical failures from URLs still unresolved after later readings. Count models, fields, observations, URLs and pages separately and note overlaps and optional fields.

## Check the workbook

On resumption and before counting candidates, run `shasum -a 256 -c "$run/workbook.sha256"` from the repository root. If the digest is missing, unreadable or mismatched, preserve the previous directory. Repeat the [entire setup block](#select-and-check-a-copy) in the intended checkout to create a new `run` with its own revision, workbook digest and target export. Verify the new digest with the same command. Stop on a failed setup or repeat check.

Recheck actual `Hardware` membership even if the catalog export is identical. A hardware-only change can leave every target unchanged. If the original digest matches, continue with the checked run after reconciling any field or identity changes. When starting a replacement run, reconcile earlier checkpoints with current fields, identities and registrations, then rebuild the batch, audit, candidate list and proposals in the new directory. Never replace a digest in place to make a prior batch pass.

## Check a proposal against its scope

[Check the workbook](#check-the-workbook). Keep the full current `batch.json` and its audit, including competing values and failed lookups. Check that `missingProducts` equals the catalog outside the requested scope. Inspect stderr as well as the report on failure. Count distinct affected models and fields separately from conflict entries. Record the decision for each disagreement. A supported choice must explain the rejected reading or condition. Withhold unresolved facts. Hold unresolved circuits outside the design procedure and apply the documented dimension exceptions only to dimensions.

Before generating proposals, save the independently reviewed candidate slugs as a JSON array in `scope.json`. Account for existing registrations, candidates and holds separately. Record a reason for each hold. For an empty candidate list report zero and the holds. Otherwise prepare `proposals.json` in the same batch format from confirmed observations only, with any approved `circuits` kept outside `observations`. Preserve the originals, including the rejected alternatives.

From the repository root, check the candidate set against the current export. The [audit](../../../tools/hardware.js) checks structure and field values. The additional checks below catch a dropped candidate, mismatched slug or unreviewed observation. They cannot verify the meaning of a source.

```sh
node --input-type=module - "$run" <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audit } from './tools/hardware.js';

const read = name => JSON.parse(readFileSync(process.argv[2] + '/' + name + '.json', 'utf8'));
const { targets } = read('targets');
const scope = read('scope');
const proposals = read('proposals');
assert(Array.isArray(scope) && scope.length > 0);
assert.equal(new Set(scope).size, scope.length, 'Duplicate slug in scope');
const catalog = new Map(targets.map(t => [t.slug, t]));
const selected = scope.map(slug => catalog.get(slug));
assert(selected.every(Boolean), 'Unknown slug in scope');
for (const row of proposals) {
  const target = catalog.get(row.slug);
  assert(target && target.Brand === row.Brand && target.Model === row.Model, row.slug);
  for (const o of row.observations) {
    assert(o.verdict === 'confirmed' && typeof o.reason === 'string' && o.reason.trim(), row.slug + ' ' + o.record + '/' + o.field);
  }
}
const result = audit(selected, proposals);
console.log(JSON.stringify(result, null, 2));
for (const key of ['missingProducts', 'conflicts', 'unresolvedStages', 'unresolvedDimensions'])
  assert.deepEqual(result[key], [], key);
assert.equal(result.withValues, scope.length);
JS
```

Resolve failures before projection. Inspect `incomplete` field by field. It includes optional fields and documented omissions. A positive observation count can still describe only a panel or a power supply. Reconcile each proposed value with the reviewed batch and check route coverage and the separate bilingual function citations before counting a model as ready.

Report existing registrations, ready additions, holds and the projected total separately. Count actual registrations by `Brand` and `Model` in the chosen workbook's `Hardware` sheet. Neither the target export, a `partial` acquisition status nor a successful projection establishes membership. To verify a historical addition, compare the keyed rows before and after the recorded change and match the saved workbook digest. After an authorized write, reopen the workbook and compare the actual additions, prior rows, first two sheets and assumptions with the approved scope.

## Report an incremental update

1. For each requested model compare the original question to the confirmed fields. Count each model once under primary additions (including partial answers), other additions only, or no additions. Give field totals separately and identify overlapping categories. Distinguish missing sources from inconclusive readings. Never count an incidental finding as resolution of the original question.
2. Match proposed cells and evidence keys against the current workbook by brand and model. Flag occupied cells and duplicate citations before writing. Reconcile each `incomplete` field against existing rows and documented omissions. An incremental submission can omit already registered values. Check the requested set and the confirmed proposal separately, then project the combined workbook.
3. Compare the old and proposed estimates with the same rates. Check amounts and shares per function and subtotals for both modes and all circuit alternatives. Inspect the English and Japanese sections for changes in check dates, source links and explanatory notes separately. Report zero cost changes explicitly when the calculator does not use the added fields. After an approved write repeat the comparison on the reopened workbook and generated pages.

## Save a new snapshot

A full research snapshot requires separate authorization. For [routine PDF archiving](pdf-archive.md) alone, use the local PDF directory and skip the records transfer. For a full snapshot, prepare the PDF objects and indexes in step 1 and finish verification before cleaning up downloads.

1. Prepare a new dated snapshot in the full copy. Use a fresh numeric suffix for another run on the same day. Never overwrite an earlier snapshot or its manifests. Keep all models, including previous registrations, failed attempts and rows with no observations. Include evidence, URLs, revision hashes, permitted originals, page text and visual checks. Deduplicate identical bytes while retaining URLs and variants. Remove cookies, signed query parameters, user paths, browser state and unrelated logs.
2. With the full copy's trusted reader, run `python3 -B "$reader" seal "$snapshot" --apply`, then `python3 -B "$reader" verify "$snapshot"` and the matching stage checks. Stop the transfer if any check fails.
3. Copy the new dated directories to unused paths in the separate records checkout. Retain records, indexes, manifests and reusable tools. Exclude `objects/`, `search/` and `*.html` at every depth. Preserve all manifest entries, including those for files kept only in the full copy. Compare the file inventory and hashes with the verified source. The retained files and manifests must be byte-identical.
4. Switch to the records checkout's reader and run `python3 -B "$reader" records` in isolation. Confirm the missing counts by kind and compare `show` or `batch` output with the full copy. Report any discrepancy. If either destination is unavailable, keep the work in the ignored run directory and report which steps remain incomplete.

Keep archived source material and research checkpoints out of public Git, builds and PR attachments. Saving records does not authorize a workbook write. Repeat discovery step 4c before any write, including its rate check and approval.
