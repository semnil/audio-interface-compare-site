// tests/ja-page-texts.test.js
// Checks that /ja/ pages are in Japanese in the texts only screen readers read (aria-label and .sr-only), in the headings
// and in the tab title: in the built pages, in the product list of the index script and in the comparison compare.js renders
// Skipped when dist/ is not built
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const JA = join(DIST, "ja");
const distExists = existsSync(join(DIST, "i18n.js")) && existsSync(join(JA, "index.html"));
const SITE_NAME = "Audio Interface Comparator";
const JAPANESE = /[\u3040-\u30ff\u4e00-\u9fff]/;
const noop = () => {};

const read = (...parts) => readFileSync(join(...parts), "utf8");
const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

// Runs i18n.js as a /ja/ page with that page's PAGE_JA. Elements are the ones apply() finds, by selector
function runI18n(pageHtml, elements = {}) {
  const pageJa = pageHtml.match(/<script>(var PAGE_JA=[\s\S]*?)<\/script>/)?.[1];
  assert.ok(pageJa, "no PAGE_JA in the page");
  const window = { addEventListener: noop };
  vm.runInNewContext(`${pageJa}\n${read(DIST, "i18n.js")}`, {
    window,
    document: { documentElement: { lang: "ja" }, querySelector: () => null, querySelectorAll: (selector) => elements[selector] || [] },
    location: { search: "", hash: "" },
    localStorage: { getItem: () => null, setItem: noop },
    navigator: { language: "ja" },
  });
  return window.__i18n.ja;
}

// The text an element ends up with on a /ja/ page: i18n.js writes data-i18n-label, or the dictionary entry of data-i18n
const finalText = (tag, text, ja) => attribute(tag, "data-i18n-label") ?? ja[attribute(tag, "data-i18n")] ?? text;

const withoutScripts = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "");

function builtPages() {
  const pages = [[JA, "index.html"]];
  for (const dir of ["products", "brands", "categories"]) {
    for (const slug of readdirSync(join(JA, dir))) pages.push([JA, dir, slug, "index.html"]);
  }
  return pages;
}

// The tab title and the headings as a /ja/ page ends up with them: [English text, final text]
function titleAndHeadings(html, ja) {
  return [...withoutScripts(html).matchAll(/(<(title|h[1-3])\b[^>]*>)([\s\S]*?)<\/\2>/g)].map(([, tag, , inner]) => {
    const text = inner.replace(/<[^>]*>/g, "");
    return [text, finalText(tag, text, ja)];
  });
}

// The texts for screen readers in the markup, each as a /ja/ page ends up with it: [English text, final text]
function screenReaderTexts(html, ja) {
  const markup = withoutScripts(html);
  const texts = [];
  for (const [tag] of markup.matchAll(/<\w+[^>]*\saria-label="[^>]*>/g)) {
    const label = attribute(tag, "aria-label");
    texts.push([label, ja[attribute(tag, "data-i18n-aria-label")] ?? label]);
  }
  for (const [, tag, text] of markup.matchAll(/(<\w+[^>]*\sclass="sr-only"[^>]*>)([^<]*)/g)) {
    if (text) texts.push([text, finalText(tag, text, ja)]);
  }
  return texts;
}

function assertJapanese(texts, where) {
  const left = texts.filter(([, text]) => !JAPANESE.test(text)).map(([english]) => english);
  assert.deepEqual([...new Set(left)], [], `${where}: not in Japanese`);
}

// Runs the index script of a page and returns the markup of the product A list
function productList(pageHtml) {
  const script = [...pageHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("function renderList"));
  assert.ok(script, "no index script in the page");
  const elements = {};
  const element = () => ({
    value: "", innerHTML: "", querySelectorAll: () => [], addEventListener: noop, setAttribute: noop, removeAttribute: noop,
    set textContent(text) { this.innerHTML = String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); },
  });
  vm.runInNewContext(script, {
    document: {
      documentElement: { lang: pageHtml.match(/<html lang="(\w+)">/)[1] },
      getElementById: (id) => (elements[id] ||= element()),
      createElement: element,
      querySelector: () => null,
    },
    location: { hash: "" },
  });
  return elements["list-a"].innerHTML;
}

