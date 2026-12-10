# RA: assessment period, capacity 0, Hyspace floor, sign-off history (2 Dec 2026)

> The assessment period was replaced on 3 Dec 2026 by assessment windows:
> see `docs/ra/assessment-windows-2026-12-03/`. The rest of this note still applies.

| | |
|---|---|
| Assessment period | RA configuration > Assessment period (live tab, per module, off by default). Manage says whether it is open; New building and Annual review are disabled with their opening date outside it; Generate annual review is disabled; a Structural change and RAs already started go on |
| Backend | Ship it first: `GET /api/ra/assessment-period`, `GET/PUT /api/admin/ra-config/assessment-period`, `POST …/preview`, `GET /api/ra/assessments/{id}/signoff-history.xlsx` (BE-BCMTOOLS docs/ra-assessment-period.md). An older backend without them: the line and the tab show their error, the rest works |
| On-site capacity | Starts at 0, never sent as null |
| Hyspace floor | A fixed "Lantai" in the field; "Lantai 12" is saved |
| Sign-off history | Sign-off history (Excel) on the report page (moved from the card's header with the SCCA alignment) |
| Risk Assessment Matrix | Was Risk Matrix; the hazard search is on the report page too |
| Sites configuration | Still closed to new tabs |
