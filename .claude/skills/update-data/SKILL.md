---
name: update-data
description: Runs the whole data update of data/audio_interfaces.xlsx as one cycle — detects new and discontinued products, collects the specs of the added models, verifies them, any row whose specs it corrects and the rows an earlier cycle left unverified (not the whole catalog), collects Measurement Reports links for every model, asks the operator once for every decision of the cycle, then applies them, opens the pull request, has it reviewed and merges it. Always use this skill for a request to update the catalog's data as a whole, such as 「データを更新」 (update the data), 「データ更新」 (data update), 「カタログを更新」 (update the catalog), 「製品データを最新にして」 (bring the product data up to date) or 「定期更新を回して」 (run the periodic update). A request for one part only — detecting new products (discover-products), verifying specs (verify-products) or collecting measurement links (collect-measurements) — goes to that skill instead; this skill runs those three as its stages.
---

# Running the data update cycle

One run of this skill is one update cycle, from the official sites to the merged pull request. It chains the three operational skills and adds nothing to their rules: where a stage below says "follow", read that skill's section and keep its rules, prompts and prohibitions.

| Stage | What it does | Rules from |
|---|---|---|
| 1 | Detect new and discontinued products | discover-products steps 0–2c |
| 2 | Collect the specs of the proposed new models and stage them | discover-products steps 4, 4b, 5 |
| 3 | Verify the added models only | verify-products |
| 4 | Collect Measurement Reports links for every model | collect-measurements |
| 5 | Ask the operator once | this skill |
| 6 | Apply, build and test | the three skills |
| 7 | Pull request, review, merge, cleanup | this skill |

Track [browser-only reads, PDF originals and receipts](../verify-products/pdf-archive.md) across all collection and verification stages. Reconcile all stage inventories before closing the cycle. Complete [private records transfer and verification](../verify-products/research-records.md) and authorized download cleanup before removing the worktree, even if there is no public pull request. The approval for the catalog pull request does not cover a private pull request.

## Hardware research in the cycle

For a request limited to existing products' additional hardware fields, use discover-products step 4c and verify-products “Hardware-only verification” only. This does not authorize an update cycle, workbook write, pull request or merge.

A data update cycle does not collect hardware evidence or set assumptions. Reconcile Brand/Model keys across all six hardware sheets for renames and removals. Include the affected records in the operator review at stage 5. At stage 6 check that all other hardware records, links and dates survive the first-sheet writers. A product without hardware records keeps its ordinary page.

## What the trigger authorizes

- The operator's request that starts this skill is the instruction to commit, push, open the pull request of this cycle and merge it once its review is closed (stage 7). It covers this cycle's pull request only; the next cycle needs the operator's request again.
- It does not cover the decisions the skills leave to the operator: which models to list, which to remove, which values to correct and which links to write. Those are asked once, in stage 5, and nothing reaches the committed xlsx before the operator answers.
- Before stage 5 the only write to the xlsx is the staging of the proposed new rows in the cycle's worktree (stage 2), which verification needs (`tools/verify/export-products.js` reads `data/audio_interfaces.xlsx`). It is not committed, and stage 6 rebuilds the xlsx from the committed one.

## Stage 0: Preparing the cycle

1. In the main checkout, confirm that `main` is clean and equal to `origin/main` (`git fetch`, `git status`, `git rev-parse main origin/main`), and that no open pull request changes `data/audio_interfaces.xlsx` (`gh pr list --state open --json number,files`). Stop and report when one of these does not hold.
2. In the main checkout, run `node tools/verify/validate-results.js`. When `missingIds` is not empty, an earlier verification cycle was left unfinished: tell the operator how many rows it is, and finish exactly those ids with verify-products in the worktree of step 3 before stage 3. What they turn up on existing rows goes to section 5 of the review, not into this cycle's corrections.
3. Create the worktree and its branch from `origin/main`: `git worktree add -b data/update-<YYYY-MM-DD> ../aics-update-<YYYY-MM-DD> origin/main`, then `npm ci` in it.
4. Copy the work areas into the worktree with the file times kept (`cp -Rp`): the main checkout's `tools/verify/work/`, `tools/discover/work/` and `tools/measurements/work/`. git tracks no file under `tools/discover/` or `tools/measurements/`, so a new worktree has neither folder: create them first (`mkdir -p tools/discover tools/measurements`), or `cp` fails. The verification results and known holds live only there (verify-products "Running a cycle in a git worktree"), and the candidate review of the previous cycle is in `tools/discover/work/`.
5. Put this cycle's files in `tools/discover/work/cycle-<YYYY-MM-DD>/` and `tools/measurements/work/cycle-<YYYY-MM-DD>/` of the worktree. Every command of the cycle names the worktree (`cd <worktree> && …`, `git -C <worktree>`); the session stays in the main checkout.

