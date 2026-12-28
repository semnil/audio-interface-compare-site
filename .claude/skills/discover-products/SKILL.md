---
name: discover-products
description: Operational skill for catalog audits, which detects new products not yet listed in data/audio_interfaces.xlsx (audio interfaces, USB/streaming mixers, streaming devices) from official sites and carries them through spec collection → adding rows → verification. Always use this skill for requests about adding listed products or the completeness of the catalog, such as 「新製品を検出」 (detect new products), 「新機種を探して」 (look for new models), 「カタログ監査」 (catalog audit), 「未収録機種の発見」 (find unlisted models), 「ラインナップの更新チェック」 (check for lineup updates) or 「生産終了になっていないか確認」 (check whether anything was discontinued). Verifying the accuracy of existing data is the scope of the verify-products skill (this skill is the side that "finds what is missing"). A request to update the data as a whole (「データを更新」) goes to the update-data skill, which runs this skill as one of its stages. Use step 4c only when the operator requests hardware research.
---

# Operating new product detection (catalog audit)

Detect current products not yet listed in the xlsx from the brands' official sites, and run them through the operator's listing decision → spec collection → adding rows → connecting to verification. The work area is `tools/discover/work/` (outside git).

For PDFs read in the browser or downloaded during discovery or spec collection, follow [PDF storage, indexing and download cleanup](../verify-products/pdf-archive.md), including runs that stop before an xlsx change.

## Scope (premises of the listing decision)

