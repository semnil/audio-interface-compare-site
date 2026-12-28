# Catalog scope and verification

[日本語](catalog.ja.md)

## What the catalog lists

See [AGENTS.md](../../AGENTS.md) and “Scope” in discover-products. Exclude devices that use USB audio solely for playback. Count jacks as described in “Cell format conventions” in verify-products.

## When a site refuses a request

At either stage stop automated requests to that host for the row and record it as unfetched. Never use an archive of a refused page. Follow “Pages a site refuses” in verify-products. Do not complete a challenge or sign-in prompt. Leave rows that cannot be displayed unverified. Hosts that refused are listed in both workflow scripts, and later runs send them no request (which hosts go on the lists is in “Fetch ladder and the refusal rule” in tools/verify/README.md); other hosts of the same company are fetched as usual.

For a hardware estimate only, [an identified reprint of an earlier manufacturer manual](../hardware-columns.md#earlier-manual-reprints) may establish a recording tap when the original is gone and the current documents omit that detail. Require approval and matching current panel and electrical specifications. Keep the catalog and the refusal rule unchanged.

## Rechecking a row

The stage 2 prompt (`tools/verify/recheck-workflow.js`) keeps its ladder — WebFetch, curl, headless Chrome `--dump-dom` for a page that renders its specs with JavaScript, and the Wayback Machine copy of the same official URL when every official site fails, never of a URL whose host refused. It does not take stage 1's screenshot rung. Both stages follow the refusal rule above. The difference between the two stages is not a gap to close.

The headless Chrome steps of `tools/verify/workflow.js` and `tools/verify/recheck-workflow.js` keep launching `/Applications/Google Chrome.app/…` directly. They do not name the browser helper of the operator's machine.

## Updating the data

Use update-data for a full cycle. Find new and discontinued products and collect measurement links for all models. Verify the added models, any row whose specs the cycle corrects and the rows an earlier cycle left unverified, not the whole catalog. Confirm all listings, removals, corrections and links together before applying them. Follow the review and merge procedure in that skill.

Rows a change writes to the xlsx are verified in the change's worktree after the write and before its pull request is merged; rows a site refused are read in the operator's Chrome. The merge publishes the site, so the values a change writes are verified before they are released, and nothing is verified after the release. A row that cannot be read is named in the pull request instead. The procedure is “Creating proposed corrections and applying them to the xlsx” in verify-products.

## Workbook writes

The four tools that write the first sheet of `data/audio_interfaces.xlsx` (`tools/verify/apply-corrections.js`, `tools/update-xlsx.js`, `tools/apply-product-changes.js`, `tools/add-rca-columns.js`) write it through `tools/write-first-sheet.js`. Only the first sheet's part changes, and the shared string table when a new string is written or the number of cells that use it changes; every other part keeps its bytes. Strings that no cell uses any more stay in the shared string table. A write that the file's own tables cannot carry stops without writing.

When a model with hardware records is removed from the catalog, `tools/remove-hardware-rows.js` removes its rows from the six hardware sheets, because the build stops on a hardware record without a catalog row. Only the parts of the sheets that lose rows change.
