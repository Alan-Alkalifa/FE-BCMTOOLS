# SCCA Excel template from SCCA configuration: frontend result (10 Dec 2026)

PRD: https://claude.ai/artifact/W2B58mv26ahNn5LXiR6oPH. Base: DEV/ALAN fast-forwarded to origin/DEV-BCMTOOLS f83cd795. Not committed.

- Administration > SCCA configuration > Versions: each version row has **Download template**
  (neutral link button under the version name, icon `i-lucide-file-spreadsheet`, accessible name
  "Download template for V4.2"). It downloads `GET /api/admin/scca-config/versions/{code}/template.xlsx`
  with the server's file name (`SCCA_Template_<version>[_DRAFT]_<YYYYMMDD>.xlsx`), shows a loading
  state on that row, and an inline `role="alert"` error above the table if refused.
- `sccaConfigApi.downloadTemplate(code)` (uses `downloadNamed`).
- Activity labels: `config_template_downloaded` → "Excel template downloaded".
- The card text says a draft's template is marked DRAFT and can't be uploaded.

Checks: eslint (changed files) and `nuxt typecheck` clean; `e2e/ui/scca-config.spec.ts` 13/13
(2 new: both rows download with the right file names; a refused download shows the alert).
Screens checked at 1440 and 390 px.