- What is listed: current audio interfaces + USB/streaming mixers + streaming devices
- **A digital mixer whose USB audio interface is built in or fitted at the factory is a USB mixer** and is in scope like an analog one, whatever its size (listed: Behringer X32 and WING, Allen & Heath Qu, YAMAHA DM3, PreSonus StudioLive). Out of scope: USB only for playing from or recording to a memory stick, and USB audio that needs an option card
- **Pro Dante/MADI/AVB/converter/PCIe-class gear is deliberately kept to a minimum** (the curation policy in AGENTS.md). Even when found, it is not listed by default; report it as a candidate and ask for the operator's decision
- Products that are only announced, on pre-order or "coming soon" are not listed. Listing needs shipping evidence (the `status` / `evidence` of step 1, settled in step 2c)
- **Only a recorded decision of the operator keeps something out.** [brand-inventory.json](brand-inventory.json) holds them in `kept_out`, each with its date and source. "Not proposed this time", "not shipping yet" and "evidence too weak" are deferrals: they are reported again in every cycle with their current status. Never turn a deferral of one model into a rule about its product group (real case: "DM7 and TF not proposed" became "digital desks are out of scope" in the next cycle's agent input, and every digital mixer of the listed brands went unreported)
- Listed models that disappeared from the official list are **only reported** as removal candidates (for the evidence rules of removal and recording in REMOVALS, see the verify-products skill)

## The brand inventory

[brand-inventory.json](brand-inventory.json) is tracked in git, because the sweep of listed brands cannot see a brand that has no row yet. It holds:

- `kept_out`: brand, model or product group, the operator's decision, its date and its source. `*` as the brand means every brand, and those entries go to every agent of steps 1 and 2. Quote an entry as it stands in an agent's input. Do not summarise or widen it
- `brands`: every brand outside the catalog that was checked, with its official site, `result` (`in scope` / `nothing in scope` / `no current product` / `refused` / `unconfirmed` for a known site that did not answer or could not be read / `no official site found`), the date of the check, and the in-scope models found with their URL (empty when none was found) and status. A brand with known in-scope models is `in scope` also when its site refused
- `refused_hosts` of a brand: the hosts that refused automated requests. Give them to the agents of step 2 together with the lists of tools/verify/workflow.js. A host of a listed brand goes into those lists instead (tools/verify/README.md "Fetch ladder and the refusal rule"), because the verification agents need it too

Update it at the end of every run: add the brands checked, move the date, and record each new decision of the operator in `kept_out`. Which brands it holds follows from the rows of the workbook the run leaves, not from an approval:

- Remove a brand once one of its models has a row, after moving its `refused_hosts` into the lists of both workflow scripts. A brand approved for a later cycle stays, with its `refused_hosts`
- Add a brand whose last row the run removed (it has happened: Native Instruments), because the sweep of listed brands no longer visits it

## Procedure

### 0. Grasping the existing catalog

```bash
node tools/verify/export-products.js        # always re-run after an xlsx update (refreshes rows-full.json)
node -e "const rows=require('./tools/verify/work/rows-full.json'); const by={}; for(const r of rows)(by[r.Brand]??=[]).push(r.Model); require('fs').mkdirSync('tools/discover/work',{recursive:true}); require('fs').writeFileSync('tools/discover/work/catalog-by-brand.json', JSON.stringify(by,null,1)); console.log(Object.keys(by).length + ' brands')"
```

### 1. Brand sweep (parallel agents)

Split the Agent tool (general-purpose, model: sonnet) into batches of 5–8 brands each, and launch all batches in parallel in a single message. Elements that must be included in each agent's prompt:

- **"Do NOT delegate or spawn subagents — do the work yourself"** (with multi-brand instructions, agents have tried to delegate to and monitor subagents)
- The assigned brands and each brand's list of listed models (copied from catalog-by-brand.json)
- Per brand, its `kept_out` entries copied word for word from brand-inventory.json (not reported again), and the models deferred in earlier cycles (the candidate review file of the previous cycle in `tools/discover/work/`), which are re-checked and reported with their current status. Before launching, read the finished input once and remove every exclusion that has no entry in `kept_out`
- The meaning of each `status` value, copied from the rules of step 2c (`shipping` and `current-no-store` each need the evidence listed there; anything less is `unknown`)
- **Report every current in-scope model that is not listed, not only new ones.** An older model that was never listed is a gap just like a new release (real case: the X32 and X AIR families of a listed brand were missing for years)
- Fetch the official site's product list/category pages, enumerate the current in-scope lineup → diff against what is listed. **The only primary source is the official site** (retailers, review sites and communities are forbidden)
- The agent itself Writes the result to `tools/discover/work/sweep-<batch>.json` (a checkpoint. /tmp and scratchpads are forbidden). It also returns the same content in its final text
- Output schema (an array per brand):

```json
[{ "brand": "...", "sources": ["URLs of the list pages checked"],
   "new_candidates": [{ "model": "...", "url": "product page", "category": "...",
                       "status": "shipping | current-no-store | pre-order | announced only | unknown", "evidence": "official quote behind the status",
                       "note": "grounds for the scope judgement" }],
   "discontinued_candidates": [{ "model": "...", "evidence": "gone from the list, etc." }],
   "notes": "means used for fetching, caveats (3 sentences or fewer)" }]
```

For brands that cannot be fetched, have the agent write "unconfirmed" in notes instead of fabricating new_candidates. No fetch gets past a site's refusal (HTTP 403 or 429, a Cloudflare or other challenge, a CAPTCHA, a security-verification page): once a brand's site refuses an agent, the agent fetches nothing more from that host — no browser User-Agent, reader or cache proxy (r.jina.ai or any other), headless Chrome or screenshot against it, and no waiting until a challenge passes — and writes "unconfirmed (refused by the site)" in notes. Tell the agents the hosts that refused in earlier runs (`REFUSED_DOMAINS` and `REFUSED_HOSTS` at the top of tools/verify/workflow.js) and have them send those hosts no request, also as the target of a redirect (curl without `-L`, each redirect target checked before it is requested). The main session can then open that brand's list page in the operator's own Chrome through the Claude in Chrome extension, the way verify-products "Pages a site refuses" checks a row; Claude never completes a challenge or CAPTCHA there, and a brand the operator's Chrome cannot show either stays "unconfirmed". A list that was only partly read settles neither "no new products" nor disappearance from the list: fill the gaps from another official presentation (per-category pages, search results) or the individual product page, and for parts that cannot be filled, have the agent not put them into discontinued_candidates and write "unconfirmed" in notes. The authoritative fetch ladder and the refusal rule are in tools/verify/README.md "Fetch ladder and the refusal rule" (WebFetch → curl → headless Chrome dump-dom or a screenshot only for a page that answered without a refusal but renders with JavaScript or states values in images → sitemap search → PDF → move to an official domain).

### 2. Brands outside the catalog (every run)

The sweep of step 1 visits only brands that already have a row, so this step is what finds the others (real case: BEACN Studio was on sale for years and was found only when the operator named it). Run it in the same way as step 1, with agents of their own:

1. Visit every brand of brand-inventory.json whose `result` is `in scope`, `refused`, `unconfirmed` or `no official site found`. A brand whose official host is in its `refused_hosts` is opened in the operator's Chrome. Brands with `nothing in scope` or `no current product` are visited again when their last check is more than a year old or when a seed below names a product of theirs
2. Collect names of further brands, as names only, and look each one up on its official site: WebSearch for this year's releases and for lists of makers by product kind (USB audio interface, USB mixer, digital mixer, streaming mixer, guitar interface, XLR-to-USB adapter), the rankings of step 2b, and the makers in the indexes and results of the last measurement run (the newest `tools/measurements/work/cycle-*/`) that are in neither the catalog nor the inventory
3. For a brand with something in scope, list all its current in-scope models from its official list pages, not only the one that led there

Report every brand with its `result`, also the ones with nothing in scope, and write them back to brand-inventory.json. Whether to list a new brand is the operator's decision in light of the curation policy.

### 2b. Candidate seeds from retail category rankings (every run)

Rankings name brands that neither the catalog nor the inventory knows (real case: Audio-Technica AT-UMX3 was not among the 40 listed brands and went undetected). Use retail category rankings **only as seeds of candidate model names**. Rankings are not used as grounds for specs, lineups or production status (see Prohibitions).

- Where to fetch (JP market; take both, across categories):
  - 価格.com (Kakaku.com) audio interfaces: `kakaku.com/gakki/audio-interface/ranking_0172/` and the same `/hot/`
  - 価格.com (Kakaku.com) mixers (musical instruments): `kakaku.com/gakki/mixing-machine/ranking_2705/` and the same `/hot/`
  - **Streaming mixers/streaming devices are classified by some manufacturers in the mixer category rather than IF, so both categories are required** (AT-UMX3 is in the 「ミキサー」 (mixer) category on kakaku and does not appear in the IF ranking. It was caught at 7th in best sellers and 5th in attention in the mixer ranking)
  - Amazon.co.jp best sellers and the like tend to refuse WebFetch/curl (Cloudflare/CAPTCHA/503). Do not fetch around the refusal: skip that ranking and take the 価格.com (Kakaku.com) ones, or have the main session open it in the operator's Chrome as above
- Procedure: extract model numbers from the ranking → match against catalog-by-brand.json and keep only unlisted ones → **confirm each candidate's existence, scope, specs and production status on the official site** before putting it in step 3's candidate table. Do not take the retailer's category classification or spec notation as is (errors, color-variant part numbers, discontinued items, OEM and analog-only devices are mixed in)
- **What the official confirmation gate drops (report only, do not add)**: ① out of scope (real case: Audio-Technica AT-PMX5P is a portable analog mixer without USB) ② items that the official page shows to be discontinued — the same evidence as the removal rules (official 301/404, a discontinued notice, the official discontinued list) also applies to seed candidates (real case: YAMAHA QL1 is not collected even when it appears in the ranking, because Yamaha announced the end of production of the CL/QL series in 2024-09). Rankings keep listing discontinued items even as best sellers, so always confirm the currency of seed model numbers with the manufacturer
- Put the fetched rankings in `tools/discover/work/` as seeds (e.g. `seed-mixer-ranking.json`), and do not copy them into commits/reports as grounds. Rankings change daily (especially hot), so fetch them each time a periodic run happens

### 2c. Confirming weak evidence (parallel agents)

Settle on the official site the candidates whose `status` is `unknown` or rests only on weak evidence, and the discontinued candidates with weak evidence, before step 3. Rules to put in the prompt:

- Strong evidence of shipping: an official store page with a price and an active add-to-cart (not pre-order or "notify me"), an official "now available" / "now shipping" announcement, an official release date in the past
- A maker that sells only through dealers and shows no price or release date for any of its models (Behringer, Midas, TC-Helicon, Allen & Heath, ICON) can never meet the rule above. `current-no-store` is its equivalent of shipping, and needs all of these: the model is in the official current lineup, not on a legacy or discontinued list (for Behringer, Midas and TC-Helicon, `isLegacy: false` in the page data); nothing on its page says coming soon, announced or pre-order; its manual, driver or firmware is published; and the page has a dealer or "Where to buy" route
- Weak evidence (stays `unknown`): one of those four alone, or any of them for a maker that does show prices or a store for its other models
- Strong evidence of discontinuation is the same as the removal rules (official discontinued/EOL list, a discontinued notice, an official 301/404); "sold out", "notify me" or a missing entry on one category page is weak
- Official sources only; retail and review sites are never evidence

### 3. Candidate review (operator's decision)

Match all batches' new_candidates against catalog-by-brand.json to exclude notation variants of already-listed models, then present them in a table of "brand / model / category / URL / scope judgement / shipping status and its evidence" and ask for a decision on whether to list them. discontinued_candidates are shown separately as removal candidates after confirming the evidence.

### 4. Spec collection (parallel agents)

Collect only the approved models in parallel, a few models per batch. When run from the update-data skill, the models are those proposed for listing, collected before the operator's decision, which that skill asks in its stage 5. Elements that must be included in the prompt:

- No delegation (same as step 1)
- Row JSON keys = exact matches of the xlsx header names. Generate the header list from COLUMNS in `src/build.js`, the authoritative contract, and pass it (do not reimplement reading the xlsx):

```bash
node -e "import('./src/build.js').then(m=>console.log(JSON.stringify(m.COLUMNS.map(c=>c.label))))"
```

- The authoritative cell format conventions are "Cell format conventions" in the verify-products skill. Collection agents cannot read other skills, so copy the authoritative text of the conventions into the prompt
- **Unpublished measurements (DR/THD+N/EIN) are blank. Never fill them in by guessing** (prevents fabrication)
- `Product Page URL` is required (it becomes what the verification pipeline verifies against)
- `Measurement Reports` only when found, in the form `[label](url) / ...`. For this column only, measurement sources (ASR/RMAA/Sound on Sound, etc.) other than the manufacturer are allowed. The search for third-party benches is done in step 7
- The agent itself Writes the result to `tools/discover/work/rows-<batch>.json` (an array of {Header:value})

### 4b. Recounting the jacks of mixers (parallel agents)

Verification compares rows with the product pages, which mostly state channel counts rather than jack counts, so it does not catch jack-count errors. For mixers and other rows with many jacks, have an agent that did not collect the rows recount every input and output jack from the official manual under the cell format conventions, and compare with the collected values. Adopt a difference only after reading the quoted manual text yourself.

### 4c. Hardware evidence on explicit request

Run this step only when the operator requests hardware research. Start here and stop after the hardware checks in verify-products. Skip product discovery, row changes, measurement collection and release steps. Never infer values for Hardware Assumptions from product sources.

1. Read [the workbook schema](../../../docs/hardware-columns.md) and the [fetch and refusal rules](../../../tools/verify/README.md#fetch-ladder-and-the-refusal-rule). Follow [Select and check a copy](../verify-products/hardware-research.md#select-and-check-a-copy) to export the current targets and field labels into a fresh dated run directory. Look first for the full copy in the primary checkout, including when working in a linked worktree. Check the full copy with `verify` and its stage checks, or a separate records-only checkout with `records`.
   [Match current targets](../verify-products/hardware-research.md#match-current-targets) before collecting. Keep one checkpoint per slug. For each gap, [choose the source and search terms](../verify-products/hardware-research.md#find-evidence-for-an-open-question) that could distinguish the competing readings. Record the requested model list independently of which searches succeed. Follow the [document and PDF procedure](../verify-products/hardware-research.md#collect-documents) for new evidence.
2. Read the exact generation's official specifications and relevant manual sections. Record dimensions with explicit axes and units, enclosure material and finish, power conditions, included adapter and controls. Check the connector diagrams for socket counts, signal channels and shared paths. Keep recording media, USB data, power-only ports and analogue channels distinct. Enter a fitted part only when the manufacturer or component maker identifies it for this model. Exclude reference prices, production assumptions and software. Use exact model names and verify the destination after redirects.
   **Controls and power.** Use [the control and supply checks](../verify-products/hardware-research.md#check-controls-and-power) before proposing a total. Record which physical controls were included or excluded and the input conditions for each rating. Keep partial counts and competing readings in research.
   **Enclosure and dedicated DSP.** For every requested model check the exact generation, family coverage, specifications, manual and processor diagram. Collect the housing material and fabrication method independently. Distinguish a whole chassis from a frame, finish or knob. Record a fitted processor's family, identifier and physical quantity only as stated. A singular chip mention is evidence of presence. Leave the count blank unless explicitly stated or unambiguously drawn. Distinguish cores, features, shared USB processing and FPGA resources. Preserve separate outcomes for each missing attribute and source. [Check enclosures and processors](../verify-products/hardware-research.md#check-enclosures-and-processors).
   Keep `Case basis` and `DSP count` proposals separate from observations and from circuit designs. Follow [the assumptions contract](../../../docs/hardware-columns.md#enclosures-and-dedicated-processors). Record both reasons and present the affected products, comparison amounts, omissions and subtotal changes. Never infer production volume from price or write a comparison part as a fitted chip. Verify ADSP-21489 for SHARC and ADAU1452 for the other supported families during the full price check.
   When adding a material or process to an existing product, [recheck any enclosure comparison](../verify-products/hardware-research.md#check-enclosures-and-processors). Present any required removal separately for approval.
   [Check the dimensions](../verify-products/hardware-research.md#check-the-dimensions) before marking the enclosure complete. Preserve the manufacturer’s horizontal labels. Use `Length (mm)` with one of width or depth only when height is explicit and all three measurements belong together. If height is uncertain, collect width and depth together from one labelled specification. If the footprint is uncertain, withhold all dimensions from the proposed estimate. Preserve every measurement and conflict in research. Collect the actual location and bilingual reason for the omission, and verify all paths independently.
   For a mixer, switched monitor, phone return, dedicated output or a mismatch between socket type and function, [trace the circuit stages](../verify-products/hardware-research.md#trace-circuit-stages) before marking the model ready. Capture Role on every analogue path, Socket Group on external analogue paths and one `stage:local-id` record per circuit group. Keep unresolved stage quantities in staging unless the separate design procedure below applies. Only for bounded ADC or DAC sharing, collect the positive minimum in `Quantity` and the strictly higher limit in `Maximum Quantity`. Document both routes, bounds and citations. Mark possible sharing with `Routing=Possible` and `Shared With`. Never fill a bound from a USB track count alone. Verify that the aggregate comparison chip count is invariant before proposing a range.
   For conflicting connector descriptions compare the exact model’s panel, diagram and regional specifications. Keep competing evidence and obtain approval for any catalog correction. When the catalog combines variants, record the selected manufacturer ordering code and explain the estimate’s scope in both languages. Price alone cannot identify a fitted card. Never sum mutually exclusive configurations.

   **Phone sends over TRRS.** For an approved [TRRS layout](../../../docs/hardware-columns.md#trrs), verify the exact variant, analogue send to a smartphone, combo switches, headphone mix and level, and every socket in official documents. Distinguish a headset, an analogue phone jack and USB OTG. Check the camera or speaker controls separately. Never transfer P1 direct-monitor sharing to P2. A three-pole cable alone cannot establish stereo, and [CTIA](https://source.android.com/docs/core/interaction/accessories/headset/plug-headset-spec) describes only the phone side.

   - Stage the five documented fields separately for the phone group and, where applicable, AUX and speaker. Leave channel counts, routing and parent absent for these groups. For the camera cite stereo separately and omit unknown routing and parent. Store a documented wireless input as digital with zero sockets. Keep hypothetical returns and internal conversions out of observations. Explain the unknowns and any exclusions in both languages.
   - Put `TRRS` with numeric `Value=1` and bilingual reasons in `circuits` only. Retain source-backed paths and six stage kinds. Propose four base totals and only the changed counts for each alternative. For one phone jack with a camera, compare no return, mono and stereo return. For two with a speaker, assume stereo AUX, exclude phone returns and cross stereo or mono speaker with zero or two extra A/D channels after Bluetooth reception. Charge dedicated outputs throughout. [Verify all combinations](../verify-products/hardware-research.md#verify-trrs) and present results and omissions before writing. Hold any other undocumented layout.

   **Guide-only output.** With operator approval, stage the [configuration in the official user guide](../../../docs/hardware-columns.md#guide-output) when a separate official specification lists an additional balanced line mode on the same headphone jack. Verify the full guide configuration, source selection and exhaustive headphone settings. Keep both documents and the discrepancy in the run record. Hold any uncertainty within the priced configuration. Do not infer that the extra mode exists or is unavailable.

   Collect only the guide paths and fixed stages as observations. Cite the same day's guide for each. Prepare one same-day pair of `function:output` citations (`Guide`, `Specification`) with locations and identical bilingual notes outside observations. Propose `Guide output` with numeric value 1 and both reasons in `circuits`. [Verify the guide output](../verify-products/hardware-research.md#verify-the-guide-output) and show the reuse and dedicated-driver differences in both modes before writing. Never add a physical socket, signal, installed part or catalog change for the disputed mode.

   **Earlier manufacturer manuals.** For a missing recording output tap, follow [the reprint conditions](../../../docs/hardware-columns.md#earlier-manual-reprints). Try the original first. Record its URL and removal evidence, the omission in current documents, the exact model and edition, the actual copy URL and host, page, heading and figure. Never substitute a copy after an access refusal. Compare the labelled layout and electrical ratings against two distinct current manufacturer sources hosted separately from the copy on the same check date. Submit one copy for explicit approval with the bilingual limitation and the proposed driver charge. Keep the copy outside observations, solely as `function:output` / `Reprint` beside the current citations. [Verify the tap](../verify-products/hardware-research.md#verify-a-reprinted-manual) before projection.

   **Unconfirmed signal count.** Outside the TRRS exception above, enumerate every configuration compatible with the official route. Hold if any amount can change, even if the default subtotals agree. For a listening jack follow [the single-jack contract](../../../docs/hardware-columns.md#unconfirmed-headphone-signals) and [verify both widths](../verify-products/hardware-research.md#verify-unconfirmed-headphone-signals). This exception covers only one independent headphone jack as the sole analogue output. Confirm the source and switch conditions. Check the catalog for one headphone output and no main, line or RCA outputs. Keep unknown sources, routing and unbounded counts on hold.

   Record the six known path fields separately. Omit both channel counts on the jack. Collect only Kind and Path IDs for its dedicated dac and headphoneAmps stages. Keep the sole `Headphone signals` / `Mono or stereo` proposal and bilingual reasons in `circuits`, outside observations. Do not combine it with `Circuit:` designs. Present the two D/A counts, single amp allowance and identical charges in both modes for approval. Never infer stereo from a software control. For documented stereo connections such as ZG01 AUX, compare uncertain internal summing under the circuit rules instead.

   **Internal effect return.** Use [the internal signal rule](../../../docs/hardware-columns.md#unconfirmed-internal-signals) for one documented internal return with exactly two possible widths. Record the feed and destinations. Keep the socketless `Effect return` separate from external AUX returns. Collect the five named path fields individually and only Kind and Path IDs for one dedicated `dac` stage. Leave signal counts and both stage quantities blank. Propose `Internal signals` / `Mono or stereo` with bilingual reasons in `circuits`. [Verify both widths](../verify-products/hardware-research.md#verify-internal-return-signals) for the base and every other circuit design. Present the zero difference separately from design differences. Hold an unknown route or a cost change in any design.

   **Circuit assumptions.** Where the official route is known but the input split, conversion point, auxiliary mic amplification, line drivers or stereo headphone amplifiers admit alternative designs, follow [Compare circuit designs](../verify-products/hardware-research.md#compare-circuit-designs). Document the signals, switches, constraints and the missing fact. Collect only `Kind` and `Path IDs` on each affected stage. Do not assert an assumed quantity or maximum as an observation. Hold unknown signal sources outside the explicit TRRS exception. Always hold unresolved sockets, switch functions, main mic preamp counts and model variants in the priced configuration. Compare designs even when the cost difference is zero.

   **Auxiliary microphones.** Follow the [workbook conditions](../../../docs/hardware-columns.md#auxiliary-microphones) and [verification steps](../verify-products/hardware-research.md#verify-auxiliary-microphones). Confirm the fixed `Mic` preamps against the first sheet. Collect each documented external mono `Aux Mic` separately, including socket ownership, simultaneous use or selection, the other end of the switch and input-stage membership. Identify a shared headset jack once. Keep USB playback and virtual channels out of physical inputs. Record an unresolved main count or switch function as a hold.

   Only when separate amplification remains uncertain, propose a distinct `mic` stage linked solely to those auxiliary paths. Cite only `Path IDs` on that stage. Put zero additional equivalents in `Circuit:base:extra` for a stage named `extra`. Propose up to one additional equivalent per path, with bilingual reasons and separate `inputStages` and `adc` changes where justified. Preserve `Mic Preamps` and separate any evidence-based Notes correction from the designs.

   **Output paths.** Apply [output circuit designs](../../../docs/hardware-columns.md#output-circuit-designs). Collect the signal at each destination in every switch position, independent mixes, level controls, channel counts and documented amplifier counts. Keep physical jacks, conversion and drive stages separate. A common mix with one level control retains the existing rule. With separate controls and a confirmed common mix, link both headphone paths and propose amplifier counts in stereo pairs. A level control or impedance difference alone does not establish a driver count.

   For a send, monitor copy or switched amp output proposed for shared drive, identify the source path in `Shared With` and keep fixed drivers on their own stage. Propose zero **additional** `lineDrivers` only with a documented branch and either a positive supplying stage in that design or the mixer connection below. Keep the socket, role, path and citation even at zero. Describe which channels share a driver. Use `Possible` only for converter uncertainty. Never borrow a sibling's RCA route or treat USB recording as proof of the RCA source.

   **Analogue mixer sends.** Trace each stereo side or mono channel from the named analogue mix to its `Send` on the manufacturer's block diagram for the exact model. Record a separate internal `Mixer Out` for each mix and link the send with `Shared With`. Capture the same diagram URL, check date, page and signal labels on the source `Role` and the send `Shared With`. Preserve both field citations through workbook mapping. A jack list, a matching mix name, a digital bus or a general internal output cannot establish the connection. Hold an unresolved path.

   Follow the [source and stage rules](../../../docs/hardware-columns.md#output-circuit-designs). Keep the mix unpriced and out of the converter and socket totals. Preserve each physical send and return. For KEY-LARGO, compare direct feeds, extra drivers for either stereo send separately, and extra drivers for both. The diagram establishes the feeds. Only the additional driver counts are assumptions.

   Put proposed counts in a separate `circuits` array on the product alongside `observations`. Each row contains `Assumption`, `Value`, `Reason EN` and `Reason JA` as defined in [Hardware Assumptions](../../../docs/hardware-columns.md#assumed-circuit-counts). Keep trial prices out of these rows. Present the design used for the chart, each alternative and both differences for approval. Keep the alternatives with the confirmed routes through projection and verification. Never store price differences in the workbook.

3. Store one object per target in a JSON array. Preserve the target fields, add `status`, `reason` and `observations`. Use `partial` for any candidate values pending review, `not_stated` for an examined source with no usable fields, `unavailable` for failed or unreadable sources and `refused` for a refusal. Keep the reason and outstanding areas even with partial coverage. Stop automated requests on a host that refuses. Log each URL, final destination and outcome. Distinguish a page read successfully from an unvisited manual or a request skipped after a refusal on the same host. Do not count access attempts as observations.
4. Each observation has `record` (device, io:local-id, stage:local-id or part:local-id), `field` (exact sheet header), `value` (native number for numeric columns), `source` (official URL), `checked` (YYYY-MM-DD), `section` and `quote` (a short supporting excerpt). Copy the heading as printed above the evidence into `section`. Never generate locators from path IDs or column names. Keep the link label separate. Use separate observations for different sources, including competing values. Use the exact Display Type choices from the column contract. Keep an unknown Routing blank in staging and resolve it before workbook entry except for the blank fields required by the TRRS layout. Preserve the original units in the excerpt. Omit unknowns. Never infer channel independence, adapter inclusion, a part number or quantity from a feature name.

   For a PDF, use the printed page number after `p.` or the printed range after `pp.`. Count PDF pages from 1. Add `(PDF p. M)` when the printed number differs from the PDF position or one PDF page shows a spread. If the page has no printed number, use its PDF position alone (`p. M — heading`). On a spread check which printed side contains the table, including the exact model column. The cited page, or the last page of a range, must show the quoted evidence. If the evidence continues from the preceding page, keep the heading printed there.

   - `p. N — heading` for matching numbers, e.g. `p. 44 — Output Channels`.
   - `pp. A–B — heading` when the heading is on page A and the evidence continues onto page B, e.g. `pp. 9–10 — 5.1 Connectors – Controls – Display`.
   - `p. N (PDF p. M) — heading` for printed page N at PDF position M, e.g. `p. 27 (PDF p. 14) — 6. Recording Process`.
   - `pp. A–B (PDF p. M) — heading` for printed pages A and B on one PDF page, e.g. `pp. 17–18 (PDF p. 10) — Mic Pre’s and Line Level Inputs`.

5. Pass the current `batch.json`, requested model list, per-field decisions and source and page inventory to [hardware-only verification](../verify-products/SKILL.md#hardware-only-verification). Include unresolved alternatives, pages read and fields awaiting independent review. Complete [PDF archiving and cleanup](../verify-products/pdf-archive.md) for research-only runs too. When a full snapshot is authorized, [save the full copy first and transfer only the records](../verify-products/hardware-research.md#save-a-new-snapshot). Keep candidates in the ignored work area. Neither an automated extraction nor the coverage report authorizes changes to the catalog or the hardware sheets.
   For a follow-up on existing products, [report the changes separately](../verify-products/hardware-research.md#report-an-incremental-update). Preserve the original question for each model even when another field can be filled.
6. Before **every run that writes hardware records to the workbook**, check the six [reference parts](../../../docs/hardware-cost.md#published-comparison-rates). Read-only research needs no price refresh. Determine which parts the resulting catalog will use, including unchanged products. Worked examples alone do not count.
   - **Official first.** Read the starting USD amount per part under “1ku List Price” on each linked analog.com product page. Follow item 1 and the operator’s Chrome procedure in verify-products for refusals. Stop automated requests to a refusing host. Record the URL, failure and any pages skipped. Never bypass a refusal, wait out a challenge or use cached, archived, indexed or proxied copies. A direct reading by the operator with a date also qualifies.
   - **Fallback only for unreadable prices.** Under the [hardware price override](../../../AGENTS.md#hardware-reference-price-override), with the operator’s approval for this run, use the [Findchips](https://www.findchips.com/) “Analog Devices Inc Direct Manufacturer” listing. Check the exact part family and orderable suffixes. Exclude boards, kits, distributors and other families. Use the lowest listed USD unit price at the **exact 1,000** quantity break. Record all matched ordering codes, prices before rounding, packaging constraints, URLs and reading date in the dated work area. Cross-check the same rows on [OEMsTrade](https://www.oemstrade.com/). Both use Supplyframe, so agreement only checks the lookup. This is a reference tier, never proof of an order for 1,000 pieces or an official list price. This exception applies only to comparison rates, never to product evidence.
   - **Unverified.** A missing tier, incomplete variant coverage or disagreement requires investigation. Do not infer an official price change. Keep an unresolved part only as an explicitly unverified example without a check date. If any published estimate would use it, keep the affected changes in staging until a valid rate is confirmed. Report any change to the approved product set before writing.
   - Compare the accepted amounts in US cents with `references` in [model.js](../../../src/hardware-cost/model.js). Record the actual source per part, even if the amount matches. Set `referencePricesCheckedOn` and the headers in [English](../../../docs/hardware-cost.md) and [Japanese](../../../docs/hardware-cost.ja.md) to the reading date for checked parts only. If readings span dates, keep the correct date per part. Update both tables, affected examples and test expectations. Distinguish official, fallback and unresolved results in both languages and the run report. Complete this check before writing.

### 5. Applying the row additions (requires the operator's consent)

Concatenate all batches' row JSON into one file, present the content (models and main values) to the operator and get consent before applying. When run from the update-data skill, the rows are staged in that cycle's worktree without asking, and the consent is asked in its stage 5, before the committed xlsx changes:

```bash
# Rewrite REMOVALS in tools/apply-product-changes.js for each cycle (empty if only adding. Do not reuse leftovers from the previous cycle)
node tools/apply-product-changes.js tools/discover/work/new-rows.json          # dry-run: lists the rows it would remove and add
node tools/apply-product-changes.js tools/discover/work/new-rows.json --apply  # writes the xlsx
node tools/remove-hardware-rows.js "<Brand>|<Model>"   # only for a removed model with rows on the hardware sheets. dry-run, then --apply
npm run build     # check the slug collision fail-fast and the page count (O(n) in the number of products)
```

### 6. Connecting to verification

Always put added rows through verification, as a net that catches the collection agents' errors, in the worktree of the change and before its pull request is merged (verify-products "Creating proposed corrections and applying them to the xlsx"):

```bash
node tools/verify/export-products.js        # new rows go into nextIds; the other rows' results follow their Brand + Model to the new idx
# from here on, the verify-products skill's procedure (Workflow → validate → build-report)
```

### 7. Connecting to measurement report collection

After verification, run the collect-measurements skill on the rows added with new-rows.json to fill `Measurement Reports`. The targets are both rows where `Measurement Reports` is empty and rows that have only a `[Manufacturer]` link, and the target list is made from the Brand + Model of new-rows.json (collect-measurements' default gap-fill picks up only empty rows and does not target rows with only a manufacturer link). For rows where a third-party bench is found, add it while keeping the existing manufacturer link. The collection and application procedure (update-xlsx.js dry-run → the operator's consent → `--apply`) follows the collect-measurements skill. update-xlsx.js writes the independent sources first and the manufacturer link after them.

## Agent operation know-how (past track record)

- Agents that hit the API session limit revive after the date changes. A failed agent can be resumed with its context kept via SendMessage to its agentId
- The official page itself can be wrong, and statements can differ between language versions (for the verification ladder, see verify-products)

## Prohibitions

- Do not put verification inputs or collection results in /tmp or a per-session scratchpad (their place is `tools/discover/work/`)
- Do not let agents edit the xlsx directly (application always goes through tools/apply-product-changes.js, after the operator's consent)
- Do not use retail or review sites as grounds for lineups, specs or production status (two exceptions: measurement sources for the Measurement Reports column / candidate seeds in step 2b = extraction of model names only, official confirmation required, never used as grounds)
- Do not get past a site's refusal, in the agents' prompts, in subagents or in the main session (no browser User-Agent, reader or cache proxy, archived copy of a refused page, headless Chrome or screenshot against a host that refused, no waiting out or completing a challenge or CAPTCHA, also in the operator's Chrome). The rule is in verify-products "Prohibitions"
- Do not let agents report "no new products" with an empty new_candidates array for unconfirmed brands (have them state unconfirmed in notes, and distinguish it as unconfirmed in the report too)
