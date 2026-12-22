# Estimated audio interface hardware cost breakdown

[日本語](hardware-cost.ja.md) · Six reference prices checked on Analog Devices on 2026-12-22

## What the pie measures

What share of the **priced hardware subtotal** goes to each function when all four examples use a common rate card? Catalog prices select the examples. They never enter the cost model. Bundled software, engineering, licences, promotions, distribution, taxes and profit are excluded. This subtotal also omits factory assembly, testing, yield losses and packaging.

- **Published prices only** is the default. Each reference line identifies the part and links to its specifications. It also shows where and when we checked the unit price for a quantity of 1,000. The page states that installation is unverified. Unpriced functions stay outside the denominator.
- **Include trial rates** adds illustrative charges for boards, power and other functions. The page shows the amount added by assumptions separately. The shared introduction above the chart and table ends with a bold note about trial rates and how to change them. The table header also explains how to enter trial rates. Readers can open rows marked **Editable** to enter rates for boards, power and other parts. **Reset trial rates** restores all editable rates, recalculates the subtotal and shares, and reorders the rows and chart without changing the selected scope. The enclosure row explains the assumptions. When only the metal is known, the separate subtotal below the chart shows what sheet fabrication would add. Neither view gives complete manufacturing cost.
- The **Estimated hardware cost breakdown** ranks shares from largest to smallest, clockwise from twelve o’clock on the chart and top to bottom in the table. Changing scope or a rate updates both in the same order. Equal displayed percentages use the underlying shares. Unpriced functions appear last in the table.
- All amounts are USD per unit. Round each line to cents, then total by function. Arc lengths use the exact ratios of those sums. Round percentages down to tenths and distribute leftover tenths in descending order of fractional remainder to reach 100%. An explicit zero rate differs from an excluded charge.

## Four price tiers

Prices come from `data/audio_interfaces.xlsx`. Product links give specifications and dimensions. The last column identifies evidence for counting physical parts and signal paths. These four examples cannot establish a sales-weighted market average.

