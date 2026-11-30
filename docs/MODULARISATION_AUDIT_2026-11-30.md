# FinSight modularisation audit — 30 November 2026

## Safety boundary
This branch is for modularisation. Do not merge until the application is checked against the current production entry point and all existing assets. No database schema or accounting workflow changes are authorised by this task.

## Source reviewed
- User-supplied `index (1).html`: 2,392,157 characters, 10,688 lines.
- GitHub `main/index.html` blob: 2,392,669 bytes at inspection, so the upload is not verified byte-for-byte identical to the current deployed source.
- The uploaded file ends after external script references and does not contain a closing `</html>` tag. Verify whether this is intentional before replacing anything.

## Existing organisation
- 54 occurrences of opening `<style>` blocks, scattered throughout the document.
- 78 opening `<script>` occurrences; these include tags in embedded markup or strings, so raw counts alone are not a safe extraction algorithm.
- The application already references these external scripts:
  - `finsight-workspace-ui.js?v=20261130-logo-5`
  - `semi-finished.js?v=1`
  - `supplier-price-history.js`
  - `keyword-select-search.js?v=20261129-clean-2`
- Of those, `finsight-workspace-ui.js` was not present in the recursively listed GitHub main tree at audit time. Locate this asset or its deployment source before migration.

## Proposed extraction order
1. Preserve and verify the exact production entry point, CSS order and JavaScript execution order.
2. Extract independent shared styling, without changing selector priority or visuals.
3. Extract shared utilities and component behaviours after mapping global dependencies.
4. Extract Accounting flows in verified batches (Sales, General Journal, Supplier Bills, Banking, Inventory, Reports).
5. Run regression checks for each module, then update references in the entry point on this branch.
6. Compare screenshots and postings in non-production environments before merging.

## Acceptance criteria
- Identical layout, default values, modal behaviour, button behaviour and permission checks.
- No changes to sale payment type names, ledger calculations, postings or data.
- No new code overlays duplicating extracted logic.
- Production `main` remains unchanged until verification and explicit merge.
