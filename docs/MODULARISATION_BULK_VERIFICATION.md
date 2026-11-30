# Bulk FinSight modularisation: staging verification

Branch: `refactor/modular-accounting-20261130`

## Completed (not deployed)
- Original inline script execution order retained by substituting classic external script tags in place.
- 65 additional inline JavaScript blocks extracted to `modules/extracted/`; the earlier 2 handlers are in `modules/shared/` and `modules/accounting/`.
- 46 static CSS blocks extracted to `styles/extracted/`, each link remaining at its corresponding original position.
- Original large embedded branding/logo data remains inline to avoid changing initial display.
- Code/stylesheet files are staged on the development branch; live `main` unchanged.

## Static verification
- 67 external local modules referenced by index are present.
- All 46 extracted stylesheet references are present.
- No remaining inline CSS blocks.
- Only the embedded branding/logo remains as a large inline JavaScript block.
- Inline JavaScript syntax checking of the uploaded source flagged one pre-existing V10 report-export block (source has an unterminated double-quoted string around `sheet+="</table>...`); no business logic was modified as part of extraction.

## Required BEFORE merging
1. Confirm GitHub Pages / hosting serves all nested `modules/extracted` and `styles/extracted` paths. Watch the network console for 404 / MIME errors.
2. Open the development build in a browser and compare screenshots on every page, including mobile. Check CSS cascade/timing and form headers.
3. Test login, navigation, modals, dashboard, Sales, Supplier Bills, General Journal, Banking, Inventory, Reports and POS integration.
4. Validate required standalone asset `finsight-workspace-ui.js`; this external reference was present in the original page but absent from the indexed repository tree during the initial audit.
5. Review and independently fix the legacy V10 report-export syntax error (not part of refactoring).
6. Group/rename the extracted files into business-domain modules with dependency tests after behaviour equivalence is established. Extraction alone is not an architectural rewrite.
7. Do not merge into `main` without passing browser checks and an explicit deployment decision.

No database schema or transaction changes were made.