## Stage 1: Detecting new and discontinued products

Follow discover-products steps 0, 1, 2, 2b and 2c. Then sort what they found into four lists, written to `cycle-<date>/candidates.json`. Build the file with a script that reads every sweep output and stops on a candidate that is neither proposed nor given a reason for not being proposed, and on a model the previous cycle's `candidate-review.json` deferred that no list holds. Run it again when `new-rows.json` is final (real cases: a model in stock in the maker's own store was in a sweep output and in no list, and 11 deferred models were in no sweep output at all):

- **Proposed for listing**: in scope and with strong evidence of shipping, or `current-no-store` (both as discover-products step 2c defines them)
- **For the operator's decision**: everything else that was found — pro Dante/MADI/AVB/converter/PCIe-class gear, pre-order or announced only, `unknown` status, unsure scope. Specs are not collected for these in this cycle
- **Proposed for removal**: listed models with strong evidence of discontinuation (an official 301/404 or redirect to a successor, a discontinued notice, the official discontinued or EOL list, a distributor's price list or announcement), each with the official URL and the quoted text
- **Watch only**: listed models with weak evidence (sold out, "notify me", missing from one category page). Not proposed; shown so the operator sees them

A model of a brand outside the catalog is proposed for listing on the same terms as any other. When a run finds more such models than it can collect and verify, propose the brands with the strongest evidence, put the others on the decision list with their number, and say so in stage 5.

Brands that could not be fetched stay "unconfirmed" (discover-products Prohibitions) and are listed as such in stage 5.

## Stage 2: Collecting and staging the new rows

In this cycle the two operator steps of discover-products move to stage 5: the listing decision of its step 3 (specs are collected for the models proposed for listing, before the decision) and the consent of its step 5 (the rows are staged in the cycle's worktree only; the committed xlsx changes in stage 6, after the answer).

1. Follow discover-products step 4 for the models proposed for listing, and step 4b for the mixers and other rows with many jacks. Write the rows to `cycle-<date>/new-rows.json`. Leave `Measurement Reports` blank in them: stage 4 collects the links of the new rows with all the others, so that they reach stage 5 as changes.
2. Set `REMOVALS` in `tools/apply-product-changes.js` to empty for the staging (removals are applied in stage 6, and leftovers of an earlier cycle are not reused).
3. Stage the rows: `node tools/apply-product-changes.js tools/discover/work/cycle-<date>/new-rows.json` (dry-run), check that it adds exactly the proposed models, then run it again with `--apply`. Then `npm run build` (the slug collision fail-fast).

Skip stage 2 and stage 3 when no model is proposed for listing.

## Stage 3: Verifying the added models only

1. `node tools/verify/export-products.js`, then take the idx of the staged rows from `tools/verify/work/rows-full.json` by Brand + Model. Those idx are the ids of this stage, whatever `nextIds` holds.
2. Run stage 1 of verify-products with those ids, then `validate-results.js` until none of them is missing (verify-products "Running verification" and "Handling interruptions and failures"; the copy of the workflow script under the main checkout's `tools/discover/work/` is described in "Running a cycle in a git worktree"). Then check the added rows left `failed` because a site refused them in the operator's Chrome (verify-products "Pages a site refuses"); the rows that still cannot be read go to stage 5 as models whose verification failed.
3. Move what an earlier cycle left in `work/rechecks/` to a dated archive folder, run `export-contested.js`, and run stage 2 of verify-products (`recheck-workflow.js`) with the ids of `contested-index.json` that are rows of this cycle. Ids of other rows in that index are leftovers of an earlier cycle: do not recheck them here, and list them in stage 5 as carried over. When no row of this cycle is contested, skip the recheck and step 4.
4. Check the `judgement_required` items whose note says "refused by the site" in the operator's Chrome and update their verdicts (verify-products "Pages a site refuses"), then run `partition-rechecks.js`. `xlsx_correct` is held automatically, as in verify-products; the `page_correct` and `judgement_required` items of the added rows go to stage 5.
5. Fold the jack recount of discover-products step 4b into the same list: a difference the recount found and you confirmed in the quoted manual text is a proposed correction for stage 5.
6. Add the `missing_in_xlsx` items of the added rows to the list too: a figure the official source gives and the staged row leaves blank is a proposed correction, unless a convention of verify-products leaves it out. Read the DR, THD+N and EIN cells of each added row against those conventions once more, because an agent that copies a figure into Notes reports no mismatch (real case: nine rows of one cycle reached the review with a line-input THD+N or a converter dynamic range only in their result file or Notes, or a "digital audio" dynamic range in the wrong column).

## Stage 4: Collecting measurement links for every model

Follow collect-measurements, with every row of `rows-full.json` as a target instead of the default gap-fill (when stages 2 and 3 were skipped, run `node tools/verify/export-products.js` first, so that `rows-full.json` is current):

- Give each agent the current `Measurement Reports` cell of each of its models. It searches for sources that fit the scope and priority of collect-measurements, and keeps the existing links unless it opened one and found it dead or without measurement data (then it says so in `notes`, with what it saw).
- The cell before is the one in `rows-full.json`: the committed cell for an existing row, blank for a new row (stage 2).
- `tools/update-xlsx.js` replaces the whole cell, so a model whose cell changes goes into the result with its complete new list of links, the kept ones included. A model whose cell does not change is left out of the result.
- `tools/update-xlsx.js` skips a model with an empty list of links, so a model whose every link goes is not put in the result: list it in `cycle-<date>/clear-links.json` (product, current cell, reason), which stage 6 blanks with `tools/verify/apply-corrections.js`.
- The dry-run below runs only when `collect-result.json` holds at least one model; the models of `clear-links.json` are not in it, and they go to stage 5 all the same. `tools/update-xlsx.js` stops with `No products found in result JSON` on an empty result.
- Keep the batches few and small enough that the session's WebSearch budget lasts (collect-measurements "Collection"). Write each batch to `tools/measurements/work/cycle-<date>/collect-<batch>.json` and the combined result to `cycle-<date>/collect-result.json`.
- Run `node tools/update-xlsx.js tools/measurements/work/cycle-<date>/collect-result.json` (dry-run) and resolve every `UNMATCHED` entry before stage 5.

## Stage 5: Asking the operator once

Write `tools/discover/work/cycle-<date>/review.md` with one section per kind of decision, in this order, and send it to the operator:

1. **New models to list**: brand / model / category / product URL / main values (I/O, sample rate, price) / the evidence of shipping, and for each row the corrections proposed in stage 3 (column / staged value → proposed value / quoted official text)
2. **Found but not proposed**: brand / model / why it is not proposed / the evidence. An approval here lists the model in the next cycle (recorded in the candidate review); it is not collected in this cycle unless the operator asks for it
3. **Removals**: brand / model / official URL / quoted text, and the number of rows the model has on each hardware sheet. Then the watch-only models, marked as not proposed
4. **Measurement links**: model / before → after / source / `verification` (`direct` or `indirect` with its grounds), the new rows included. Removed links with the reason, and the models of `clear-links.json`
5. **Carried over and unconfirmed**: contested rows of earlier cycles, brands that could not be fetched, models whose verification failed

Then ask one question that waits for the answer, with the choices "apply everything as proposed" and "apply with exceptions". Read exceptions the way verify-products "Running the operator's review" reads feedback (「機種 列: 値」 changes a proposed value, a value equal to the current cell keeps it, 「削除」 or 「生産終了」 adds a removal). When the answer adds work that needs another fetch or verification (a model from section 2 to list now, a new removal without evidence), do that work, add its result to `review.md` and ask again; otherwise do not ask a second time.

## Stage 6: Applying, building and testing

In the worktree:

1. Record the decisions in `tools/discover/work/cycle-<date>/candidate-review.json` (listed / kept out / deferred, with the reason), which step 1 of the next cycle reads. Then update `.claude/skills/discover-products/brand-inventory.json` as "The brand inventory" in discover-products says: the brands checked with their date, and each `kept out` decision in `kept_out` with its date and source. Remove a brand only when this cycle lists one of its models: a brand approved for the next cycle stays, with its `refused_hosts`. Add a brand whose last row this cycle removes.
2. Restore the committed xlsx: `git -C <worktree> restore data/audio_interfaces.xlsx` (it drops the staging of stage 2).
3. Fold the approved corrections of the new rows into `new-rows.json` and drop the rows the operator did not approve. Set `REMOVALS` in `tools/apply-product-changes.js` to the approved removals, each with a comment giving the date, the official source and the quoted reason (as the earlier cycles did). Run `node tools/apply-product-changes.js tools/discover/work/cycle-<date>/new-rows.json` (dry-run), check that it removes and adds exactly the approved models, then run it with `--apply`. When the cycle neither removes nor adds a model, skip this step; when it only removes, pass a file that holds an empty array (`[]`) as the new-rows JSON. Then remove the hardware rows of the removed models that have any: `node tools/remove-hardware-rows.js "<Brand>|<Model>"` (dry-run), check the number of rows of each sheet against the approval, then run it with `--apply`. The build stops on a hardware record without a catalog row.
4. Count the approved link changes again after the answer, as two separate kinds: models whose new list keeps at least one link, and models of `clear-links.json`. Run each tool below only for a kind with at least one approved model (`update-xlsx.js` and `apply-corrections.js` both stop with exit code 1 on an empty input). Run `node tools/update-xlsx.js tools/measurements/work/cycle-<date>/collect-result.json` (dry-run) with the approved links only and without the models removed in step 3 (they would come out as `UNMATCHED`), check the preview against the approval, then run it with `--apply`. Then blank the approved models of `clear-links.json`: run `node tools/verify/export-products.js` for the current idx, write entries `{ idx, brand, model, column: "Measurement Reports", current, proposed: "" }`, and run `node tools/verify/apply-corrections.js <that file>` (dry-run), then with `--apply`.
5. Append the "no change" decisions to `tools/verify/work/known-holds.json` (verify-products "Examining discrepancies and resolving questions").
6. `node tools/verify/export-products.js`. Rows whose values were corrected after their verification lose their result and come back in `nextIds`: when there are any, verify those ids again (stage 1 of verify-products only) and run `validate-results.js`, and check the ones a site refused in the operator's Chrome (verify-products "Pages a site refuses"), so that every row this cycle wrote is verified, or named as unverified, before the merge in stage 7 publishes it. A new high-confidence mismatch on an approved value is reported to the operator before going on; anything else does not stop the cycle. A row that stays unverified is named in the pull request body.
7. `npm run build` and `npm test`, with their exit codes read from the log files (not through a pipe). A failure is fixed or reported; the cycle does not go on with a red test.
8. Read the xlsx of `origin/main` with `git show` and compare its first sheet with the worktree's cell by cell, pairing the rows by Brand and Model as verify-products "Creating proposed corrections and applying them to the xlsx" does: every changed cell is a correction or a link change approved in stage 5, a row only in the worktree is an approved listing, a row only on `origin/main` is an approved removal, and no other cell changed.

## Stage 7: Pull request, review, merge and cleanup

1. Commit in meaning units, with paths named (never `git add -A`), in the style of the earlier data commits (`feat: add N products and remove the discontinued …`, a separate commit for the measurement links, another for `REMOVALS` when it is not part of the first, another for `brand-inventory.json`). The body names the official sources of the removals.
2. Open the pull request with pr-review-loop. It hands the pull request to cross-agent-pr-review. Address verified findings and review the updated head before merging.
3. Merge once the cross-agent review is closed (no open finding left) and the head commit is the one it reviewed: `gh pr merge <number> --merge --auto --match-head-commit <sha>` (it merges when the required checks pass), then confirm with `gh pr view <number> --json state,mergedAt`. A required check that fails is fixed on the branch, and the review of that fix goes through cross-agent-pr-review again before the merge.
4. After the merge, check the run of `build-deploy.yml` that the merge started (`gh run list --workflow build-deploy.yml --branch main --limit 1`) and report its result with the site's URL.
5. Clean up, in this order: run `git pull --ff-only` on `main` in the main checkout, so that it holds the merged xlsx (the worktree's verification results hold for that xlsx; processed against the xlsx from before the merge, `export-products.js` retires the result of every row the cycle changed); bring `tools/verify/work/` back as verify-products "Running a cycle in a git worktree" says; copy the worktree's `tools/discover/work/cycle-<date>/` and `tools/measurements/work/cycle-<date>/` into the main checkout with `cp -Rp`; confirm the [PDF archive](../verify-products/pdf-archive.md#store-and-index-the-pdfs) and [private records checks](../verify-products/research-records.md#verify-independently) cover every stage before removing the catalog worktree and local branch. Preserve affected worktrees on failure and keep pending private changes in their own worktree.

## Report

At the end, report: the models added and removed, the corrected values, the number of models whose measurement links changed, what was carried over or left unconfirmed, the pull request, its merge, and the deploy run. Report the [private archive status](../verify-products/research-records.md#report-the-actual-state) separately.

## Prohibitions

- Do not commit an xlsx that holds anything the operator has not approved in stage 5.
- Do not merge before the cross-agent review is closed, and do not merge a head commit it did not review.
- Do not verify rows other than the added ones, the ones whose specs this cycle corrects (stage 6 step 6) and the ids stage 0 step 2 found unfinished (a full verification is a request for verify-products).
- Do not put the cycle's inputs, results or decisions in /tmp or a scratchpad; their place is the work areas above, which go back to the main checkout in stage 7.
