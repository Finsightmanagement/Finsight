# Staged modules (not activated)

This branch contains direct extractions of existing inline handlers from the user-supplied HTML. **The current `index.html` has not been edited.** Do not load the staged files as extra scripts alongside the originals: doing so would double-bind listeners and duplicate UI.

| New file | Existing inline source | Behaviour |
| --- | --- | --- |
| `modules/shared/manual-cloud-refresh.js` | `<script id="finsight-manual-cloud-refresh">` | Current-section refresh button |
| `modules/accounting/sales-payment-filter.js` | `<script id="finsight-v15-sales-payment-filter">` | Payment type filter on Sales table |

## Activation procedure
1. Obtain an exact copy of GitHub main's current `index.html` and check it against the uploaded source. Do not assume equality based on filename or size.
2. Replace **each** exact inline script element with a single script reference at its original location, keeping execution order and non-deferred classic script semantics.
3. Do not keep the inline script if its external replacement is active.
4. Verify the browser's network responses for each external module are 200 (not HTML fallback).
5. Test refresh behaviour, Sales payment-type filtering, navigation and cloud reload events. Check for duplicate event handlers.
6. Repeat progressively for the other modules only after these checks pass.

## Validation done
- Both original extracted inline scripts pass `node --check` on the user-uploaded source.
- Both staged files were fetched successfully from GitHub.
- No change to `main`, `index.html`, Supabase SQL, posted journals or accounting rules.

## Pending blockers
- The uploaded HTML is not yet verified to match the current GitHub index blob (the sizes differ).
- The GitHub connector returned empty content when fetching the large `index.html`, preventing a safe exact replacement via its simple file-edit action.
- The referenced `finsight-workspace-ui.js` asset must be located and verified before production migration.