|Product and tier|Reference price|Evidence and modelling consequence|
|---|---:|---|
|[Focusrite Scarlett Solo 4th Gen](https://userguides.focusrite.com/hc/en-gb/articles/17505454908562-Scarlett-Solo-4th-Gen-Specifications) · Entry|$160|[Line and instrument share the front socket](https://userguides.focusrite.com/hc/en-gb/articles/17505454690706-Scarlett-Solo-4th-Gen-hardware-features). The mic uses a separate XLR. Line and headphone outputs share playback audio. Model two inputs, two playback channels and one additional stereo headphone amp.|
|[Focusrite Scarlett 4i4 4th Gen](https://userguides.focusrite.com/hc/en-gb/articles/18676425695890-Scarlett-4i4-4th-Gen-Specifications) · Mid-Range|$300|[Two combo inputs, two rear lines and independent headphone playback](https://userguides.focusrite.com/hc/en-gb/articles/18676425481362-Scarlett-4i4-4th-Gen-hardware-features) give four inputs and six playback channels. Only one USB port carries data. The other is a 7.5 W power input. The [included adapter](https://userguides.focusrite.com/hc/en-gb/articles/28618054162322-Introduction-to-the-Scarlett-4i4-4th-Gen) is rated at 15 W.|
|[YAMAHA URX44V](https://usa.yamaha.com/audio/music-audio-production/products/interfaces/urx/urx44v/specs.html) · Upper Mid-Range|$800|[Four combo inputs, stereo AUX and two headphone paths](https://usa.yamaha.com/audio/music-audio-production/products/interfaces/urx/urx44v/) motivate six inputs and eight playback channels. Headset and phones 1 are exclusive. Assign the touchscreen, five encoders, microSD, HDMI and 16 V supply by purpose. The 18 USB tracks do not specify converter count.|
|[Focusrite ISA C8X](https://userguides.focusrite.com/hc/en-gb/articles/35160496880018-ISA-ISA-C8X-Specifications) · Professional|$2,299.99|[Connector routing](https://userguides.focusrite.com/hc/en-gb/articles/35160509654674-ISA-C8X-hardware-features) supports eight input paths and 12 line paths. Parallel XLR and jack sockets on outputs 1 and 2 give 14 line sockets. Count two stereo headphone amplifiers separately. Both [Focusrite](https://eu.focusrite.com/products/isa-c8x) and [Lundahl](https://www.lundahltransformers.com/focusrite-isa-c8x-a-new-chapter-in-a-40-year-lundahl-story/) identify LL1538 transformers on channels 1 and 2. Their purchase price is unknown.|

Sockets alone cannot establish converter placement. The four examples below use fixed test inputs. ISA C8X uses 8 A/D and 16 D/A channels in the $61.32 example. The product page includes one more A/D channel for talkback in its $68.95 base design and shows $61.32 with sharing. The page omits board and enclosure costs because the product page and manual disagree on dimensions.

[Hardware Stages](hardware-columns.md#hardware-stages) separates mic preamp channels, analogue input stages, A/D and D/A channels, driven line channels and stereo headphone amps. Multiply each by its applicable rate. Conversion uses `ceil(max(adc / 4, dac / 8))` comparison parts. For example, mixing twelve inputs to stereo before conversion retains twelve input allowances and uses two A/D channels. A click output can require D/A without a line driver charge. Without explicit stages the original simple path rules apply.

When only converter sharing is unresolved, sum the lower bounds for A/D and D/A separately, then repeat with the upper bounds. Exact rows contribute to both sums. The formula never decreases as either count grows. If both calculations give the same chip count, all intermediate counts give it too. Show the range in the estimate. Reject unsupported ranges and ranges that change the result. Hold the estimate unless the design comparison below applies.

For example, two main outputs and one stereo headphone amplifier can use two D/A channels when sharing or four with separate conversion. With four A/D channels, both cases require one comparison chip. The headphone amplifier still counts once. This range describes the model. The installed part count is unknown.

## Signal count and circuit count

Outside the [TRRS comparison](#trrs), when the signal count is unknown, list an estimate only if the verified route bounds all possibilities and **every cost line is identical** in all of them. Compare component identities, quantities, rates and groups before rounding. This preserves both subtotals and every share, including after any trial rate edit. A matching total at the initial rates alone is insufficient.

- [Shure MVX2U Gen 2](https://pubs.shure.com/view/guide/MVX2U-Gen2/en-US.pdf#page=4) has a single monitor jack. Pages 4 and 15 do not establish independent left and right playback. Under the [single-jack rule](hardware-columns.md#unconfirmed-headphone-signals), one or two D/A channels use one AD1938 and one SSM6322 equivalent. Including one SSM2019 brings both published-price subtotals to $13.92. Show the uncertainty and the $0.00 difference in both modes.
- [Yamaha ZG01](https://www.yamaha.com/ja/news_release/2022/22042001/) has a stereo phone connection. The [block diagram](https://data.yamaha.com/files/download/other_assets/3/1549773/zg01_en_ug_b0.pdf#page=41) shows one selected microphone path and a separate return to the phone. The position of any summing is unknown. Compare 2 input stages and 2 A/D channels, 3 and 2, then 3 and 3. Monitor switching allows 3–5 D/A channels including the return. Each design fits one AD1938. The last two add one input stage, $0.00 with published rates or $1.50 at the initial trial rate. This is a choice of circuit design on known connections.

### Recording output and internal effects on the X1222USB

The [current specifications](https://www.behringer.com/en/products/0601-ACX) and [top panel](https://cdn-media.empowertribe.com/a9c9fce815c5439598140a732538ae24/Image_BE_0601-ACX_X1222USB_Top_XL.png) identify the stereo RCA recording output. The [earlier manufacturer manual reproduced by TechTop](https://techtop.co.il/files/22114%20X1222USB-manual.pdf#page=9) places the tap before graphic EQ and XPQ. Figure 2.10 and the RCA ratings on page 14 match the current layout, impedance (about 1 kΩ) and maximum level (+22 dBu). The current circuit is unconfirmed. Apply the [reprint conditions](hardware-columns.md#earlier-manual-reprints) only to this tap. Processing can change the main signal after the split. Allow two separate recording drivers ($2.26), two main drivers and one each for MON and FX. PHONES/CTRL uses one stereo amplifier.

The [current guide](https://cdn-media.empowertribe.com/0b3dba7fc5804f19bf52edc0194a1547/QSG_BE_0601-ACX_X1222USB_X1832USB_WW.pdf#page=17) shows the return controls on page 32. Page 33 describes 2-TR/USB RTN, an input control. Count three A/D channels for stereo USB recording and the mono effects send. Stereo USB playback plus [one or two internal return signals](hardware-columns.md#unconfirmed-internal-signals) needs three or four D/A channels. Both fit one AD1938. The return changes neither subtotal in any design.

Six mic preamps, one codec, six line drivers and one headphone amplifier cost $37.30 at comparison rates. The two strips with both microphone and stereo inputs bring the total input stages to 18, 19 or 20. Initial trial subtotals are $168.72, $170.22 and $171.72, including $1.50 for the FOOT SW control jack. The enclosure and dedicated processor count remain unpriced.

## Circuit assumptions and cost differences

A trial rate is the editable cost of one unit. A design fixes the number of units. Both price modes use the same base design for the chart, table and subtotal. Use [approved design rows](hardware-columns.md#assumed-circuit-counts) only for documented routes with uncertain input splits, conversion points, line drivers, stereo headphone amplifier arrangements or separate amplification for [auxiliary microphones](hardware-columns.md#auxiliary-microphones). Except for the specific unknowns in the [TRRS comparison](#trrs), hold estimates with unresolved signal sources, sockets, switch functions, main mic preamp counts or model variants within the configuration being priced.

Keep the documented main preamp count in every design. The base includes the auxiliary signal with no separate preamp charge. Each additional mono preamp equivalent adds one SSM2019 at the reference rate in both modes. This compares costs without asserting which chip is fitted or how many inputs work simultaneously. Changes to analogue input stages affect only the trial subtotal. Recalculate the converter count from all A/D and D/A channels in each design.

Each alternative changes only the specified counts. Sum all stages again and apply the codec formula once per design. Use the same accepted rates, inclusions, rounding per line and fixed costs. Show the alternative subtotal minus the base subtotal in USD, including zero. Never add differences to the chart, average designs or store a difference as a price. Editing or resetting a trial rate recalculates both sides. Published prices alone still rely on assumed counts.

|Model and documented constraint|Chart basis|Alternative|Published prices only|Include trial rates at defaults|
|---|---|---|---:|---:|
|[Razer Audio Mixer](https://dl.razerzone.com/master-guides/RazerSynapse3/RAZERMIXERT2-00001318-en.pdf#page=21) selects the rear or front mic|1 preamp equivalent|2 with a shared input stage and converter|+$3.32|+$3.32|
|[TOPPING Professional M62](https://download.topping.pro/downloads/M62-EN_V1.1.pdf#page=16) selects one of three sources for IN1|2 preamp equivalents, 4 input stages and 4 A/D|4 equivalents, 6 stages and 6 A/D with separate conversion|+$14.27|+$17.27|
|[LEWITT Connect 2](https://www.lewitt-audio.com/blog/how-to-prevent-clipping) has a lower-gain safety path|2 input stages and 2 A/D|4 of each for separate protection|$0.00|+$3.00|
|[IK Multimedia AXE I/O](https://cdn.shopify.com/s/files/1/1052/1303/4828/files/AXE-IO-User-Manual.pdf?v=1788193537) selects two of six input stages|2 A/D after selection|6 before selection|+$7.63|+$7.63|
|[Antelope Audio Zen Tour Synergy Core](https://support.antelopeaudio.com/helpdesk/attachments/42076641922) routes talkback to monitors and headphones|9 A/D including talkback|8 with shared conversion|−$7.63|−$7.63|
|[Focusrite ISA C8X](https://fael-downloads-prod.focusrite.com/customer/prod/downloads/isa_c8x_user_guide_en.pdf) routes talkback to mixes|9 A/D, 19 input stages|8 A/D, 19 stages|−$7.63|−$7.63|
|ISA C8X [fixed line inputs bypass preamps](https://support.focusrite.com/hc/en-gb/articles/35064292568722-Do-the-ISA-C8X-s-line-inputs-bypass-the-preamp-circuits)|Same|9 A/D, 11 stages with eight receivers included in conversion|$0.00|−$12.00|
|ISA C8X with both changes|Same|8 A/D, 11 stages|−$7.63|−$19.63|
|[Universal Audio Volt 476P](https://help.uaudio.com/hc/en-us/articles/8586047518996-Volt-476P-Hardware-Manual) has two headphone levels on one monitor mix|6 D/A|4 with analogue monitoring, or 10 with separate pairs|$0.00 / +$7.63|$0.00 / +$7.63|
|[Yamaha AG03 MK2](https://data.yamaha.com/download/files/2077751) selects guitar or stereo line|4 A/D, 6 D/A|5 A/D, 3 D/A with digital mixing|+$7.63|+$7.63|
|[Yamaha AG06 MK2](https://data.yamaha.com/download/files/2077751) includes a separate stereo output|4 A/D, 6 D/A|8 A/D, 5 D/A with digital mixing|+$7.63|+$7.63|

The Yamaha diagrams omit conversion points. The base uses two processing channels and the stereo recording mix for A/D, then the processed pair, stereo reverb and USB return for D/A. The alternatives convert individual inputs, share monitor conversion with headphones and count the mono phone send. AG06 MK2 adds the stereo output pair. Connect 2 and AXE I/O retain D/A ranges of 2–4 and 5–7 respectively. Both endpoints cost the same within each design.

### TRRS

A TRRS plug has four contacts. The [CTIA phone headset standard](https://source.android.com/docs/core/interaction/accessories/headset/plug-headset-spec) assigns one of them to the microphone. For a documented analogue send to a smartphone, budget one signal per jack **as a design assumption**. The standard cannot establish the product's wiring, return path or mix. Use only the [two approved layouts](hardware-columns.md#trrs). Show the uncertainty above the chart. Charge each output separately when its source is unknown. Keep any unverified return out of the chart and out of the observed paths.

The two middle rows below use this exception. The other two use documented routes. Amounts in USD show published rates first and then include trial rates at their defaults. Each difference is relative to the chart for that product.

|Model and evidence|Chart basis|Subtotal|Alternative and difference|
|---|---|---:|---|
|[Maono P1 camera setup](https://faq.maono.com/docs/Recording-to-a-Video-Camera) and [manual p. 4](https://faq.maono.com/docs/P1-User-Manual)|Direct monitoring, same mix and common level. Share the stereo monitor drive with the camera.|16.18 / 42.68|Two separate camera drivers +2.26 / +2.26|
|[Maono P2 manual pp. 4–6](https://faq.maono.com/docs/P2-User-Manual-English-More-Languages) and [FAQ Q19](https://faq.maono.com/docs/P2-FAQ)|Count the main pair, stereo camera and LIVE separately. Leave the possible return on LIVE out. USB OTG does not establish an analogue return.|22.89 / 51.39|Mono return +0.00 / +1.50, stereo +0.00 / +3.00|
|[Maonocaster E2 Gen2 manual pp. 2, 5–6](https://update.maono.com/User%20Manual/E2%20Gen2%20User%20mannul_20241216.pdf#page=6) and [Bluetooth FAQ](https://faq.maono.com/docs/Maonocaster-E2-Gen2-FAQs)|Two XLR version only. Assume stereo AUX and speaker, two phone sends, no phone returns and no extra A/D after Bluetooth reception. Sing Along distinguishes the monitoring and stream mixes. The speaker feed is unknown.|21.76 / 69.95|Mono speaker −1.13 / −1.13, stereo A/D after reception +7.63 / +10.63, both +6.50 / +9.50|
|[Roland GO:MIXER PRO-X manual pp. 5, 22–23](https://static.roland.com/assets/media/pdf/GOMIXER_PRO-X_jpn01_W.pdf#page=22)|Documented mono phone send. Mix 11 inputs before stereo conversion, allow stereo playback and include the headset signal without a separate preamp charge.|15.05 / 54.27|Individual conversion (11 A/D, 3 D/A) +15.26 / +15.26, extra headset preamp +3.32 / +3.32, both +18.58 / +18.58|

A return on the P2 adds one input stage and one A/D channel per signal. All three designs fit one AD1938. On the E2 Gen2 the extra pair raises A/D from four to six, requiring a second comparison chip. Receiver, battery, housing and dedicated DSP costs remain unpriced for this model. No alternative adds a physical jack.

### SSL ALPHA 8

Limit the estimate to the [configuration in the official user guide](https://support.solidstatelogic.com/hc/en-gb/articles/24677088231709-SSL-ALPHA-8-User-Guide). The front and rear panel tutorials and setting 2 establish eight line inputs, eight line outputs and one independently selectable stereo headphone jack. Setting 5 lists Standard, High Impedance and High Sensitivity. The headphone specifications give +18, +10 and 0 dBu. The [product page under Headphone Output](https://www.solidstatelogic.com/products/alpha8) also lists a +24 dBu balanced line mode on that jack. The guide gives no selection procedure. Its availability remains unconfirmed.

Apply the [guide output rule](hardware-columns.md#guide-output) only to this type of disagreement. At the 2026-12-22 rates, eight A/D and ten D/A channels require two AD1938 equivalents. Add eight ADA4075-2 equivalents for the rear outputs and one SSM6322 equivalent for headphones. The subtotals are $27.27 with published rates and $136.65 with the initial trial rates. Enclosure and dedicated processor costs are excluded.

If the additional mode exists and reuses the headphone amplifier, the difference is $0.00. A dedicated balanced driver on the same jack would add one ADA4075-2 equivalent (+$1.13), giving $28.40 and $137.78. Both designs retain the headphone amplifier, nine analogue output sockets and the same converter count. This comparison does not establish the installed circuit.

### Output design examples

Keep the sockets and signals fixed. Count one reference part per dedicated driven line channel and one per stereo headphone amplifier. A branch with zero extra drivers [keeps its path and socket](hardware-columns.md#output-circuit-designs). Show the rate for a driver used only in an alternative without charging the chart basis. The differences below apply in both modes and stay the same when socket rates change.

|Products and official evidence|Chart basis|Alternatives and differences in USD|
|---|---|---|
|Lynx Aurora(n) [8, 16, 24 and 32-TB3](https://www.lynxstudio.com/products/lt-tb3/) and [8 and 16-USB](https://www.lynxstudio.com/products/lslot/lynx-lt-usb/) have [one source and independent levels](https://cdn.lynxstudio.com/go/wp-content/uploads/Auroran-Manual-Press.pdf#page=43)|Two stereo amplifiers sharing two headphone D/A channels|One amplifier −$2.97. Two amplifiers with four D/A channels $0.00|
|IK Multimedia [iRig HD 2](https://cdn.shopify.com/s/files/1/1052/1303/4828/files/iRig_HD_2_User_Manual.pdf?v=1788245661#page=9), [HD X](https://cdn.shopify.com/s/files/1/1052/1303/4828/files/iRig_HD_X_User_Manual.pdf?v=1788245671#page=6) and [USB](https://cdn.shopify.com/s/files/1/1052/1303/4828/files/iRig_USB_User_Manual.pdf?v=1788246799#page=7) switch between dry input and playback|Branch from headphone playback in FX mode. A lower estimate on HD 2 where linked volume is undocumented|One dedicated driver +$1.13. Adding a mono D/A channel as well still gives +$1.13|
|Metric Halo LIO-8 mk IV, LIO-8/4p mkIV and ULN-8 mk IV [sends and monitors](https://mhsecure.com/MIO3d_Docs/MIO3dOperationsGuide_r47.pdf#page=46)|Drive eight lines and eight pre-conversion sends separately. Monitors share outputs 1 and 2|Shared sends −$9.04, independent monitors +$2.26, both changes −$6.78. On 4p only, driving four sends separately gives −$4.52 or −$2.26 with independent monitors|
|Behringer [XENYX QX1204USB](https://www.behringer.com/en/products/0601-AFS) sends the main mix to the RCA pair|Tap the main output, eight driven channels in all|Separate left and right RCA drivers bring the total to ten, +$2.26|
|Radial Engineering [KEY-LARGO](https://www.radialeng.com/wp-content/uploads/2018/04/keylargo-block-diagram-lrg.pdf#page=1) shows two stereo sends upstream of Main and Monitor|Four balanced drivers. FX MIX feeds the effects send and MAIN-FX MIX feeds the volume pedal directly. The mixer circuitry is unpriced|Effects only +$2.26, pedal only +$2.26, both +$4.52. All four designs keep six output sockets and two D/A channels|
|Arturia [AudioFuse 16Rig](https://dl.arturia.net/products/audiofuse-16rig/manual/audiofuse-16rig_Manual_2_0_3_EN.pdf#page=53) mirrors rear 3–4 on the front|Ten line drivers, one main headphone amp and one for AltPhones|Separate front drivers +$2.26|
|Audient [ORIA](https://d9w4fhj63j193.cloudfront.net/2025/ORIA/Documentation/ORIA-Manual-V1.5.pdf#page=31) switches surround left and right to ST1 and ST2|Sixteen drivers before switching|One additional stereo pair +$2.26, two pairs +$4.52|
|Cranborne Audio [500R8](https://www.cranborne-audio.com/hubfs/500R8_User_Manual_30_04_24.pdf?hsLang=en#page=20) with empty slots and five [C.A.S.T. feeds](https://www.cranborne-audio.com/hubfs/500R8_User_Manual_30_04_24.pdf?hsLang=en#page=35)|Eight speaker, Mix and Aux drivers, eight Direct Out drivers and one shared C.A.S.T. pair|Tap the post-insert receivers −$9.04, drive each C.A.S.T. port separately +$9.04, both changes $0.00|
|ESI [U24 XL](https://download.esi-audiotechnik.com/download/ESI/U24_XL/U24_XL-English.pdf#page=13) uses the left jack for headphones with the right unplugged|One stereo headphone amp drives both line channels|Right driver only +$1.13, both +$2.26|
|Focusrite [Vocaster One](https://fael-downloads-prod.focusrite.com/customer/prod/downloads/vocaster_one_user_guide_v2_english_en.pdf#page=18) feeds the camera the recording mix|Tap the stereo mix before speaker level and mute. Keep the mono phone return separate|Separate camera drivers +$2.26|
|Lynx [Mesa](https://cdn.lynxstudio.com/go/wp-content/uploads/Mesa-User-Manual.pdf#page=10) and Zoom [PodTrak P8](https://zoomcorp.com/documents/1804/E_P8_v2a.pdf#page=93) have separate levels on a common headphone feed|One stereo amp per jack, two on Mesa and six on P8|Mesa with one amp −$2.97. P8 with one to five amps saves $2.97 per omitted amp, up to $14.85|

For the [16Rig input switch](https://dl.arturia.net/products/audiofuse-16rig/manual/audiofuse-16rig_Manual_2_0_3_EN.pdf#page=51), the chart uses 16 input stages and 16 A/D channels. Four additional input stages change the published subtotal by $0.00 and the trial subtotal by $6.00 at the default rates. Adding four A/D channels as well increases those subtotals by $7.63 and $13.63 respectively.

The [XENYX Q1204USB](https://www.behringer.com/en/products/0601-AFR) identifies the main mix for USB recording. Its RCA source is unresolved. Do not carry over the QX design.

## Result categories and supporting evidence

Jack type, resistor count, board layers and aluminium finish belong in the underlying cost lines. The pie uses common functions.

|Function|Cost drivers and attribution|
|---|---|
|Analogue input|Mic preamplification, input transformers, line and high-impedance instrument (Hi-Z) stages, switching, sockets and channel-specific phantom power distribution. Count input stages separately from sockets. A Hi-Z label cannot identify the op amp.|
|Conversion & clock|Analogue-to-digital converters (ADCs), digital-to-analogue converters (DACs), clock generation and external clock BNC sockets. Package capacity determines the number required.|
|Analogue output|Monitor and line drivers, headphone amplifiers and their connectors. Different loads may require distinct drivers even with shared playback signals.|
|Processing & mixing|Digital signal processors (DSPs), dedicated memory, analogue mixers and compressors. Count dedicated processors independently of effects and processing cores.|
|Digital connections|USB audio transport controller, data sockets and signal protection, optical, coaxial and MIDI interfaces. Count physical ports once across alternative protocols.|
|Device control|Control sensing, settings storage and switching logic. Allow $1.50 per device for settings memory and control I/O, plus $1.50 per control pedal or footswitch jack. Exclude these jacks from Digital connections. The estimate does not assume a separate microcontroller.|
|Controls & display|Knobs, switches, lights, meters and touch displays vary by type and count. Charge a potentiometer in the signal path to its circuit and a separate knob to controls. When a meter is separate from the rings, use one $15 panel allowance for both. Keep the $5 ring allowance when a ring doubles as the meter or separation is unclear.|
|Power supply|Power-only sockets, included supply, voltage conversion, regulation and 48 V generation. Only `Adapter Included = Yes` activates a rate containing an adapter. Otherwise USB or DC uses the USB circuit rate alone, and DC-only power stays unpriced. For `FireWire or DC`, count the $12 supply and regulation allowance once only when the external supply is included.|
|Boards & wiring|Printed circuit board area, quantity, layers and cable lengths. The trial uses footprint only. Layer count and separate wiring costs remain unknown.|
|Enclosure & fittings|Housing, panels, fasteners, forming, finishing, dedicated tooling and fixtures. Separate size-related charges from initial costs shared across production.|
|Onboard recording|Where applicable, storage socket and dedicated circuits. Track count cannot determine socket or processor count.|
|Video I/O|Where applicable, HDMI input, pass-through and capture. Keep shared USB under digital connections.|

Assign passive parts such as resistors and capacitors to their circuits. Charge a shared part once to its primary function and describe secondary uses. Retain any priced line with no identifiable owner as unallocated. None occur in this dataset. Hide the two optional functions for devices without them.

## Published comparison rates

Before each hardware update, [check the six parts](../.claude/skills/discover-products/SKILL.md#4c-hardware-evidence-on-explicit-request) on Analog Devices for the starting “1ku List Price”.

Each part number links to its official product page. The rate is the starting list price in US dollars per unit at a quantity of 1,000. Actual prices depend on the variant and purchasing terms.

|Function and reference part|Rate|Price source|Quantity assumption|
|---|---:|---|---|
|Input [SSM2019](https://www.analog.com/en/products/ssm2019.html)|$3.32|Analog Devices 1ku List Price|One per comparable microphone preamp channel. A transformer is separate.|
|Conversion [AD1938](https://www.analog.com/en/products/ad1938.html)|$7.63|Analog Devices 1ku List Price|Four ADCs, eight DACs and clock circuitry in one package. Round up the larger of A/D channel count / 4 and D/A channel count / 8. A 192 kHz, 24-bit example.|
|Line output [ADA4075-2](https://www.analog.com/en/products/ada4075-2.html)|$1.13|Analog Devices 1ku List Price|One dual op amp per dedicated driver channel, using the same comparison rate for balanced and unbalanced outputs.|
|Headphones [SSM6322](https://www.analog.com/en/products/ssm6322.html)|$2.97|Analog Devices 1ku List Price|One per stereo headphone amplifier.|
|Processing [ADAU1452](https://www.analog.com/en/products/adau1452.html)|$9.08|Analog Devices 1ku List Price|Per dedicated audio, Blackfin or HDX processor.|
|Processing [ADSP-21489](https://www.analog.com/en/products/adsp-21489.html)|$10.00|Analog Devices 1ku List Price|Per SHARC processor.|

### Dedicated processors

In both modes multiply a single family rate by the physical processor count. Use the documented quantity in Hardware Parts. When a manufacturer identifies a dedicated chip but leaves the count unclear, an approved `DSP count` in Hardware Assumptions gives a separate comparison quantity. Show that assumption above the chart and the subtotal without it under **Processing & mixing**. Without either count the cost remains unknown. A mixer, effect, core count, field-programmable gate array (FPGA) or shared USB processor alone does not establish a dedicated processor. Never add a second charge for the same chip.

[Universal Audio](https://www.uaudio.com/products/apollo-twin-x) identifies two and four processors for Apollo Twin X DUO and QUAD. They add $20 and $40. [Yamaha](https://manual.yamaha.com/audio/music_audio_production/urx44_urx22/ug/en-US/12031500299.html) identifies an SSP3 on URX44V. Assuming one adds $9.08. These rates imply neither equivalent performance nor actual purchasing terms. The 1,000-piece tier is independent of lifetime device volumes. The worked examples below retain their fixed test inputs.

### Worked examples using reference rates

|Device|Input|Conversion & clock|Output|Processing|Subtotal|
|---|---:|---:|---:|---:|---:|
|Solo|20.5%|47.2%|32.3%|Unpriced|$16.18|
|4i4|30.5%|35.1%|34.4%|Unpriced|$21.76|
|URX44V|27.6%|31.7%|21.8%|18.9%|$48.08|
|ISA C8X|43.3%|24.9%|31.8%|Unpriced|$61.32|

Both Scarlett models fit a single codec. The same $7.63 represents a smaller share on the 4i4 because it has more inputs and outputs. This example sets `Separate DSP` to `Yes` only for the URX44V. Compare amounts for the first three functions to hold scope constant. Removing the $9.08 DSP leaves $39.00 on the URX44V. The two ISA C8X transformers are unpriced here, so the input share cannot establish actual input circuit cost.

## Enclosure size and production volume

[Protolabs describes how initial mould costs spread across production](https://www.protolabs.com/resources/design-tips/11-tips-to-reduce-injection-molding-costs/). Tool use, processes and volumes for these devices are unknown. Machined or sheet metal parts may need no dedicated die. A fixture holds a workpiece during processing.

Unit cost combines quantities times rates at the relevant order size, materials and processing, dedicated tooling and fixtures divided by lifetime units sharing those tools, and setup divided by batch size. Batch charges and volume discounts are omitted for lack of evidence. Exclude separately amortised tooling from any charge that already includes it.

Let W and D be the two horizontal dimensions and H the height in mm. Footprint is `W × D / 100` and surface area A is `2 × (WH + HD + WD) / 100` in cm². Swapping horizontal sides leaves both unchanged. Retain published side labels in the workbook. Surface area requires explicit height.

The 53 [Takachi MB cases](https://www.takachi-el.co.jp/products/MB) list dimensions and standard prices before tax. Least squares gives 2.476A yen for an area-only fit and 407.94 + 2.21292A yen with a base charge. Leave one case out at a time and divide the absolute prediction error by that case’s price. The mean falls from 21.69% to 10.15%. These errors describe standard prices. Production costs remain unknown. The base share of 15.57% at 1,000 cm² rounds to 15% in five-point steps. The previous illustrative $10 at that size sets the dollar scale without currency conversion.

- Round `$1.50 + A × $0.0085` to cents. Stay within the observed 34.8–3,300 cm². Use `Case basis = Sheet` for documented metal with confirmed or assumed sheet fabrication. Only a documented `Case Process = Sheet metal` puts this amount in the trial subtotal and shares. If the process is unknown, leave the amount out of both charts and main subtotals. With trial rates, show it separately and add it once to the current subtotal for the reference figure. If both material and process are unknown, use `Comparison` for the example alone, without that extra subtotal. Exclude extrusion, machining and sizes outside the interval. Never combine a process quote with the area formula.
- Compare across price bands without inferring materials, processes or volume from selling price. Leave tooling outside the subtotal when cost or shared volume is unknown. Each alternative adds a hypothetical $10,000 divided by lifetime good units sharing those tools, rounded separately to cents. Determine the sharing group per tool. Divide setup by good units per batch. Omit unsupported batch costs and discounts.
- The table gives per-device enclosure costs. Each tooling example adds its full enclosure cost to the trial subtotal excluding any enclosure charge. Rate edits refresh the alternative subtotal, difference and enclosure share. Compare circuit alternatives independently.

|Device|Area in cm²|Sheet estimate before tooling|1,000 units|10,000 units|100,000 units|
|---|---:|---:|---:|---:|---:|
|[Scarlett Solo 4th Gen](https://focusrite.com/scarlett)|496.83|$5.72|$15.72|$6.72|$5.82|
|Scarlett 4i4 4th Gen|840.00|$8.64|$18.64|$9.64|$8.74|
|URX44V|1,557.92|$14.74|$24.74|$15.74|$14.84|

For the Scarlett Solo 4th Gen, the initial trial subtotal is $43.43. The separate subtotal with the assumed $5.72 enclosure is $49.15. For the URX44V, the $14.74 is a comparison only.

When only width and depth are verified, only the trial mode uses their product for the board. Both modes exclude the enclosure. If the footprint is unknown, both modes also exclude the board. The page explains these omissions above the chart and cites the reason in the table. Excluded items have no editable rate or share. Each percentage uses only the priced subtotal for that mode.

All other trial rates serve sensitivity analysis only. `items` in `src/hardware-cost/model.js` defines the other cost lines. In particular $40 for an LL1538, $25 for the touchscreen and encoders and $0.02 per cm² of footprint for the board are illustrative inputs. Seek quotes first for functions sensitive to these choices. Publishing actual cost estimates requires evidence for fitted parts, quantities, procurement terms, process quotations and production sharing.

## Product detail pages and verification

The build inserts the estimate between specifications and comparisons on participating English and Japanese product pages. Only those pages load `hardware-cost.css` and `hardware-cost.js`. Header-only sheets produce no estimates. The published rates view and its evidence work without JavaScript.

- Trial rates allow $0 to $9,999 with up to two decimal places. An invalid draft stays in the field. The inline message gives the limits and the previous accepted rate used in calculations. Switching scope preserves accepted values. Reset clears warnings and restores defaults. Reloading or changing languages starts a fresh scenario.
- With a charge included in the trial subtotal, **Enclosure & fittings** carries the **Fixed estimate** label. The subtotal lists the portion of the additional amount that stays when all editable rates are zero. **Product specification sources** identify the basis of hardware observations. Price links appear in the reference lines.
- Absent inputs and outputs add no line. Power sources and displays with no applicable rate remain unpriced.

The price card and specifications are identical with and without hardware data. Language links preserve the query and fragment on every page.

`src/hardware-cost/evidence.js` reads the additional workbook sheets, matches brand and model and derives signal counts. `model.js` calculates amounts and shares. `render.js` generates the initial section and `browser.js` handles interaction. After building, run `node --test --test-concurrency=1 tests/hardware-cost.test.js`. See the [workbook column design](hardware-columns.md) for input rules and handling of missing data.
