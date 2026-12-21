# Site and documentation conventions

[日本語](site.ja.md)

## Presentation

Render share cards with their gradient background as JPEG at quality 90.
When the visitor has no saved language preference and the browser language is not Japanese, show an English link on the current `/ja/` page and keep the visitor there.
Dark mode follows the system setting. The decorative `/` between measurement links falls below WCAG AA text contrast.
Product pages carry no Product structured data. The site sells nothing, so merchant listings do not apply, and a product snippet would need reviews or ratings the catalog does not have. Brand and category pages carry an `ItemList`.

## Languages and exceptions

Pair English and Japanese documents. Keep [AGENTS.md](../../AGENTS.md) and the skill instructions in English. Present the contact route that needs no GitHub account in both languages.
See AGENTS.md for the dependency and measurement source exceptions.

## Hardware cost estimates

The sole exception to the rule against guessing is a separate estimate section on product pages. Leave prices, specifications and comparison data untouched. Disclose reference prices, sources and assumptions there. Apply the same model to every product, leaving unsupported functions unpriced. Collect hardware evidence only on request.

[Step 4c](../../.claude/skills/discover-products/SKILL.md#4c-hardware-evidence-on-explicit-request) allows the attributed USD rate at 1,000 units from the “Analog Devices Inc Direct Manufacturer” listing on Findchips only when analog.com cannot be read and the operator approves that run. The [override of the rule against retail and review sources](../../AGENTS.md#hardware-reference-price-override) covers only comparison rates for the estimate. It never applies to product evidence.

Keep [assumed circuit counts](../hardware-cost.md#circuit-assumptions-and-cost-differences) separate from trial rates. Use approved designs for input stages, converters, line drivers and stereo headphone amplifiers only on documented paths. Keep main mic preamps fixed to the catalog. For [documented auxiliary microphones](../hardware-columns.md#auxiliary-microphones) compare zero additional charge with up to one preamp equivalent per mono path. A zero extra driver requires an identified source. A send may use an unpriced analogue mixer output when the [official block diagram shows the connection](../hardware-columns.md#output-circuit-designs). Identify the chart basis in both modes and show each alternative subtotal and difference at the same rates.

For the [two TRRS layouts](../hardware-columns.md#trrs), allow one assumed send per documented phone jack. Keep uncertain widths and routing blank. Charge the outputs separately and compare the permitted return or speaker and receiver designs at the same rates. Disclose the limits in both languages.

Otherwise an [unconfirmed signal count](../hardware-cost.md#signal-count-and-circuit-count) is eligible only when every supported configuration has identical cost lines in both modes at any trial rate. Keep the measured or published count blank. Allow mono or stereo on a sole independent headphone jack or on [one internal effect return](../hardware-columns.md#unconfirmed-internal-signals). For the return, test both widths within each design. Show the zero cost difference separately from the cost of changing other circuits.

When a separate official specification adds a balanced line mode on the existing headphone jack, the chart may cover only the [configuration established by the official user guide](../hardware-columns.md#guide-output). Cite the discrepancy without claiming that the mode exists or is absent. Show the price difference for one additional driver on the same jack. Keep the catalog, signal counts and headphone amplifier unchanged.
