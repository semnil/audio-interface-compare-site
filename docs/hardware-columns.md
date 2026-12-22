# Workbook columns for hardware estimates

[日本語](hardware-columns.ja.md) · [Estimation method](hardware-cost.md)

## Placement and data rules

The build reads six additional worksheets through `src/hardware-cost/evidence.js`. Keep the header of every sheet even when it has no records. The first-sheet verification results exclude them. The four worked examples in the method document are test cases.

### Collecting and checking additional fields

Run `node tools/hardware.js targets` for current products and field names. Follow [hardware collection](../.claude/skills/discover-products/SKILL.md#4c-hardware-evidence-on-explicit-request) and [verification](../.claude/skills/verify-products/SKILL.md#hardware-only-verification). Run `node tools/hardware.js check work/hardware/batch.json` to check coverage, field types, source records, conflicts, dimension sets with length or without height, and sharing links. Both commands are read-only. Missing products, conflicts, incomplete or inconsistent stage records (`unresolvedStages`), and invalid combinations of dimensions or missing common evidence for length or a width/depth pair without height (`unresolvedDimensions`) cause a nonzero exit status. A structurally valid batch can still include refusals and unconfirmed values.

The six sheets in `data/audio_interfaces.xlsx` follow `Audio Interfaces` and `Category Summary`. Keep the first sheet's 45 columns with `Measurement Reports` last. This keeps comparison fields, measurement updates and automated specification checks separate from the detailed evidence used in estimates.

- Use the exact English headers below in row 1 of each sheet, in order and without duplicates. Start data in row 2. Store values with units in the headings.
- Match each `Brand` and `Model` pair to one catalog row, independent of row number. Reconcile related rows on rename or removal. Use stable lowercase letters, digits and hyphens for local IDs.
- Leave missing and inapplicable cells blank. For example, an output-only socket has a blank input count. Enter zero only for a documented absence. Record a checked but unresolved question in the evidence. Never total blanks as zeros.
- `text` holds strings, `integer` whole numbers, `decimal` numeric values including whole numbers and `enum` one listed choice. Use native Excel numbers and dates. Allow only HTTP and HTTPS sources.

## Hardware

Device specifications

One row per model. Compute surface area and footprint from dimensions. Use voltage and current from the same supply option and describe other modes in the evidence. The 4i4 needs 7.5 W at its dedicated input and ships with a 15 W supply. Those values go in separate columns.

|Column|Header|Type|Meaning|
|---|---|---|---|
|A|`Brand`|text|Catalog brand|
|B|`Model`|text|Catalog model including generation|
|C|`Width (mm)`|decimal > 0|Enclosure width when specified|
|D|`Height (mm)`|decimal > 0|Enclosure height|
|E|`Depth (mm)`|decimal > 0|Enclosure depth when specified|
|F|`Case Material`|text|Enclosure material, distinct from panel material|
|G|`Case Finish`|text|Surface treatment such as Anodised|
|H|`Case Process`|text|Fabrication method when documented|
|I|`Power Source`|enum|USB / USB or DC / FireWire or DC / DC / AC / Battery / Other|
|J|`Adapter Included`|enum|Included AC adapter. Yes / No|
|K|`DC Input (V)`|decimal > 0|Rated DC input voltage at the device|
|L|`DC Input (A)`|decimal > 0|Rated input current for the same supply|
|M|`Device Power (W)`|decimal > 0|Device power requirement with conditions in evidence|
|N|`Adapter Power (W)`|decimal > 0|Rated power of the supplied adapter|
|O|`Display Type`|enum|Light rings / Light rings and meter / Light rings and separate meter / Meters / Touchscreen / LCD / OLED / TFT / None / Other|
|P|`Screen Size (in)`|decimal > 0|Screen diagonal in inches|
|Q|`Encoders`|integer ≥ 0|Rotary encoder count|
|R|`Knobs`|integer ≥ 0|Other knobs, excluding encoders|
|S|`Buttons`|integer ≥ 0|Push button count|
|T|`Length (mm)`|decimal > 0|Published enclosure length when the front edge is unclear|

Use `FireWire or DC` for a choice of FireWire bus power and an external DC supply. Verify inclusion separately in column J. Record any requirement for DC power during USB operation under `function:power`.

Use `Light rings and separate meter` only when a diagram or description identifies a meter apart from the rings. Keep `Light rings and meter` when a ring is itself the meter or the distinction is unclear. Describe the indicators and their roles under `function:panel`.

For a full set, record height in D and exactly two horizontal sides. For width and depth, use C and E and leave T empty. When the manufacturer identifies height and labels the other two sides length and width or length and depth, use T with C or E and leave the unused cell empty. Preserve the published labels. Never enter length twice or infer height from the shortest side.

For a length entry, verify all three values and units together in one specification for the same model and configuration. Keep a single dimension citation for that location. Hold conflicting measurements, unlabelled triples, package sizes and measurements that mix mounting conditions in research.

If only height is uncertain, enter width and depth in C and E together. Confirm the labels, units and configuration at one source location. Leave D and T blank. If the footprint is uncertain, leave C, D, E and T blank. Preserve any verified single measurements and competing values in research. All other incomplete sets fail the build.

In either case cite the reviewed source under `function:enclosure` / `*` and explain the gap in both languages. Omit all enclosure assumptions, including `Case basis`. Cite each other populated device field by name. Verify signal paths and circuit counts independently. A partial estimate still requires documented paths.

## Hardware IO

Sockets and signal sharing

One row per group of sockets with identical conditions or per recording medium. The key is `Brand`, `Model` and `Path ID`. Count a multifunction jack once in the primary row. References must resolve within the model. Reject self references, cycles and missing targets. Every path requires `Routing` except the explicitly unconfirmed paths in the [TRRS layouts](#trrs). A recorded `Headphones` output count must be even. Only [the single-jack comparison](#unconfirmed-headphone-signals) allows that headphone count to be unknown. For a socketless effects return see [unconfirmed internal signals](#unconfirmed-internal-signals).

- `Independent` denotes separate signals. `Shared` reuses a signal. `Parallel` exposes the same output on different sockets. `Switched` selects a function on a path. `Exclusive` identifies mutually exclusive paths. The last four require `Shared With`. For multiple modes represented by a single row, describe the switch in the evidence.
- Without [Hardware Stages](#hardware-stages) rows, every two output channels of `Headphones` rows add a headphone amp, apart from `Exclusive` rows. Record both jacks of one amp in a single row.
- Solo shares stereo playback between the line outputs and one headphone amp. Count two playback channels and one headphone amp. ISA C8X outputs 1 and 2 use four sockets for two signals. Record mic gain separately for inputs 1–2 and 3–8.
- URX44V AUX carries two signals through one socket. Record input and output tracks as 18 and 18 for USB MAIN, 2 and 2 for USB SUB, and 16 and 2 for microSD. Estimate converter needs from independent `Analog` signals. Exclude USB, media and digital channel counts from that sum.

|Column|Header|Type|Meaning|
|---|---|---|---|
|A|`Brand`|text|Catalog brand|
|B|`Model`|text|Catalog model|
|C|`Path ID`|text|Unique path within this model, e.g. hp1|
|D|`Interface`|text|Physical connector or medium, with separate USB MAIN and microSD rows|
|E|`Domain`|enum|Analog / USB / Digital / Media / Video / Power / Clock|
|F|`Sockets`|integer ≥ 0|Physical sockets, counting shared sockets once|
|G|`Input Channels`|integer ≥ 0|Input channels or maximum recording tracks|
|H|`Output Channels`|integer ≥ 0|Output channels or maximum playback tracks|
|I|`Routing`|enum|Independent / Shared / Parallel / Switched / Exclusive / Possible|
|J|`Shared With`|text|Parent Path ID for shared or possibly shared paths. Blank if independent|
|K|`Mic Gain (dB)`|decimal ≥ 0|Gain span of this mic group|
|L|`Socket Group`|text|Physical socket group ID within the model|
|M|`Role`|enum|Analogue path function, listed under Hardware Stages|

Use `Domain=Digital` with `Interface=Footswitch` or `Interface=Foot pedal` for dedicated control jacks. Enter physical counts in `Sockets`. They belong to Device control. Keep audio sends and returns for volume pedals in analogue paths.

## Hardware Parts

Installed components and boards

Group identical parts with the same role and sharing conditions. The key is `Brand`, `Model` and `Part ID`. Allowed functions are `input`, `conversion`, `output`, `mix`, `digital`, `control`, `panel`, `power`, `wiring`, `enclosure`, `record` and `video`. Count a shared chip only in its primary function. Leave the function blank and exclude the amount when its assignment is unknown.

ISA C8X has two LL1538 transformers. Keep comparison preamps and codecs out of this inventory. DSP effects alone cannot establish a separate processor count. Record each board type separately. Enter area and layer count only when known.

|Column|Header|Type|Meaning|
|---|---|---|---|
|A|`Brand`|text|Catalog brand|
|B|`Model`|text|Catalog model|
|C|`Part ID`|text|Unique component group or board within this model|
|D|`Function`|enum|Primary function key|
|E|`Kind`|text|Component category such as Transformer, DSP, Codec or PCB|
|F|`Part Number`|text|Verified fitted part number|
|G|`Quantity`|integer > 0|Installed count, or number of identical boards|
|H|`Shared Functions`|text|Other function keys, comma separated|
|I|`ADC Channels`|integer ≥ 0|Analogue input conversion capacity per part|
|J|`DAC Channels`|integer ≥ 0|Analogue output conversion capacity per part|
|K|`Board Area (cm²)`|decimal > 0|Documented area per physical board|
|L|`Layers`|integer > 0|Copper layers per board|

## Hardware Stages

The sixth hardware sheet follows Hardware Assumptions. Use it when independent analogue paths alone cannot describe the circuit. Keep both new IO columns blank and omit stage rows for simple models. Adding any of these fields requires a complete stage set. Digital-only models can leave both columns and the sheet empty.

|Column|Header|Type|Meaning|
|---|---|---|---|
|A|`Brand`|text|Catalog brand|
|B|`Model`|text|Exact model|
|C|`Stage ID`|text|Unique circuit group ID within the product|
|D|`Kind`|enum|mic / inputStages / adc / dac / lineDrivers / headphoneAmps|
|E|`Quantity`|integer ≥ 0 / blank|Channel count, or stereo pairs for headphoneAmps. Lower bound for a range. Blank for an assumed stage|
|F|`Path IDs`|text|Distinct comma-separated Path IDs for a positive quantity. Blank for a confirmed absence. Required for every assumed stage, including zero additional mic preamps or line drivers|
|G|`Maximum Quantity`|integer > Quantity|Upper bound for adc or dac only. Leave blank for an exact count|

Use positive bounds only when the documented signal paths limit the conversion count and the [calculation](hardware-cost.md) gives the same comparison chip count at both ends. Keep both bounds in the sheet. For possible converter sharing, set `Routing` to `Possible`, name the other path in `Shared With` and link both IDs to one bounded converter row or one converter stage varied in a design below. This records uncertainty about the conversion point. Count the sockets and analogue stages separately.

Use all six kinds. Enter a single sourced zero only for a confirmed absence. Keep unknowns in staging except for the explicit circuit assumptions below. Record each circuit group once even if several paths use it. Use distinct IDs for separate driver stages fed by one DAC. For verified quantities, record the source under `stage:<id>` with `Field` set to `*` or `Quantity`. For a range, cite the two bounds together with `*` or separately with `Quantity` and `Maximum Quantity`. A source for one value must establish the circuit, count and applicable routes. Never infer converter channels from USB track counts.

Assign a Role to each Analog row only. Internal In and Internal Out describe documented analogue signals inside the device, such as the output of a wireless receiver before A/D. These roles and the source-only `Mixer Out` role require zero sockets and a blank Socket Group. All other analogue rows require a Socket Group. Give one row in each socket group the physical count, and every other row zero. For instance, a confirmed two-way telephone jack uses one Line In row and one Phone Send row. A shared socket group does not imply a shared signal. Use Routing and Shared With independently.

- Inputs use Mic, Aux Mic, Line In, Instrument, Aux In, Return, Other In or Internal In. Use `Mic` for fixed `mic` counts. Reserve `Aux Mic` for the [additional preamp comparison](#auxiliary-microphones). Use input roles for `inputStages` and `adc`.
- Outputs use Line Out, Headphones, Phone Send, Click, Send, Other Out or Internal Out. Use output roles for `dac`. Only Headphones supports `headphoneAmps`. Line Out, Phone Send and Send may use `lineDrivers` where a comparable driver exists.
- Count two headphone jacks as one stereo amp when they carry the same mix under one level control. This is a counting rule of this site. Say so in `function:output`, and say there that the documents do not state the number of amps or that it is unconfirmed. Follow the source when it states the number. Outputs that can carry different mixes have separate amps. This rule does not cover jacks that carry the same mix but have separate level controls.
- Use Insert for a combined external send and return. Count its sockets on the input side. For a switchable output, document the modes separately. Count only the distinct circuits present.

## Hardware Evidence

Evidence and conditions

One row per source and target. Examples of `Record` are `device`, `io:hp1` and `part:mic-trafo`. Resolve each in the same product. Use multiple rows for multiple sources. A `Field` of `*` supplies row context or general support. Name the column when a source supports one value. Check duplicates by brand, model, record, field, target URL, date and section together. When sources conflict, retain both sets of conditions and withhold the value until resolved.

|Column|Header|Type|Meaning|
|---|---|---|---|
|A|`Brand`|text|Catalog brand|
|B|`Model`|text|Catalog model|
|C|`Record`|text|device, io:Path ID, part:Part ID, stage:Stage ID or function:key|
|D|`Field`|text|Column label, * for the row, or Reprint, Guide or Specification under the exceptions below|
|E|`Source URL`|URL|Full link to the official source or the identified manual reprint below|
|F|`Checked On`|date|Source check date in year-month-day order|
|G|`Section`|text|Heading as printed in the source. Include the page number for PDFs.|
|H|`Note EN`|text|English explanation of conditions or sharing|
|I|`Note JA`|text|Japanese explanation of the same conditions|

Use `Record` = `device` with `Field` = `*` for a full set or a verified width/depth pair. Omit that citation when all dimension cells are empty. Name the field for other device observations. The heading in `Section` locates the evidence independently of the link label shown on the product page. For example, the Mackie dimensions appear under `p. 8 — Physical Properties (Product)`. Never generate a heading from a path ID or a column label. Merge rows only when the full evidence key matches. Keep distinct headings when a socket and its routing are documented separately.

Use field `Case Finish` for a documented finish. A record such as `function:input` supplies the bilingual explanation shown under a function. Normally use `*` for the field and repeat the same explanation for each supporting URL. The build numbers the sources separately on each product page.

### Earlier manual reprints

An operator-approved copy of the manufacturer's earlier manual may support **only the recording output tap** in the estimate. First establish that the manufacturer no longer serves that edition and the current guide omits the tap. A refusal, login or challenge does not establish removal. Keep the original URL and outcome in the research record. Verify the same model and revision markings, diagram labels and layout, connector type, impedance and maximum level against the current manufacturer panel and specifications. Hold on conflicts, uncertain identity or missing corroboration. Multiple copies of one edition count once.

Add one `function:output` row with `Field=Reprint`, the copy's link, named host, printed page, heading and figure (`p. 9 — CD/TAPE OUTPUT / Fig. 2.10`). Keep matching bilingual notes on that row and at least two distinct current manufacturer sources hosted separately from the copy (`Field=*`) checked the same day. State what the old manual shows and what remains unconfirmed today. The build checks the marker, page and figure, separate URLs and dates. A reviewer checks the documents and their provenance. Never use the copy to fill an observed field, a stage quantity, the catalog or a price.

## Hardware Assumptions

Record one site assumption per `Brand`, `Model` and `Assumption`. Duplicate keys are invalid. Keep these choices separate from the observations collected from product sources.

|Column|Header|Type|Meaning|
|---|---|---|---|
|A|`Brand`|text|Catalog brand|
|B|`Model`|text|Catalog model|
|C|`Assumption`|text|Lifetime Units / Tooling (USD) / Rate (cents/cm²) / Separate DSP / Case basis / DSP count / Headphone signals / Internal signals / Guide output / TRRS / `Circuit:<design>:<id>`|
|D|`Value`|number or enum|Respectively a positive integer, nonnegative USD, nonnegative US cents, Yes / No, Sheet / Comparison, a positive integer processor count, Mono or stereo for either signal assumption, 1 for Guide output or TRRS, or a circuit count as defined below|
|E|`Reason EN`|text|Required reason in English|
|F|`Reason JA`|text|Required reason in Japanese|

### Enclosures and dedicated processors

- Enter `Case Material` and `Case Process` only as documented for the main housing, with separate `device` field citations. Exclude claims about a frame or knob alone. Require all three dimensions and the [area limits](hardware-cost.md). For `Case basis` use `Sheet` only for metal (Metal, Steel, Metal alloy, Aluminum, Aluminium) with a Sheet metal or unknown process. Only a documented `Sheet metal` process includes the estimate in the trial subtotal. If the process is unknown, leave the field blank and explain the sheet assumption. The page shows the amount and a separate subtotal with the enclosure. Use `Comparison` only when both are unknown, outside the subtotals. Omit this row otherwise.
- On Hardware Parts use `Function` = `mix` and `Kind` = SHARC DSP, Audio DSP, Blackfin DSP or HDX DSP. Keep shared processors distinct. Group identical dedicated chips on one row. Enter only documented identifiers in `Part Number` and documented physical counts in `Quantity`. Keep comparison parts out of these rows. Cite Kind, Part Number and Quantity where present on `part:<id>`. A single source establishing all fields may use `*`.
- If a dedicated chip is identified without a count, leave Quantity blank and cite only documented fields by name. Put an approved comparison quantity in `DSP count` with its bilingual reason. Reject simultaneous actual and assumed counts, shared parts and multiple dedicated rows. Without either count leave the charge out.
- The legacy area test uses `Lifetime Units`, `Tooling (USD)` and `Rate (cents/cm²)` together. Partial inputs or a second basis in `Case basis` fail. Legacy `Separate DSP` adds one unit for Yes and cannot accompany dedicated parts or `DSP count`.

### TRRS

Use [the phone comparison](hardware-cost.md#trrs) only with approval of the exact model, layout and alternatives. Both layouts require documented combo mic inputs, one stereo monitor mix with two headphone jacks under a common level control and analogue output to a phone. Count each physical socket once and reconcile the totals with the catalog. Keep alternate combo modes on `Exclusive` rows with zero sockets and the mic parent.

1. In Hardware IO record one `Phone Send` group with `Interface=3.5 mm TRRS`. In the speaker layout also record one `Line Out` and one `Aux In`, each a single `3.5 mm TRS` socket. For these uncertain paths cite `Role`, `Interface`, `Domain=Analog`, `Sockets` and `Socket Group` individually. Leave both channel counts, `Routing` and `Shared With` blank. Do not add a hypothetical return, internal analogue receiver path or extra connector.
2. Use one stage per kind. Fix `mic` to the main preamps and `headphoneAmps` to one. Link `inputStages` and `adc` to all documented analogue inputs, `lineDrivers` to all non-headphone outputs and `dac` to all analogue outputs. For these four totals leave both quantities blank and cite only `Path IDs`. Keep unknowns in the bilingual notes.
3. In Hardware Assumptions enter one `TRRS` row, numeric `Value=1` per phone jack and a bilingual warning above the chart. Use `Circuit:base:<id>` for all four totals. Override only changes. Match input stages to A/D and D/A to line drivers plus two monitor signals. Charge one driver per non-headphone signal. Never combine these rows with other signal or guide exceptions.
4. Include each permitted combination once, using the first as the chart basis. The site fills widths only in calculation copies. Never write them back as observations.

|Layout|Additional evidence|Totals for input stages, A/D, D/A, line drivers|
|---|---|---|
|One phone jack and a stereo camera|Independent main L/R pair and a separate `3.5 mm TRS` camera jack. Cite camera `Output Channels=2`. Leave its routing and parent blank.|For two main inputs use (2,2,7,5), (3,3,7,5), (4,4,7,5) for no, mono and stereo return on the existing phone jack.|
|Two phone jacks and one speaker jack|One-way Bluetooth audio input, `Interface=Bluetooth`, `Domain=Digital`, independent, zero sockets and blank channels. No phone returns in this comparison.|With two main inputs and assumed stereo AUX use (4,4,6,4), (4,4,5,3), (6,6,6,4), (6,6,5,3). Cross stereo or mono speaker with zero or two extra conversions after reception.|

### Guide output

1. The official user guide must establish the complete configuration being priced, including the available headphone settings and signal selection. The only disputed function may be an extra balanced line mode on the same headphone jack in a separate official specification. Preserve both claims. Obtain approval for the [limited estimate](hardware-cost.md#ssl-alpha-8). Hold if the discrepancy affects the documented configuration or if another source, switch, count or variant is unresolved.
2. In Hardware Evidence add exactly one `function:output` row each for `Field=Guide` and `Field=Specification`. Use distinct documents checked on the same date. Record the exact setting and specification headings. Repeat the same bilingual note on every output citation. Explain the difference and leave availability open. A reviewer must check the documents. Cite that day's guide at least once for each path and each fixed stage. The build checks these links, the pair, dates and notes.
3. Use fixed Hardware Stages. Count one independent stereo headphone jack, two D/A channels and one headphone amplifier. All other analogue outputs must be independent line sockets with one D/A channel and one driver each. Cover each path once per applicable stage kind. Match the first sheet's headphone and combined main, line and RCA output counts. Do not add a socket, path or part for the disputed mode.
4. Add one `Guide output` assumption with numeric `Value=1`. Give both reasons for the chart basis and explain the unchanged cost if the amp is reused. The value adds one driver only in the alternative. Use the same comparison rate in both modes. Do not combine with converter ranges, signal or other circuit assumptions, or a reprinted manual.

### Unconfirmed headphone signals

Only use this comparison when one independent headphone jack is the sole analogue output. Verify the model, monitor source, routing and jack ownership. The catalog must show one headphone output and no main, line or RCA outputs. The only unresolved signal count must be mono versus stereo. Keep the estimate on hold if the alternatives are incomplete or any charge changes.

1. In Hardware IO use `Role=Headphones`, `Domain=Analog`, `Routing=Independent` and `Sockets=1`. Leave the channel cells and parent blank. No other path may share this socket or branch from it. Cite Role, Interface, Domain, Sockets, Socket Group and Routing individually. Do not cite `*` or `Output Channels` on that path.
2. In Hardware Stages link one `dac` and one `headphoneAmps` row to that path alone. Leave both quantity columns blank on both rows. Cite only `Path IDs`. Document zero line drivers and all other stages separately.
3. Add one `Headphone signals` row with `Value` = `Mono or stereo` and bilingual reasons in Hardware Assumptions. Do not combine it with `Circuit:` rows. The calculator tries one and two D/A channels with one headphone amp equivalent and requires identical charge lines in both cases. Keep the physical signal count out of specifications. See the [worked examples](hardware-cost.md#signal-count-and-circuit-count).

### Unconfirmed internal signals

Allow exactly one independent internal effect return when the route is known and the sole unknown signal width is mono or stereo. Confirm the processor feed and destinations from current sources. Exclude external returns, branches, shared paths, multiple unknowns and any other possible widths.

1. In Hardware IO cite `Role=Internal Out`, `Interface=Effect return`, `Domain=Analog`, `Sockets=0` and `Routing=Independent` individually. Leave both channel counts, socket group and parent blank. Reject wildcard evidence.
2. Link just this path to one `dac` stage and no other stage. Keep both quantities blank and cite only `Path IDs`. Add one `Internal signals` row with `Value=Mono or stereo` and both reasons. Do not combine it with `Headphone signals` or an override of this stage.
3. Add one and two D/A channels to the other stages **within each design**, including every `Circuit:` alternative for other stages. Keep the derived range out of the observed cells. Hold if a chip boundary is crossed or any charge changes with width. Display the range and $0.00 difference separately from differences between designs.

### Assumed circuit counts

1. Verify sockets, signals and switching conditions in official sources. Use an approved design where the arrangement of `adc`, `dac`, `inputStages`, `lineDrivers` or `headphoneAmps` is unclear. For `mic` only the additional cost of auxiliary inputs qualifies under the conditions below. Always verify the main preamp count, socket and variant. Verify the signal source except where [TRRS](#trrs) explicitly leaves it open. Keep these choices out of catalog specifications, installed parts and rates.
2. In Hardware Stages retain `Kind` and `Path IDs` and leave both quantity cells blank. Hardware Evidence must cite only `Path IDs` on `stage:<id>`. Wildcards and quantity citations are invalid here. For possible converter sharing, record `Possible` with its parent and link both paths to the same varying converter stage.
3. Enter `Circuit:base:<id>` and `Circuit:<design>:<id>` in Hardware Assumptions. Use a Stage ID from the same product and a design name containing lowercase letters, digits or hyphens. Each assumed stage requires a base `Value` and at least one different count, except for the constant output totals in the TRRS camera layout. Counts are positive integers except for additional microphone preamps and line drivers as described below. For example, enter 9 for `Circuit:base:adc` and 8 for `Circuit:shared:adc`.
4. Enter only changed stages for each alternative. Inherit other counts from the base. Use identical bilingual reasons within a design. Apply its changes together and validate all paths and any converter ranges again for each design. Trial rates belong to the calculator. Store no rates, totals or differences on these rows.

### Auxiliary microphones

- Confirm the main preamps and each auxiliary signal in the manufacturer's documents. Keep all main `Mic` paths on fixed `mic` rows, each path exactly once. Each quantity must equal the sum of the linked input channels. The positive total must match `Mic Preamps` on the first sheet. Hold a model if the main count or the function of a socket is unclear.
- Give each external mono headset, talkback or alternate microphone input its own `Aux Mic` path and distinct socket group. Count one physical socket per group. Only headphone outputs can share the group. Cite the `io:<id>` row with `*` or cover `Role`, `Interface`, `Sockets`, `Socket Group`, `Input Channels`, `Routing` and any `Shared With` individually. Use `Independent` for a separate signal. For `Switched` or `Exclusive` point `Shared With` to the corresponding main `Mic` or built-in `Internal In`. Keep the path on an `inputStages` row even when several inputs share a stage.
- When separate amplification is uncertain, link each auxiliary path once to a separate `mic` stage such as `extra`. Follow the path-only evidence rule above. Set `Circuit:base:extra` to 0. An alternative may add one SSM2019 equivalent per linked mono path at most. Explain sharing in both languages. Zero leaves the auxiliary signal in the estimate and makes no claim about the installed electronics.
- Vary the input stage and A/D count separately only when the signal flow allows it. For [Razer Audio Mixer](https://dl.razerzone.com/master-guides/RazerSynapse3/RAZERMIXERT2-00001318-en.pdf#page=21), Mic Setup selects the rear or front input. [Chat](https://dl.razerzone.com/master-guides/RazerSynapse3/RAZERMIXERT2-00001318-en.pdf#page=17) is a computer playback channel. Keep it out of the physical inputs.

### Output circuit designs

- Confirm the signal at each output, including switch positions, before comparing driver counts. A common mix with separate volume controls can use different amplifier designs. Record each stereo jack as a path, link the second to the first and group both on one `headphoneAmps` stage. Count stereo pairs, at least one per independent mix and at most one per output pair. Retain the shared-level rule above and any documented amp count.
- For `lineDrivers`, count channels up to the linked output capacity. Put known drivers on separate, fixed stages. Only a branch with a `Shared With` source may omit a dedicated driver. Use `Shared`, `Parallel` or `Switched` for the documented route. Reserve `Possible` for uncertain **conversion** sharing under the converter rules. In every design require a positive input stage, line driver or headphone amp group on the source path, except for the documented mixer feeds below. Document any partial split by channel.
- An analogue mixer output can supply a `Send` only when the manufacturer’s block diagram traces that connection. Use one `Mixer Out` row per distinct mix with `Domain=Analog`, `Routing=Independent`, a positive output width, no inputs and no parent. Keep this internal source out of every stage, including D/A. Leave the mixer cost unpriced. On each send, name that source in `Shared With`, keep the physical socket and link exactly one `lineDrivers` stage. Each branch must fit the source width and use `Shared`, `Parallel` or `Switched`.
- Cite the diagram twice for each connection in Hardware Evidence. Use `io:<source>` with `Field=Role` and `io:<send>` with `Field=Shared With`. Match the URL, check date and section including page and signal labels. A wildcard cannot replace either citation. Verify the actual connection visually. The automated checks compare the two locators. The diagram establishes where the signal comes from. Keep an uncertain driver count in Hardware Assumptions and cite only `Path IDs` for its stage.
- For example, keep the iRig Amp Out socket and its FX path when the base adds no driver. Give that path a headphone playback parent. Enter `Circuit:base:amp-driver` = 0 and `Circuit:buffer:amp-driver` = 1. An assumed zero retains the path citation and can coexist with other drivers. A confirmed absence is a single zero in Hardware Stages with no paths. Missing information qualifies for neither.

## Connecting the data to estimates

1. Check the mic preamp, line and stereo headphone counts derived from the paths against the catalog. The catalog's main and line output counts together cover the line paths. Reconcile differences with socket and signal records by inspecting shared, exclusive and parallel paths. Keep measurements of different things separate.
2. Keep evidence in the five evidence sheets and site assumptions in Hardware Assumptions. Derive quantities, areas, costs, shares and order at build time. Show comparison sources and dates in each reference line and in [the method](hardware-cost.md).
3. Test both modes on the four examples and all affected products. Check alternative differences before and after editing and resetting rates. Exclude unsupported functions from the subtotal. Edits to trial rates stay in the browser.

A product with no related records keeps its ordinary detail page without a jump link, chart, cost table or calculator assets. Keep all six headers even if there are no records. A missing sheet, an orphaned record, unexplained missing dimensions, a broken shared path or missing required evidence stops the build. Optional fields such as voltage may remain blank. The build never substitutes zero for a missing socket count.

The records cover selected functions and known parts. They do not enumerate every fitted part. Read the link target in each `Source URL` cell. The validation rules in Hardware IO, Hardware Stages and Hardware Assumptions cover rows 2–5000. Elsewhere existing rules cover rows 2–500. Extend a rule before entering data beyond its range.
