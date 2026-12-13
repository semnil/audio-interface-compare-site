# Catalog and verification decisions

> 日本語版は [catalog.ja.md](catalog.ja.md) を参照してください.

Closed decisions about what the catalog lists and how its rows are verified. The rules in force are in [AGENTS.md](../../AGENTS.md) "Product catalog / data updates", the skills under `.claude/skills/` and [tools/verify/README.md](../../tools/verify/README.md); this document holds the decisions behind them and points to the pull requests that record them.

## What the catalog lists

The scope is in AGENTS.md "Product catalog / data updates" and in "Scope" of the discover-products skill. The decisions on particular product groups, brands and models are recorded in the pull requests of the catalog audits:

- [#7](https://github.com/semnil/audio-interface-compare-site/pull/7) (2026-07) — "Catalog policy decisions"
- [#56](https://github.com/semnil/audio-interface-compare-site/pull/56) (2026-10) — the products deferred or left out
- [#84](https://github.com/semnil/audio-interface-compare-site/pull/84) (2026-11) — the products not listed
- [#107](https://github.com/semnil/audio-interface-compare-site/pull/107) (2026-12) — the products deferred or left out

Decided outside those pull requests: Radial SW8-USB and USB-Pro take USB audio for playback only, so they are not listed (2026-11-05).

## No step of the verification gets past a site's refusal

- **Decision** (2026-12-12, amended 2026-12-13, [#116](https://github.com/semnil/audio-interface-compare-site/pull/116)): when an official page refuses an automated fetch (HTTP 403 or 429, a Cloudflare or other challenge, a CAPTCHA, a security-verification page), the agents of both stages fetch nothing more from that host for that row, read no archived copy of the refused page (the Wayback Machine or any other), and record it as not fetched. The rungs that existed only to get past a refusal were removed from `tools/verify/workflow.js` and `tools/verify/recheck-workflow.js`: the browser-impersonating User-Agent, headless Chrome as a countermeasure to JS challenges, the r.jina.ai reader proxy and the screenshot taken when `--dump-dom` got 403. For ordinary verification, only the main session checks the remaining rows in the operator's own Chrome through the Claude in Chrome extension. For hardware-only research, the main Codex session may use the Codex Chrome extension in one tab of the operator's already open Chrome with the operator's permission for that run. Neither Claude nor Codex may complete, click through or wait out a challenge, CAPTCHA or sign-in prompt. Rows the browser cannot show stay unverified. The procedure is in "Pages a site refuses" of the verify-products skill.
- **Background**: in the full re-verification of 2026-12-12, the safety check flagged stage 1 agents that waited out a Cloudflare challenge in headless Chrome and read pages through r.jina.ai, as the prompt then told them to, and the auto-mode classifier denied the reader proxy as Unauthorized Access. The operator decided that rows that cannot be fetched are handled by trying them in the operator's environment through the Chrome extension. On 2026-12-13 the operator authorized the Codex Chrome extension for pages that refused automated access during hardware research and asked for the procedure to be included in the skills.

## Stage 2 of the verification keeps its own fetch ladder

- **Decision** (2026-09-30, rungs amended 2026-12-12): the stage 2 prompt (`tools/verify/recheck-workflow.js`) keeps its ladder — WebFetch, curl, headless Chrome `--dump-dom` for a page that renders its specs with JavaScript, and the Wayback Machine copy of the same official URL when every official site fails, never of a URL whose host refused. It does not take stage 1's screenshot rung. Both stages follow the refusal rule above. The difference between the two stages is not a gap to close.
- **Background**: decided when [#55](https://github.com/semnil/audio-interface-compare-site/pull/55) settled how the output of the reader proxy is treated in stage 1. The reader proxy itself was removed from stage 1 on 2026-12-12 (the decision above).

## The verify prompts launch Chrome directly

- **Decision** (2026-12-12): the headless Chrome steps of `tools/verify/workflow.js` and `tools/verify/recheck-workflow.js` keep launching `/Applications/Google Chrome.app/…` directly. They do not name the browser helper of the operator's machine.
- **Background**: on the operator's Mac a hook stops a shell from launching a browser directly; in the run of 2026-12-12 the agents switched to the local helper (`~/.claude/scripts/browser-process.mjs`) by themselves (the attempts of Lyra 1 and Titan). The operator decided to keep the prompts as they are.

## A data update runs as one cycle with one question

- **Decision** (2026-12-09): a request to update the data as a whole runs the update-data skill. It detects new and discontinued products, verifies the added models only, collects the Measurement Reports links of every model, and asks the operator once for every listing, removal, correction and link of the cycle; after the answer it applies them and opens the pull request, which is merged once its Codex review is closed. The operator's request is the instruction to merge that cycle's pull request ([#106](https://github.com/semnil/audio-interface-compare-site/pull/106)).
- **Alternatives turned down**: deciding the listings, removals and corrections by rules written in the skill with no question, which merges and deploys rows nobody has looked at; applying the items with strong evidence without a question and asking only about the unsure ones.

## The tools write only the first sheet of the workbook

- **Decision** (2026-12-13, [#118](https://github.com/semnil/audio-interface-compare-site/pull/118)): the four tools that write `data/audio_interfaces.xlsx` (`tools/verify/apply-corrections.js`, `tools/update-xlsx.js`, `tools/apply-product-changes.js`, `tools/add-rca-columns.js`) write it through `tools/write-first-sheet.js`. Only the first sheet's part changes, and the shared string table when a new string is written or the number of cells that use it changes; every other part keeps its bytes. Strings that no cell uses any more stay in the shared string table. A write that the file's own tables cannot carry stops without writing.
- **Background**: exceljs's `writeFile` wrote every part of the workbook again. On the file of [#117](https://github.com/semnil/audio-interface-compare-site/pull/117) it changes 12 of the 17 parts and moves the strings of the five hardware sheets into the shared string table (2,060 → 4,355 entries). #117 kept its diff to the first sheet by putting the first sheet of its `--apply` run into main's file with a separate script, and the operator then decided to fix the four tools.
- **Alternatives turned down**: letting exceljs write the whole workbook, which rewrites the hardware sheets, the style table and the shared string table on every data change; adding `jszip`, which exceljs uses, as a dependency of this project, which AGENTS.md limits to exceljs and @napi-rs/canvas; removing the strings that no cell uses from the shared string table, which renumbers the strings after them and so rewrites the second sheet too.

## Row decisions of the catalog audits

The counting rules are in "Cell format conventions" of the verify-products skill. The decisions on particular rows, with the official sources behind them, are in the pull requests that changed the rows:

- [#56](https://github.com/semnil/audio-interface-compare-site/pull/56), [#57](https://github.com/semnil/audio-interface-compare-site/pull/57), [#58](https://github.com/semnil/audio-interface-compare-site/pull/58) (2026-10)
- [#84](https://github.com/semnil/audio-interface-compare-site/pull/84), [#85](https://github.com/semnil/audio-interface-compare-site/pull/85), [#86](https://github.com/semnil/audio-interface-compare-site/pull/86), [#87](https://github.com/semnil/audio-interface-compare-site/pull/87), [#88](https://github.com/semnil/audio-interface-compare-site/pull/88) (2026-11)
- [#107](https://github.com/semnil/audio-interface-compare-site/pull/107), [#112](https://github.com/semnil/audio-interface-compare-site/pull/112), [#117](https://github.com/semnil/audio-interface-compare-site/pull/117) (2026-12)