// Runs compare.js with the fragment of two products and returns the markup it inserts and the tab title it sets
async function comparison(slugA, slugB, isJa = true) {
  const views = { "selector-view": {}, "compare-view": {} };
  const products = JSON.parse(read(DIST, "products.json"));
  const document = { addEventListener: noop, getElementById: (id) => views[id] || null, documentElement: { lang: isJa ? "ja" : "en" }, title: SITE_NAME };
  const rendered = new Promise((resolve) => {
    vm.runInNewContext(read(DIST, "compare.js"), {
      location: { hash: `#a=${slugA}&b=${slugB}`, pathname: isJa ? "/ja/" : "/", search: "" },
      history: { pushState: noop },
      fetch: async () => ({ ok: true, json: async () => products }),
      window: {
        addEventListener: noop,
        scrollTo: noop,
        __i18n: { isJa, apply: (el) => { if (el.innerHTML.includes("<table")) resolve({ html: el.innerHTML, title: document.title }); } },
      },
      document,
      URLSearchParams,
    });
  });
  return rendered;
}

describe("texts for screen readers on /ja/ pages", { skip: !distExists ? "dist/ not built" : false }, () => {
  test("every built page has them in Japanese", () => {
    const pages = builtPages();
    const shared = runI18n(read(JA, "index.html"));
    let count = 0;
    for (const path of pages) {
      const texts = screenReaderTexts(read(...path), shared);
      count += texts.length;
      assertJapanese(texts, path.slice(1).join("/"));
    }
    assert.ok(count > pages.length, `only ${count} texts found in ${pages.length} pages`);
  });

  test("the specs links of the product list name the page in the page's language", () => {
    const labels = (html) => [...productList(html).matchAll(/class="specs-link"[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
    const ja = labels(read(JA, "index.html"));
    const en = labels(read(DIST, "index.html"));
    assert.equal(ja.length, JSON.parse(read(DIST, "products.json")).length);
    assert.equal(en.length, ja.length);
    assert.deepEqual(ja.filter((label) => !label.endsWith(" の仕様ページ")), []);
    assert.deepEqual(en.filter((label) => !label.endsWith(" specs page")), []);
  });

  test("the comparison has them in Japanese: the caption, the better values and the empty cells", async () => {
    const texts = screenReaderTexts((await comparison("universal-audio-volt-476", "soundcraft-ui24r")).html, runI18n(read(JA, "index.html")));
    assertJapanese(texts, "comparison");
    const english = new Set(texts.map(([text]) => text));
    for (const text of ["Audio interface spec comparison: Universal Audio Volt 476 vs Soundcraft Ui24R", " Better value", "No data"]) {
      assert.ok(english.has(text), `"${text}" is not in the comparison`);
    }
  });

  test("i18n.js writes the Japanese aria-label, and leaves one whose key has no translation", () => {
    const label = (key) => {
      const attrs = { "data-i18n-aria-label": key, "aria-label": "English" };
      return { attrs, getAttribute: (name) => attrs[name], setAttribute: (name, value) => { attrs[name] = value; } };
    };
    const elements = ["productA", "noData", "unknownKey"].map(label);
    runI18n(read(JA, "index.html"), { "[data-i18n-aria-label]": elements });
    assert.deepEqual(elements.map((el) => el.attrs["aria-label"]), ["製品 A", "データなし", "English"]);
  });
});

describe("tab title and headings on /ja/ pages", { skip: !distExists ? "dist/ not built" : false }, () => {
  test("every built page has them in Japanese, apart from the name of the site", () => {
    for (const path of builtPages()) {
      const html = read(...path);
      const texts = titleAndHeadings(html, runI18n(html));
      assert.ok(texts.length >= 2, `${path.slice(1).join("/")}: no title and heading`);
      assertJapanese(texts.filter(([, text]) => text !== SITE_NAME), path.slice(1).join("/"));
    }
  });

  test("the hint of the top page names the two products as their labels do", () => {
    const ja = runI18n(read(JA, "index.html"));
    assert.equal(ja.compareHint, `${ja.productA} と${ja.productB} を選択`);
  });

  test("the comparison sets the tab title in the page's language", async () => {
    const pair = ["universal-audio-volt-476", "soundcraft-ui24r"];
    assert.equal((await comparison(...pair)).title, `Universal Audio Volt 476 と Soundcraft Ui24R の比較 — ${SITE_NAME}`);
    assert.equal((await comparison(...pair, false)).title, `Universal Audio Volt 476 vs Soundcraft Ui24R — ${SITE_NAME}`);
  });
});
