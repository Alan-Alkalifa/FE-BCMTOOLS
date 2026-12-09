# SCCA Manage and Monitoring refresh — plan (8 Dec 2026)

PRD: "SCCA Manage and Monitoring refresh" (Claude doc, agreed 8 Dec 2026). Frontend part.

1. **Status badges**: Need revision (red) and In revision (amber) from the API's
   `revision_state`; never both (`sccaRevisionState`, `sccaStatusKey`).
2. **Monitoring filters**: "Any status" with grouped options (Draft, In approval, In renewal,
   Final); Category from the active configuration (`org-values.categories`); Directorate, Sub
   directorate, Division and Department stay; columns Directorate, Sub directorate, Department.
3. **Overview**: four panels (Draft, In approval, Renewal, Final), 4 per row on desktop, 2 on
   tablet, 1 on phone; equal-width compact cards; Need revision and Overdue red, In revision,
   Escalated and Due in 30 days amber, the rest neutral. Charts stay below.
4. **Interdependencies**: SCCA REF. NO. and FINAL DATE columns, fixed minimum widths, headers on
   one line at 1440 px; "needs a workaround" under the Workaround field (amber while empty);
   other automatic gaps in the Gaps column. Report page shows the same labels.
5. **Gaps**: one shared `SccaGapList` (warning icon, one line each) for Interdependencies,
   Recovery fields and the gap check. Recovery: each gap under its field; the alert counts them.
   The gap check shows "Save to update" while the open tab has unsaved changes.
6. **DR**: wording with the cause, under Final DR capacity / RTO; placeholders refused inline and
   in the submit check list.
7. **Planned go-live removed** from the Application tab, the submit check list and the types.
