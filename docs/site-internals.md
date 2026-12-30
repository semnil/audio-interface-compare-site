# Site internals

[日本語](site-internals.ja.md)

How `src/build.js` makes the Japanese pages, and how the pages work with a keyboard and a screen reader. Read it before you change page markup, text, links or redirects.

## Languages

### One URL per language

- `/` holds the English pages (`<html lang="en">`) and `/ja/` their Japanese mirror (`<html lang="ja">`).
- `<html lang>` decides the language of the body, not `navigator.language`. Googlebot renders pages with an English browser language, so it would not see Japanese on a page that followed the browser.
- `navigator.language` is read in two places only: the first-visit redirect on English pages and the notice on `/ja/` pages, both under “Redirect and notice”.
- `htmlHead()` writes the hreflang links (`en`, `ja`, and `x-default` with the English URL) into the static HTML. Both pages of a pair carry the same set.
- `404.html` is English only. GitHub Pages serves one `404.html`, at the root, so a `/ja/` version cannot be served.

### How a Japanese page is built

`localizeToJa()` rewrites the finished HTML of the English page:

- the `lang` attribute
- the links to pages (home, `products/`, `brands/`, `categories/` and the comparison fragment), which get the `/ja/` prefix
- canonical and `og:url`, which then point to the `/ja/` page itself
- `PAGE_BASE` in the inline script of the index page
- the language toggle. `langToggle()` is the only source of its markup, for the template and for this rewrite

The patterns a page must contain go through `mustReplace()`, which counts the matches and stops the build when it finds too few. A template change that breaks a pattern therefore fails the build instead of reaching the site.

The patterns leave the assets both languages share alone, because their file names differ from the page paths: `style.css`, `i18n.js`, `compare.js`, `products.json`, `og/` and, for products with an estimate, `hardware-cost.css` and `hardware-cost.js`. They are served from the root.

For a product with a hardware cost estimate, a second call to `productPage()` renders the Japanese estimate at build time, before the rewrite. `i18n.js` translates the rest of the body in the browser. It runs on every page with `lang="ja"`, so Googlebot sees Japanese too.

### Translated text

`i18n.js` works from `<html lang>` and exposes `window.__i18n.apply(root)`. `compare.js` calls it on the markup it inserts.

Text that only a screen reader reads is translated too:

| Text | Where the Japanese comes from |
|---|---|
| `aria-label` | `data-i18n-aria-label`, a key of the page's dictionary |
| `.sr-only` text | `data-i18n` (a key of the same dictionary) or `data-i18n-label` (the Japanese text itself) |
| Labels the index script builds | the `isJa` of that script |
| `<title>` | `data-i18n-label`, from the `titleJa` argument of `htmlHead()` |
| Tab title of a comparison | `compare.js`, by `window.__i18n.isJa` |

`og:title` stays English.

`tests/ja-page-texts.test.js` checks the screen reader texts, the headings and the tab titles of every `/ja/` page and of a rendered comparison. It leaves out the language notice, which is in English on purpose.

### Language toggle

The header of every page except `404.html` has a link to the other language at the top right: “日本語” on an English page, “English” on a Japanese one. A click saves the choice in localStorage under `aicmp-lang`. The key has a prefix because the projects of one account under `<account>.github.io` share one origin. The link follows the current query and fragment, so a comparison stays open across the switch.

### Redirect and notice

| Page | Saved choice | Browser language | Behaviour |
|---|---|---|---|
| English | Japanese | any | redirects to the same page under `/ja/` |
| English | none | Japanese | redirects to the same page under `/ja/` |
| English | none | another | stays |
| English | English | any | stays |
| `/ja/` | none | not Japanese | stays and shows the language notice |
| `/ja/` | any other case | | stays |

- **Redirect**: a script in the head calls `location.replace` and keeps the query and the fragment. `404.html` does not have it, which avoids soft 404s and loops.
- **Why `/ja/` pages do not redirect**: Googlebot renders them with an English browser language, so a redirect would send it to `/` and break the index of `/ja/`. On English pages the condition does not hold for Googlebot, so the redirect affects the index of neither language.
- **Notice**: `i18n.js` inserts an English notice above the header. The link `View in English` opens the English page and saves `en`. The button `Keep Japanese` saves `ja` and removes the notice, and from then on English pages redirect to `/ja/`.
- The notice is not in the static HTML. It does appear when Googlebot renders a `/ja/` page, so it carries `data-nosnippet`.

## Accessibility

### Product search box

The search box follows the Combobox pattern of WAI-ARIA 1.2 (Editable with List Autocomplete). `tests/combobox-aria-contract.test.js` checks it.

- The input has `role="combobox"` with `aria-controls`, `aria-autocomplete`, `aria-expanded` and `aria-activedescendant`.
- The list has `role="listbox"` and `tabindex="-1"`, which stops Chromium from giving focus to a scroll container.
- Each option is a `<button role="option">`. An option that cannot be chosen has the `disabled` attribute alone, because `aria-disabled` would repeat it.
- Each item is wrapped in `.product-item-wrap`. Its “Specs ↗” link is positioned at the right edge, has `tabindex="-1"`, and calls `stopPropagation` so that it does not select the item.
- The input handles every key: ArrowUp, ArrowDown, Home, End, Enter and Escape. It ignores them during IME composition (`e.isComposing`).
- The option the keys reach gets the `active` class, which draws the focus ring while the focus stays on the input. After a search changes the list, the active option is found again by its slug.

### Page structure and marks

- Every page has a skip link to `<main id="main">`.
- A specification table has `<caption class="sr-only">` and `scope="col"` or `scope="row"` on its header cells.
- A highlighted cell of a comparison shows ✓ and has `<span class="sr-only">Better value</span>`.
- `prefers-reduced-motion` reduces transitions and animations.
