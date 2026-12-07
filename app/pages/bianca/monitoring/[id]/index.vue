<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import type {
  BiaDetailSection,
  BiaFunctionItem,
} from "~/composables/useBiaWorkflow";
import type { BiancaGapTab } from "~/components/bianca/BiancaGapSummary.vue";

definePageMeta({ permission: "bianca.access" });

const route = useRoute();
const router = useRouter();
const id = computed(() => Number(route.params.id) || 1);
const { data: detail, status, error, refresh } = useBiaAssessmentDetail(id);
const showSkeleton = useDelayedLoading(
  () => status.value === "pending" && !detail.value,
);

const depsFilter = ref<"all" | "issues">("all");
const activeGapRow = ref<string | null>(null);
const activeGapCell = ref<string | null>(null);
let activeGapTimer: ReturnType<typeof setTimeout> | null = null;

function gapKey(...parts: Array<string | number | null | undefined>) {
  return parts
    .map((part) =>
      String(part ?? "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, ""),
    )
    .filter(Boolean)
    .join("-");
}

function isGapTargetActive(key: string) {
  return activeGapRow.value === key || activeGapCell.value === key;
}

function resolveGapTargets(
  gapTab: BiancaGapTab,
  message: string,
): {
  rowTarget: string | null;
  cellTarget: string | null;
  fallbackTarget: string | null;
} {
  if (gapTab === "details") {
    return {
      rowTarget: "details-ra",
      cellTarget: null,
      fallbackTarget: "details-ra",
    };
  }

  const fnMatch = message.match(/^Function\s+(\d+)\s*\(/);
  const seq = fnMatch ? Number(fnMatch[1]) : null;

  if (gapTab === "impact" && seq !== null) {
    return {
      rowTarget: gapKey("impact-fn", seq),
      cellTarget: null,
      fallbackTarget: gapKey("impact-fn", seq),
    };
  }

  if (gapTab === "dependencies") {
    if (/Part 2a RTO justification is missing/i.test(message)) {
      return {
        rowTarget: "dep-rto-note",
        cellTarget: null,
        fallbackTarget: "dep-rto-note",
      };
    }
    if (seq !== null) {
      const fn = detail.value?.functions.find((item) => item.seq_no === seq);
      const fallbackTarget = gapKey("dep-fn", seq);
      const prefix = fn ? `Function ${seq} (${fn.name}) > ` : null;
      const rest =
        prefix && message.startsWith(prefix)
          ? message.slice(prefix.length)
          : (message.match(/\)\s*>\s*(.+)$/)?.[1] ?? "");
      const colonIdx = rest.indexOf(": ");
      const targetLabel = (
        colonIdx >= 0 ? rest.slice(0, colonIdx) : rest
      ).trim();
      const nonItMatch = targetLabel.match(
        /^(Upstream|Downstream)\s*\((.+)\)$/i,
      );
      if (nonItMatch) {
        const direction = nonItMatch[1]!.toLowerCase();
        const partyName = nonItMatch[2]!;
        const rowTarget = gapKey("dep-nonit", seq, direction, partyName);
        return { rowTarget, cellTarget: null, fallbackTarget };
      }
      if (targetLabel) {
        return {
          rowTarget: gapKey("dep-it", seq, targetLabel),
          cellTarget: null,
          fallbackTarget,
        };
      }
      return { rowTarget: fallbackTarget, cellTarget: null, fallbackTarget };
    }
  }

  if (gapTab === "recovery" && seq !== null) {
    const rowTarget = gapKey("recovery-fn", seq);
    let cellTarget: string | null = null;
    if (/seat shortage/i.test(message))
      cellTarget = gapKey("recovery-cell", seq, "seats");
    else if (/Alternate site strategy/i.test(message))
      cellTarget = gapKey("recovery-cell", seq, "altsite");
    else if (/vital record/i.test(message))
      cellTarget = gapKey("recovery-cell", seq, "vital");
    else if (/recovery staff/i.test(message))
      cellTarget = gapKey("recovery-cell", seq, "staff");
    return { rowTarget, cellTarget, fallbackTarget: rowTarget };
  }

  return { rowTarget: null, cellTarget: null, fallbackTarget: null };
}

async function jumpToGap(payload: { tab: BiancaGapTab; message: string }) {
  if (payload.tab === "dependencies") {
    depsFilter.value = "all";
  }
  const targetTab: DetailTab = payload.tab === "details" ? "ra" : "functions";
  const targetPart: FunctionPartTab | undefined =
    payload.tab === "details" ? undefined : payload.tab;
  if (
    tab.value !== targetTab ||
    (targetTab === "functions" && functionPart.value !== targetPart)
  ) {
    const nextQuery: Record<string, string | string[] | null | undefined> = {
      ...route.query,
      tab: targetTab,
      part:
        targetTab === "functions" && targetPart && targetPart !== "impact"
          ? targetPart
          : undefined,
    };
    await router.replace({ query: nextQuery });
  }

  activeGapRow.value = null;
  activeGapCell.value = null;
  if (activeGapTimer) {
    clearTimeout(activeGapTimer);
    activeGapTimer = null;
  }

  await nextTick();
  await new Promise((resolve) =>
    requestAnimationFrame(() => resolve(undefined)),
  );

  const resolved = resolveGapTargets(payload.tab, payload.message);
  const candidates = [
    resolved.cellTarget,
    resolved.rowTarget,
    resolved.fallbackTarget,
  ].filter(Boolean) as string[];
  let matchedKey: string | null = null;
  for (const key of candidates) {
    const el = document.querySelector(
      `[data-gap-target="${key}"], .gap-target-${key}`,
    ) as HTMLElement | null;
    if (el && el.getClientRects().length > 0) {
      matchedKey = key;
      el.scrollIntoView({
        behavior: "smooth",
        block: "center",
        inline: "center",
      });
      break;
    }
  }

  activeGapRow.value =
    resolved.rowTarget &&
    (matchedKey === resolved.rowTarget || matchedKey === resolved.cellTarget)
      ? resolved.rowTarget
      : resolved.fallbackTarget;
  activeGapCell.value = resolved.cellTarget;

  activeGapTimer = setTimeout(() => {
    activeGapRow.value = null;
    activeGapCell.value = null;
    activeGapTimer = null;
  }, 3100);
}

onBeforeUnmount(() => {
  if (activeGapTimer) {
    clearTimeout(activeGapTimer);
    activeGapTimer = null;
  }
});

function plural(count: number, one: string, many = `${one}s`) {
  return `${formatNumber(count, 0)} ${count === 1 ? one : many}`;
}

function isWfhStrategy(fn: BiaFunctionItem) {
  if (typeof fn.is_wfh === "boolean") return fn.is_wfh;
  const code = (
    fn.alt_site_strategy_code ||
    fn.alt_site_strategy ||
    ""
  ).toLowerCase();
  return code.includes("work from home") || code.includes("wfh");
}

function altSiteOffRecommendation(fn: BiaFunctionItem) {
  const recommended =
    detail.value?.impact_reference?.alternate_site_by_category?.[fn.category];
  const chosenLabel = fn.alt_site_strategy;
  const chosenCode = fn.alt_site_strategy_code;
  if (
    !recommended?.length ||
    (!chosenLabel && !chosenCode) ||
    chosenLabel === "—"
  )
    return null;
  const matches =
    recommended.includes(chosenLabel) ||
    (chosenCode ? recommended.includes(chosenCode) : false);
  return matches ? null : recommended.join(" / ");
}

function fnHasDepIssue(fn: BiaFunctionItem) {
  return (
    fn.it_dependencies.some(
      (d) =>
        d.daat_negative ||
        d.daat.startsWith("-") ||
        d.rto_reaches_mtd ||
        (d.workaround_gap_required && !d.critical_gap),
    ) ||
    fn.non_it_dependencies.some((nd) => Boolean(nd.alignment_warnings?.length))
  );
}

function itDependencySections(fn: BiaFunctionItem) {
  return [
    {
      key: "listed",
      title: "Listed IT application systems (Part 2a)",
      empty: "No listed IT application dependency (NA).",
      rows: fn.it_dependencies.filter((d) => !d.is_other),
    },
    {
      key: "others",
      title: "Others — IT application systems (Part 2a)",
      empty: "No other IT application dependency (NA).",
      rows: fn.it_dependencies.filter((d) => d.is_other),
    },
  ];
}

function nonItDependencySections(fn: BiaFunctionItem) {
  return [
    {
      key: "upstream",
      title: "Upstream dependencies (Part 2b)",
      empty: "No upstream dependency (NA).",
      rows: fn.non_it_dependencies.filter((nd) => nd.direction === "Upstream"),
    },
    {
      key: "downstream",
      title: "Downstream dependencies (Part 2b)",
      empty: "No downstream dependency (NA).",
      rows: fn.non_it_dependencies.filter(
        (nd) => nd.direction === "Downstream",
      ),
    },
  ];
}

const displayedDepFunctions = computed(() => {
  const fns = detail.value?.functions ?? [];
  if (depsFilter.value === "issues") return fns.filter(fnHasDepIssue);
  return fns;
});

const hasPart1Notes = computed(() =>
  Boolean(
    detail.value?.notes?.loss_formula ||
    detail.value?.notes?.justification_regulatory ||
    detail.value?.notes?.justification_customer,
  ),
);

type DetailTab = "sign" | "ra" | "functions" | "appendix" | "approval";
const FUNCTION_PARTS = [
  "impact",
  "dependencies",
  "recovery",
  "timings",
] as const;
type FunctionPartTab = (typeof FUNCTION_PARTS)[number];

function normalizeTabParam(raw: unknown): DetailTab {
  const val = String(raw || "");
  if (val === "details" || val === "sign") return "sign";
  if (val === "ra") return "ra";
  if (val === "functions" || FUNCTION_PARTS.includes(val as FunctionPartTab))
    return "functions";
  if (val === "appendix") return "appendix";
  if (val === "approval" || val === "signoff") return "approval";
  return "sign";
}

function normalizePartParam(
  tabRaw: unknown,
  partRaw: unknown,
): FunctionPartTab {
  if (FUNCTION_PARTS.includes(partRaw as FunctionPartTab))
    return partRaw as FunctionPartTab;
  if (FUNCTION_PARTS.includes(tabRaw as FunctionPartTab))
    return tabRaw as FunctionPartTab;
  return "impact";
}

const tab = computed<DetailTab>({
  get: () => normalizeTabParam(route.query.tab),
  set: (value) =>
    router.replace({
      query: {
        ...route.query,
        tab: value === "sign" ? undefined : value,
        part: value === "functions" ? route.query.part : undefined,
      },
    }),
});

const functionPart = computed<FunctionPartTab>({
  get: () => normalizePartParam(route.query.tab, route.query.part),
  set: (value) =>
    router.replace({
      query: {
        ...route.query,
        tab: "functions",
        part: value === "impact" ? undefined : value,
      },
    }),
});

function openFunctionPart(part: FunctionPartTab) {
  functionPart.value = part;
}

const signPart = ref<"details" | "history">("details");
const signActivityCount = ref<number | null>(null);
watch(id, () => {
  signPart.value = "details";
  signActivityCount.value = null;
});

const DEFAULT_IMPACT_PERIODS = [
  "4 Hours",
  "Day 1",
  "Day 2",
  "Day 3",
  "Week 1",
  "Week 2",
  "Week 3",
  "Week 4",
];
const impactPeriods = computed(() =>
  detail.value?.periods?.length ? detail.value.periods : DEFAULT_IMPACT_PERIODS,
);
const peakPeriodLabel = computed(
  () =>
    detail.value?.loss_totals?.peak_period ||
    impactPeriods.value[impactPeriods.value.length - 1] ||
    "Peak",
);
const scoreRangeLabel = computed(() => {
  const scores = detail.value?.impact_reference?.scores;
  if (scores?.length) {
    return `${Math.min(...scores)}–${Math.max(...scores)}`;
  }
  return "1–3";
});

const impactColumns = computed<TableColumn<BiaFunctionItem>[]>(() => [
  { accessorKey: "seq_no", header: "No" },
  { accessorKey: "name", header: "Business function" },
  { accessorKey: "suggested_mtd", header: "Suggested MTD" },
  { accessorKey: "expected_mtd", header: "Expected MTD" },
  { accessorKey: "category", header: "Category" },
  {
    id: "peak_loss",
    header: `Peak loss (${peakPeriodLabel.value})`,
    meta: { class: { th: "text-right", td: "text-right tabular-nums" } },
  },
  { id: "scores", header: "Max Reg (A) / Cust (B)" },
]);

const impactTableMeta = computed(() => ({
  class: {
    tr: (row: { original: BiaFunctionItem }) => {
      const target = gapKey("impact-fn", row.original.seq_no);
      return [
        `gap-target-${target}`,
        activeGapRow.value === target ? "gap-flash-row" : "",
      ]
        .filter(Boolean)
        .join(" ");
    },
  },
}));

const exporter = useBiancaExport();
const sectionExporter = useBiancaDownload();
const activeExportSection = ref<BiaDetailSection | null>(null);
const appendixPicked = ref<number[]>([]);
const allAppendixPicked = computed(
  () =>
    (detail.value?.functions.length ?? 0) > 0 &&
    appendixPicked.value.length === detail.value?.functions.length,
);

watch(id, () => {
  appendixPicked.value = [];
});

function toggleAppendixPick(seqNo: number, on: boolean) {
  appendixPicked.value = on
    ? [...new Set([...appendixPicked.value, seqNo])].sort((a, b) => a - b)
    : appendixPicked.value.filter((item) => item !== seqNo);
}

function toggleAllAppendix(on: boolean) {
  appendixPicked.value = on
    ? (detail.value?.functions.map((fn) => fn.seq_no) ?? [])
    : [];
}

async function exportAppendixFunctions(seqNos?: number[]) {
  if (!detail.value) return;
  await exporter.run(detail.value.id, seqNos);
}

async function exportDetailSection(section: BiaDetailSection) {
  if (!detail.value) return;
  activeExportSection.value = section;
  try {
    const url = biaDetailSectionExportUrl(
      detail.value.id,
      section,
      section === "dependencies" && depsFilter.value === "issues",
    );
    const safeRef = (detail.value.ref_no || `BIA-${detail.value.id}`).replace(
      /[^A-Za-z0-9._-]+/g,
      "-",
    );
    const fallback =
      section === "all"
        ? `${safeRef}-monitoring-all-sections.xlsx`
        : `${safeRef}-monitoring-${section}.xlsx`;
    await sectionExporter.download(url, fallback, "Excel file downloaded");
  } finally {
    activeExportSection.value = null;
  }
}

const appendixColumns: TableColumn<BiaFunctionItem>[] = [
  { id: "select", header: "", meta: { class: { th: "w-10", td: "w-10" } } },
  {
    accessorKey: "seq_no",
    header: "No",
    meta: { class: { th: "w-12", td: "w-12 tabular-nums text-muted" } },
  },
  { accessorKey: "name", header: "Business function" },
  { accessorKey: "category", header: "Business function category" },
  { accessorKey: "expected_mtd", header: "Expected MTD" },
  {
    id: "actions",
    header: "",
    meta: { class: { th: "w-28 text-right", td: "w-28 text-right" } },
  },
];

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const timingColumns: TableColumn<BiaFunctionItem>[] = [
  { accessorKey: "seq_no", header: "No" },
  { accessorKey: "name", header: "Business function" },
  { accessorKey: "category", header: "Category" },
  { accessorKey: "description", header: "Brief description" },
  { accessorKey: "frequency", header: "Frequency" },
  { accessorKey: "critical_timing", header: "Critical timing" },
  { accessorKey: "critical_activity", header: "Activity performed" },
];

const COMMENT_TAB_LABELS: Record<string, string> = {
  sign: "Sign off page",
  ra: "RA questionnaire",
  functions: "Business functions",
  appendix: "Appendix",
  approval: "Approval template",
};

function commentTabLabel(key: string) {
  return COMMENT_TAB_LABELS[key] || key;
}

const signoffStatus = defineStatusScale<"approved" | "pending" | "rejected">({
  approved: {
    label: "Approved",
    color: "success",
    icon: "i-lucide-circle-check",
  },
  pending: { label: "Waiting", color: "warning", icon: "i-lucide-hourglass" },
  rejected: { label: "Returned", color: "error", icon: "i-lucide-undo-2" },
});

function scoreTone(score: number | null | undefined) {
  const alertScore = detail.value?.impact_reference?.score_alert ?? 3;
  const scores = detail.value?.impact_reference?.scores;
  const minScore = scores?.length ? Math.min(...scores) : 1;
  if ((score ?? 0) >= alertScore) return "font-semibold text-error";
  if ((score ?? 0) > minScore) return "font-medium text-warning";
  return "text-muted";
}

function lossTone(amount: number | null | undefined) {
  const alertIdr = detail.value?.impact_reference?.loss_alert_idr;
  if (alertIdr != null && (amount ?? 0) > alertIdr)
    return "font-semibold text-error";
  return "";
}

function lossCellTitle(amount: number | null | undefined) {
  const alertIdr = detail.value?.impact_reference?.loss_alert_idr;
  if (alertIdr != null && (amount ?? 0) > alertIdr) {
    return `Exceeds financial loss alert (> ${formatCurrency(alertIdr)}) — triggers Suggested MTD`;
  }
  return undefined;
}

function impactScoreTitle(
  kind: "regulatory" | "customer",
  score: number | null | undefined,
) {
  const row = detail.value?.impact_reference?.impact_matrix?.find(
    (m) => m.score === score,
  );
  if (!row) return undefined;
  return `Score ${row.score}: ${kind === "regulatory" ? row.regulatory : row.customer}`;
}

function triggerSummary(fn: BiaFunctionItem) {
  const triggers = fn.suggested_triggers ?? [];
  if (!triggers.length) {
    return fn.computed_suggested_mtd
      ? `No threshold met · fallback: ${fn.computed_suggested_mtd}`
      : null;
  }
  const alertIdr = detail.value?.impact_reference?.loss_alert_idr;
  const alertScore = detail.value?.impact_reference?.score_alert ?? 3;
  const labels = triggers.map((t) => {
    if (t === "loss")
      return alertIdr != null ? `Loss > ${formatCurrency(alertIdr)}` : "Loss";
    if (t === "regulatory") return `Regulatory ≥ ${alertScore}`;
    return `Customer ≥ ${alertScore}`;
  });
  return `Triggered at ${fn.suggested_trigger_period || fn.computed_suggested_mtd} (${labels.join(", ")})`;
}

function isTriggerPeriod(
  fn: BiaFunctionItem,
  idx: number,
  kind: "loss" | "regulatory" | "customer",
) {
  return (
    Boolean(fn.suggested_triggers?.includes(kind)) &&
    fn.suggested_trigger_index === idx
  );
}

const detailSummary = computed(() => {
  const fns = detail.value?.functions ?? [];
  let itGapCount = 0;
  let rtoReachesMtdCount = 0;
  let missingCriticalGapNote = 0;
  let unalignedNonItCount = 0;
  let seatGap = 0;
  let missingVitalCritical = 0;
  let staffAnomalyCount = 0;
  let altSiteMismatchCount = 0;
  let mtdExceedCount = 0;
  let suggestedMismatchCount = 0;
  let critical = 0;
  let important = 0;
  let others = 0;

  for (const fn of fns) {
    if (fn.category === "Business Critical") critical += 1;
    else if (fn.category === "Important") important += 1;
    else others += 1;

    if (fn.expected_within_suggested === false) mtdExceedCount += 1;
    if (fn.suggested_mtd_matches === false) suggestedMismatchCount += 1;

    for (const dep of fn.it_dependencies) {
      if (dep.daat_negative || dep.daat.startsWith("-")) itGapCount += 1;
      if (dep.rto_reaches_mtd) rtoReachesMtdCount += 1;
      if (dep.workaround_gap_required && !dep.critical_gap)
        missingCriticalGapNote += 1;
    }
    for (const ndep of fn.non_it_dependencies) {
      if (ndep.alignment_warnings?.length) unalignedNonItCount += 1;
    }
    if (!isWfhStrategy(fn) && fn.bcp_seats_current < fn.bcp_seats_required) {
      seatGap += fn.bcp_seats_required - fn.bcp_seats_current;
    }
    if (
      fn.category === "Business Critical" &&
      (!fn.vital_record ||
        fn.vital_record === "—" ||
        !fn.vital_record_location ||
        fn.vital_record_location === "—")
    ) {
      missingVitalCritical += 1;
    }
    if (fn.required_staff > fn.total_staff && fn.total_staff > 0) {
      staffAnomalyCount += 1;
    }
    if (altSiteOffRecommendation(fn)) {
      altSiteMismatchCount += 1;
    }
  }

  const ra = detail.value?.ra_questionnaire;
  const notes = detail.value?.notes;
  const missingRaJustification = Boolean(
    ra?.ra_justification_required && !notes?.ra_justification,
  );
  const missingRtoJustification = Boolean(
    rtoReachesMtdCount > 0 && !notes?.justification_rto,
  );
  const missingDepJustification = Boolean(
    fns.some((fn) =>
      fn.non_it_dependencies.some((ndep) =>
        Boolean(
          ndep.alignment_warnings?.length &&
          !ndep.justification &&
          !notes?.justification_dependency,
        ),
      ),
    ),
  );

  return {
    fnCount: fns.length,
    critical,
    important,
    others,
    itGapCount,
    rtoReachesMtdCount,
    missingCriticalGapNote,
    unalignedNonItCount,
    seatGap,
    missingVitalCritical,
    staffAnomalyCount,
    altSiteMismatchCount,
    mtdExceedCount,
    suggestedMismatchCount,
    missingRaJustification,
    missingRtoJustification,
    missingDepJustification,
  };
});

const tabAlertCounts = computed(() => {
  const g = detail.value?.gaps;
  const impact = g?.impact?.length ?? 0;
  const dependencies = g?.dependencies?.length ?? 0;
  const recovery = g?.recovery?.length ?? 0;
  return {
    sign: 0,
    ra: g?.details?.length ?? 0,
    functions: impact + dependencies + recovery,
    impact,
    dependencies,
    recovery,
    timings: 0,
    appendix: 0,
    approval: 0,
  };
});

const tabs = computed(() => [
  {
    label: "Sign off page",
    value: "sign",
    icon: "i-lucide-signature",
    slot: "sign" as const,
  },
  {
    label: "RA questionnaire",
    value: "ra",
    icon: "i-lucide-clipboard-list",
    slot: "ra" as const,
    badge: tabAlertCounts.value.ra || undefined,
  },
  {
    label: "Business functions",
    value: "functions",
    icon: "i-lucide-workflow",
    slot: "functions" as const,
    badge: tabAlertCounts.value.functions || undefined,
  },
  {
    label: "Appendix",
    value: "appendix",
    icon: "i-lucide-table-2",
    slot: "appendix" as const,
  },
  {
    label: "Approval template",
    value: "approval",
    icon: "i-lucide-badge-check",
    slot: "approval" as const,
  },
]);

const functionParts = computed<
  Array<{ value: FunctionPartTab; label: string; icon: string; badge?: number }>
>(() => [
  {
    value: "impact",
    label: "Part 1 · Impact assessment",
    icon: "i-lucide-chart-column",
    badge: tabAlertCounts.value.impact || undefined,
  },
  {
    value: "dependencies",
    label: "Part 2 · IT & non-IT dependencies",
    icon: "i-lucide-network",
    badge: tabAlertCounts.value.dependencies || undefined,
  },
  {
    value: "recovery",
    label: "Part 3 · Recovery strategies",
    icon: "i-lucide-life-buoy",
    badge: tabAlertCounts.value.recovery || undefined,
  },
  {
    value: "timings",
    label: "Part 4 · Critical timings",
    icon: "i-lucide-calendar",
  },
]);

const lossPeriodTotals = computed(() =>
  impactPeriods.value.map((_, idx) =>
    (detail.value?.functions ?? []).reduce(
      (sum, fn) => sum + (fn.losses?.[idx] ?? 0),
      0,
    ),
  ),
);

const origin = computed(() =>
  typeof route.query.from === "string" ? route.query.from : undefined,
);

const backNavigation = computed(() => {
  const dir = detail.value?.group.directorate;
  const hasDir = Boolean(dir && dir !== "—");
  switch (origin.value) {
    case "assessments":
      return {
        label: "Back to All BIA",
        to: "/bianca/monitoring?tab=register&view=assessments",
        middleCrumb: {
          label: "All BIA",
          to: "/bianca/monitoring?tab=register&view=assessments",
        },
      };
    case "flat":
      return {
        label: "Back to All groups",
        to: "/bianca/monitoring?tab=register&view=flat",
        middleCrumb: {
          label: "All groups",
          to: "/bianca/monitoring?tab=register&view=flat",
        },
      };
    case "renewals":
      return {
        label: "Back to Renewals",
        to: "/bianca/monitoring?tab=renewals",
        middleCrumb: {
          label: "Renewals",
          to: "/bianca/monitoring?tab=renewals",
        },
      };
    case "bottlenecks":
      return {
        label: "Back to Approval",
        to: "/bianca/monitoring?tab=bottlenecks",
        middleCrumb: {
          label: "Approval",
          to: "/bianca/monitoring?tab=bottlenecks",
        },
      };
    case "directorate":
      return {
        label: hasDir ? "Back to directorate" : "Back to monitoring",
        to: hasDir
          ? `/bianca/monitoring/directorate?name=${encodeURIComponent(dir!)}`
          : "/bianca/monitoring",
        middleCrumb: hasDir
          ? {
              label: dir!,
              to: `/bianca/monitoring/directorate?name=${encodeURIComponent(dir!)}`,
            }
          : null,
      };
    default:
      return {
        label: "Back to monitoring",
        to: "/bianca/monitoring",
        middleCrumb: hasDir
          ? {
              label: dir!,
              to: `/bianca/monitoring/directorate?name=${encodeURIComponent(dir!)}`,
            }
          : null,
      };
  }
});

const pageCrumbs = computed(() => [
  { label: "BIANCA" },
  { label: "Monitoring", to: "/bianca/monitoring" },
  ...(backNavigation.value.middleCrumb
    ? [backNavigation.value.middleCrumb]
    : []),
  ...(detail.value ? [{ label: detail.value.ref_no }] : []),
]);

const statusGroupTooltip = computed(() => {
  const current = detail.value;
  if (!current) return "";
  const group = current.status_group;
  if (group === "final" || current.status === "approved") {
    return current.approved_at
      ? `All sign-off steps are complete and this BIA was finalised on ${formatDate(current.approved_at)}.`
      : "All sign-off steps are complete and this BIA is finalised.";
  }
  if (group === "in_approval" || current.status === "in_signoff") {
    return current.current_step_title
      ? `Submitted for approval; currently awaiting sign-off at ${current.current_step_title}.`
      : "Submitted and currently awaiting sign-off in the approval workflow.";
  }
  if (group === "in_renewal") {
    return "Annual renewal BIA is currently in progress.";
  }
  if (
    current.is_returned ||
    current.revision_state === "need_revision" ||
    current.revision_state === "in_revision"
  ) {
    return "Returned by an approver for revision before resubmission.";
  }
  return "Draft assessment that has not been submitted for approval yet.";
});

const statusDetailTooltip = computed(() => {
  const current = detail.value;
  if (!current?.status_detail_label) return "";
  const due = current.renewal_date ? formatDate(current.renewal_date) : null;
  switch (current.status_detail) {
    case "full_approved":
      return due
        ? `Fully approved and valid until the next annual renewal on ${due}.`
        : "Fully approved and currently valid.";
    case "due_30":
    case "due_60":
    case "due_90":
      return due
        ? `Annual renewal is ${current.status_detail_label.toLowerCase()} (due ${due}).`
        : `Annual renewal is ${current.status_detail_label.toLowerCase()}.`;
    case "overdue":
      return due
        ? `Annual renewal is overdue (was due on ${due}).`
        : "Annual renewal is overdue.";
    case "expired":
      return "Superseded by a newer BIA or past its validity period.";
    case "cancelled":
      return "This BIA assessment was cancelled.";
    case "waiting_approval":
      return current.current_step_title
        ? `Waiting for approval sign-off from ${current.current_step_title}.`
        : "Waiting for approval sign-off.";
    case "escalated":
      return "Approval wait time has exceeded the escalation threshold.";
    case "need_revision":
    case "in_revision":
      return "Returned by an approver; needs updates and resubmission.";
    case "waiting_submission":
    case "not_started":
      return "Draft has not been submitted for sign-off yet.";
    default:
      return `Current lifecycle status: ${current.status_detail_label}.`;
  }
});

const highestCategoryTooltip = computed(() => {
  const current = detail.value;
  if (!current?.highest_category) return "";
  const mtdText = current.shortest_mtd
    ? ` (shortest Expected MTD: ${current.shortest_mtd})`
    : "";
  switch (current.highest_category) {
    case "Business Critical":
      return `Highest criticality across all business functions: Business Critical${mtdText}.`;
    case "Important":
      return `Highest criticality across all business functions: Important${mtdText}.`;
    default:
      return `Highest criticality across all business functions: ${current.highest_category}${mtdText}.`;
  }
});
</script>

<template>
  <SkeletonCard v-if="showSkeleton" fields :lines="8" />

  <UAlert
    v-else-if="error || !detail"
    color="error"
    variant="subtle"
    icon="i-lucide-circle-alert"
    title="Could not load BIA"
    :description="error ? apiErrorMessage(error) : 'BIA assessment not found.'"
  >
    <template #actions>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-left"
        label="Back to monitoring"
        to="/bianca/monitoring"
      />
      <UButton
        color="neutral"
        variant="outline"
        label="Try again"
        @click="refresh()"
      />
    </template>
  </UAlert>

  <AppPage
    v-else
    :title="`${detail.group.name} (${detail.ref_no})`"
    icon="i-lucide-chart-column"
    :description="`${detail.group.directorate} › ${detail.group.sub_directorate} · Assessment date ${formatDate(detail.assessment_date)}`"
    :crumbs="pageCrumbs"
  >
    <template #actions>
      <UButton
        :to="`/bianca/report/${detail.id}`"
        color="neutral"
        variant="outline"
        size="xs"
        icon="i-lucide-file-text"
        label="View report / PDF"
      />
      <UButton
        v-if="detail.can_edit"
        :to="biaPath('manage', detail.id)"
        color="neutral"
        variant="outline"
        size="xs"
        icon="i-lucide-file-pen"
        label="Edit draft in Manage"
      />
      <UButton
        :to="backNavigation.to"
        color="neutral"
        variant="outline"
        size="xs"
        icon="i-lucide-arrow-left"
        :label="backNavigation.label"
      />
    </template>

    <div class="mb-6 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <UTooltip
            v-if="detail.config_version"
            :text="`BIA impact thresholds, category rules, and guide version (${detail.config_version}) applied to this assessment.`"
          >
            <span class="inline-flex">
              <UBadge color="neutral" variant="subtle">
                Config {{ detail.config_version }}
              </UBadge>
            </span>
          </UTooltip>
          <UTooltip
            v-if="detail.renewal_of"
            :text="`Annual renewal of ${detail.renewal_of.ref_no}. Click to open the previous assessment.`"
          >
            <UButton
              :to="`/bianca/monitoring/${detail.renewal_of.id}`"
              color="neutral"
              variant="subtle"
              size="sm"
              icon="i-lucide-history"
              :label="`Renewing ${detail.renewal_of.ref_no}`"
            />
          </UTooltip>
          <UTooltip :text="statusGroupTooltip">
            <span class="inline-flex">
              <StatusBadge
                v-if="detail.status_group"
                :scale="biaStatusGroup"
                :value="detail.status_group"
              />
              <StatusBadge
                v-else
                :scale="biaStatus"
                :value="biaStatusKey(detail)"
              />
            </span>
          </UTooltip>
          <UTooltip
            v-if="detail.status_detail_label"
            :text="statusDetailTooltip"
          >
            <span class="inline-flex">
              <UBadge
                :color="
                  detail.status_detail === 'overdue' ||
                  detail.status_detail === 'need_revision' ||
                  detail.status_detail === 'escalated'
                    ? 'error'
                    : detail.status_detail === 'full_approved'
                      ? 'success'
                      : detail.status_detail === 'due_30' ||
                          detail.status_detail === 'in_revision' ||
                          detail.status_detail === 'waiting_approval'
                        ? 'warning'
                        : 'neutral'
                "
                variant="subtle"
                :label="detail.status_detail_label"
              />
            </span>
          </UTooltip>
          <UTooltip
            v-if="detail.highest_category"
            :text="highestCategoryTooltip"
          >
            <span class="inline-flex">
              <StatusBadge
                :scale="biaCategory"
                :value="detail.highest_category"
              />
            </span>
          </UTooltip>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-file-spreadsheet"
            label="Export all sections"
            :loading="
              sectionExporter.busy.value && activeExportSection === 'all'
            "
            :disabled="sectionExporter.busy.value"
            @click="exportDetailSection('all')"
          />
        </div>
      </div>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          class="rounded-lg border border-default bg-default p-3.5 text-left transition hover:bg-elevated/60"
          @click="openFunctionPart('impact')"
        >
          <p class="text-xs text-muted">Business functions</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums text-highlighted">
            {{ detailSummary.fnCount }}
          </p>
          <p class="mt-1 text-xs text-muted">
            {{ detailSummary.critical }} Critical ·
            {{ detailSummary.important }} Important ·
            {{ detailSummary.others }} Others
          </p>
        </button>
        <button
          type="button"
          class="rounded-lg border border-default bg-default p-3.5 text-left transition hover:bg-elevated/60"
          @click="openFunctionPart('impact')"
        >
          <p class="text-xs text-muted">Shortest Expected MTD</p>
          <p class="mt-1 text-2xl font-semibold text-highlighted">
            {{ detail.shortest_mtd || "—" }}
          </p>
          <p class="mt-1 text-xs text-muted">
            Highest priority recovery target
          </p>
        </button>
        <button
          type="button"
          class="rounded-lg border border-default bg-default p-3.5 text-left transition hover:bg-elevated/60"
          @click="openFunctionPart('dependencies')"
        >
          <p class="text-xs text-muted">IT DAAT gaps</p>
          <p
            class="mt-1 text-2xl font-semibold tabular-nums"
            :class="
              detailSummary.itGapCount > 0 ? 'text-error' : 'text-highlighted'
            "
          >
            {{ detailSummary.itGapCount }}
          </p>
          <p class="mt-1 text-xs text-muted">Apps exceeding Expected MTD</p>
        </button>
        <button
          type="button"
          class="rounded-lg border border-default bg-default p-3.5 text-left transition hover:bg-elevated/60"
          @click="openFunctionPart('recovery')"
        >
          <p class="text-xs text-muted">BCP seat shortage</p>
          <p
            class="mt-1 text-2xl font-semibold tabular-nums"
            :class="
              detailSummary.seatGap > 0 ? 'text-error' : 'text-highlighted'
            "
          >
            {{ detailSummary.seatGap }}
          </p>
          <p class="mt-1 text-xs text-muted">Seats short at alternate site</p>
        </button>
      </div>

      <BiancaGapSummary
        :gaps="detail.gaps"
        :status="detail.status"
        @check="jumpToGap"
      />
    </div>

    <UTabs
      v-model="tab"
      :items="tabs"
      variant="link"
      :unmount-on-hide="false"
      :ui="{
        list: 'flex-wrap gap-1',
        trigger: 'shrink-0 px-3 py-2 gap-1.5 whitespace-nowrap',
        leadingIcon: 'size-4',
      }"
    >
      <template #sign>
        <div class="mt-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div
              class="inline-flex flex-wrap gap-1.5 rounded-lg border border-default bg-elevated/40 p-1"
              role="tablist"
              aria-label="Sign off page view"
            >
              <button
                type="button"
                role="tab"
                :aria-selected="signPart === 'details'"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition"
                :class="
                  signPart === 'details'
                    ? 'bg-default text-highlighted shadow-xs'
                    : 'text-muted hover:text-highlighted'
                "
                @click="signPart = 'details'"
              >
                <UIcon name="i-lucide-file-text" class="size-3.5 shrink-0" />
                <span>Sign-off details</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="signPart === 'history'"
                class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition"
                :class="
                  signPart === 'history'
                    ? 'bg-default text-highlighted shadow-xs'
                    : 'text-muted hover:text-highlighted'
                "
                @click="signPart = 'history'"
              >
                <UIcon name="i-lucide-history" class="size-3.5 shrink-0" />
                <span>Activity history</span>
                <UBadge
                  v-if="signActivityCount"
                  color="neutral"
                  variant="subtle"
                  size="xs"
                  :label="String(signActivityCount)"
                />
              </button>
            </div>
            <UButton
              v-if="signPart === 'details'"
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-file-spreadsheet"
              label="Export to Excel"
              :loading="
                sectionExporter.busy.value && activeExportSection === 'details'
              "
              :disabled="sectionExporter.busy.value"
              @click="exportDetailSection('details')"
            />
          </div>

          <div v-show="signPart === 'details'" class="space-y-6">
            <p class="text-sm text-muted">
              Section A: general information of the Group, work locations,
              recovery strategy, BCM Coordinators, and business function
              criticality.
            </p>
            <UCard>
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  Section A · General information of the Group
                </h2>
                <p class="text-xs text-muted">
                  General information on the work unit / Group
                </p>
              </template>
              <dl class="divide-y divide-default text-sm">
                <div class="grid grid-cols-3 gap-4 py-2.5">
                  <dt class="text-muted">Directorate</dt>
                  <dd class="col-span-2">
                    {{ detail.group.directorate }}
                  </dd>
                </div>
                <div class="grid grid-cols-3 gap-4 py-2.5">
                  <dt class="text-muted">Sub directorate</dt>
                  <dd class="col-span-2">
                    {{ detail.group.sub_directorate }}
                  </dd>
                </div>
                <div class="grid grid-cols-3 gap-4 py-2.5">
                  <dt class="text-muted">Group</dt>
                  <dd class="col-span-2 font-medium text-highlighted">
                    {{ detail.group.name }} ({{ detail.group.code }})
                  </dd>
                </div>
                <div class="grid grid-cols-3 gap-4 py-2.5">
                  <dt class="text-muted">Group description</dt>
                  <dd class="col-span-2 whitespace-pre-line text-muted">
                    {{ detail.group.description }}
                  </dd>
                </div>
              </dl>
            </UCard>

            <UCard>
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  Work locations
                </h2>
                <p class="text-xs text-muted">
                  Primary and alternative work locations: building and floor
                </p>
              </template>
              <div class="grid gap-4 sm:grid-cols-2 text-sm">
                <div class="rounded-md border border-default p-3 space-y-1">
                  <p class="text-xs font-medium text-muted">Main location</p>
                  <p class="font-medium text-highlighted">
                    {{ detail.group.main_building }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ detail.group.main_address }}
                  </p>
                </div>
                <div class="rounded-md border border-default p-3 space-y-1">
                  <p class="text-xs font-medium text-muted">
                    Alternate location
                  </p>
                  <p class="font-medium text-highlighted">
                    {{ detail.group.alt_building }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ detail.group.alt_address }}
                  </p>
                </div>
              </div>
            </UCard>

            <UCard>
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  Group recovery strategy
                </h2>
                <p class="text-xs text-muted">
                  Recovery strategy from the Group
                </p>
              </template>
              <dl class="text-sm">
                <div class="grid grid-cols-3 gap-4">
                  <dt class="text-muted">High-level recovery strategy</dt>
                  <dd class="col-span-2 whitespace-pre-line text-highlighted">
                    {{ detail.group.recovery_strategy }}
                  </dd>
                </div>
              </dl>
            </UCard>

            <UCard>
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  BCM Coordinator and Alternate BCM Coordinator
                </h2>
                <p class="text-xs text-muted">
                  Two different people, picked from the user directory. Their
                  NIK, phone and email come from it.
                </p>
              </template>
              <div class="grid gap-6 sm:grid-cols-2">
                <section
                  v-for="person in [
                    {
                      key: 'coord',
                      title: 'BCM Coordinator',
                      icon: 'i-lucide-user-round-check',
                      data: detail.coordinator,
                    },
                    {
                      key: 'alt',
                      title: 'Alternate BCM Coordinator',
                      icon: 'i-lucide-user-round',
                      data: detail.alt_coordinator,
                    },
                  ]"
                  :key="person.key"
                  class="space-y-3"
                >
                  <h3
                    class="flex items-center gap-2 text-sm font-medium text-highlighted"
                  >
                    <UIcon :name="person.icon" class="size-4 text-muted" />
                    {{ person.title }}
                  </h3>
                  <div
                    class="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <span class="text-muted">Name</span>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-medium text-highlighted">{{
                        person.data.name
                      }}</span>
                      <UBadge
                        v-if="person.data.id"
                        color="neutral"
                        variant="subtle"
                        size="xs"
                        icon="i-lucide-user-check"
                        label="Directory"
                      />
                    </div>
                  </div>
                  <dl
                    class="divide-y divide-default rounded-md border border-default bg-elevated/30 text-sm"
                  >
                    <div
                      class="flex items-start justify-between gap-3 px-3 py-2"
                    >
                      <dt class="text-muted">NIK</dt>
                      <dd class="min-w-0 text-right break-all">
                        {{ person.data.nik || "—" }}
                      </dd>
                    </div>
                    <div
                      class="flex items-start justify-between gap-3 px-3 py-2"
                    >
                      <dt class="text-muted">Phone</dt>
                      <dd class="min-w-0 text-right break-all">
                        {{ person.data.phone || "—" }}
                      </dd>
                    </div>
                    <div
                      class="flex items-start justify-between gap-3 px-3 py-2"
                    >
                      <dt class="text-muted">Email</dt>
                      <dd class="min-w-0 text-right break-all">
                        {{ person.data.email || "—" }}
                      </dd>
                    </div>
                  </dl>
                  <div class="flex items-start justify-between gap-3 text-sm">
                    <span class="text-muted">Additional phone number</span>
                    <span class="font-medium text-highlighted">{{
                      person.data.phone_2 || "—"
                    }}</span>
                  </div>
                </section>
              </div>
            </UCard>

            <UCard :ui="{ body: 'p-0 sm:p-0' }">
              <template #header>
                <h2 class="text-sm font-semibold text-highlighted">
                  Business function criticality
                </h2>
                <p class="text-xs text-muted">
                  Filled in automatically from Part 1 and Part 2a (read only).
                </p>
              </template>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead class="bg-elevated/60 text-xs text-muted">
                    <tr>
                      <th class="w-12 px-4 py-2 font-medium">No.</th>
                      <th class="px-4 py-2 font-medium">Business function</th>
                      <th class="px-4 py-2 font-medium">
                        Business function category
                      </th>
                      <th class="px-4 py-2 font-medium">MTD</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-default">
                    <tr v-for="fn in detail.functions" :key="fn.seq_no">
                      <td class="px-4 py-2 tabular-nums text-muted">
                        {{ fn.seq_no }}
                      </td>
                      <td class="px-4 py-2 font-medium text-highlighted">
                        {{ fn.name }}
                      </td>
                      <td class="px-4 py-2">
                        <StatusBadge
                          v-if="fn.category"
                          :scale="biaCategory"
                          :value="fn.category"
                          size="sm"
                        />
                        <span v-else class="text-muted">—</span>
                      </td>
                      <td class="px-4 py-2">
                        {{ fn.expected_mtd || "—" }}
                      </td>
                    </tr>
                    <tr v-if="!detail.functions.length">
                      <td colspan="4" class="px-4 py-3 text-muted">
                        No business function recorded.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </UCard>
          </div>

          <BiancaAssessmentHistory
            v-if="signPart === 'history'"
            :assessment-id="detail.id"
            :ref-no="detail.ref_no"
            @total="(n) => (signActivityCount = n)"
          />
        </div>
      </template>

      <template #ra>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm text-muted">
            Group personnel breakdown, risk assessment questionnaire responses,
            and justification.
          </p>
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-file-spreadsheet"
            label="Export to Excel"
            :loading="
              sectionExporter.busy.value && activeExportSection === 'details'
            "
            :disabled="sectionExporter.busy.value"
            @click="exportDetailSection('details')"
          />
        </div>
        <UCard class="mt-3">
          <template #header>
            <h2 class="text-base font-semibold text-highlighted">
              Personnel & risk assessment questionnaire
            </h2>
          </template>
          <dl class="divide-y divide-default text-sm">
            <div class="grid grid-cols-3 gap-4 py-2.5">
              <dt class="text-muted">Total personnel</dt>
              <dd class="col-span-2 font-medium tabular-nums text-highlighted">
                {{ formatNumber(detail.ra_questionnaire.total_staff, 0) }} staff
                <span
                  v-if="detail.ra_questionnaire.personnel_breakdown?.length"
                  class="font-normal text-muted"
                >
                  ({{
                    detail.ra_questionnaire.personnel_breakdown
                      .map((g) => `${g.label}: ${g.count}`)
                      .join(", ")
                  }})
                </span>
                <span v-else class="font-normal text-muted">
                  (U1–U3: {{ detail.ra_questionnaire.senior_mgmt }}, U4–U5:
                  {{ detail.ra_questionnaire.middle_mgmt }}, U6–U9:
                  {{ detail.ra_questionnaire.executive_mgr }}, U10–U11:
                  {{ detail.ra_questionnaire.staff }})
                </span>
                <template
                  v-if="
                    detail.ra_questionnaire.personnel_breakdown?.some(
                      (g) => g.note,
                    )
                  "
                >
                  <p
                    v-for="grade in detail.ra_questionnaire.personnel_breakdown.filter(
                      (g) => g.note,
                    )"
                    :key="`note-${grade.code}`"
                    class="mt-1 text-xs font-normal text-muted"
                  >
                    {{ grade.label }} note: {{ grade.note }}
                  </p>
                </template>
                <p
                  v-else-if="detail.ra_questionnaire.others_note"
                  class="mt-1 text-xs font-normal text-muted"
                >
                  Others note: {{ detail.ra_questionnaire.others_note }}
                </p>
              </dd>
            </div>
            <div class="grid grid-cols-3 gap-4 py-2.5">
              <dt class="text-muted">BC considered in RA</dt>
              <dd class="col-span-2">
                {{ detail.ra_questionnaire.considered_bc }}
              </dd>
            </div>
            <div class="grid grid-cols-3 gap-4 py-2.5">
              <dt class="text-muted">Risk assessment tools</dt>
              <dd class="col-span-2">
                {{ detail.ra_questionnaire.tools_used }} (BC controls included:
                {{ detail.ra_questionnaire.controls_included }})
              </dd>
            </div>
            <div class="grid grid-cols-3 gap-4 py-2.5">
              <dt class="text-muted">Location RA completed</dt>
              <dd class="col-span-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span>{{
                    detail.ra_questionnaire.location_ra_completed
                  }}</span>
                  <UBadge
                    v-if="
                      detail.ra_questionnaire.location_ra_completed_flag ===
                      false
                    "
                    color="warning"
                    variant="subtle"
                    size="xs"
                    label="Follow up with Head of Sub-Directorate / BCM"
                  />
                </div>
              </dd>
            </div>
            <div
              v-if="
                detail.notes?.ra_justification ||
                detail.ra_questionnaire.ra_justification_required
              "
              data-gap-target="details-ra"
              class="grid grid-cols-3 gap-4 rounded-md px-2 -mx-2 py-2.5"
              :class="isGapTargetActive('details-ra') ? 'gap-flash-box' : ''"
            >
              <dt class="text-muted">RA justification</dt>
              <dd class="col-span-2">
                <span v-if="detail.notes?.ra_justification">{{
                  detail.notes.ra_justification
                }}</span>
                <UBadge
                  v-else
                  color="error"
                  variant="subtle"
                  size="xs"
                  label="Required when BC is not considered/included"
                />
              </dd>
            </div>
          </dl>
        </UCard>
      </template>

      <template #functions>
        <div class="mt-4 space-y-4">
          <div
            class="flex flex-wrap gap-1.5 rounded-lg border border-default bg-elevated/40 p-1"
            role="tablist"
            aria-label="Business function parts"
          >
            <button
              v-for="item in functionParts"
              :key="item.value"
              type="button"
              role="tab"
              :aria-selected="functionPart === item.value"
              class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition"
              :class="
                functionPart === item.value
                  ? 'bg-default text-highlighted shadow-xs'
                  : 'text-muted hover:text-highlighted'
              "
              @click="functionPart = item.value"
            >
              <UIcon :name="item.icon" class="size-3.5 shrink-0" />
              <span>{{ item.label }}</span>
              <UBadge
                v-if="item.badge"
                color="neutral"
                variant="subtle"
                size="xs"
                :label="String(item.badge)"
              />
            </button>
          </div>

          <div v-show="functionPart === 'impact'" class="space-y-6">
            <UCard :ui="{ body: 'p-0 sm:p-0' }">
              <div
                class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4"
              >
                <p class="text-sm text-muted">
                  Part 1 &amp; Part 2a: Suggested vs Expected MTD, Business
                  Function Category, peak financial loss, and maximum impact
                  scores ({{ scoreRangeLabel }}).
                </p>
                <div class="flex flex-wrap items-center gap-3">
                  <p
                    v-if="detail.loss_totals"
                    class="text-xs text-muted tabular-nums"
                  >
                    Total peak loss ({{ peakPeriodLabel }}):
                    <span class="font-semibold text-highlighted">{{
                      formatCurrency(
                        detail.loss_totals.peak_loss ??
                          detail.loss_totals.fin_loss_w4,
                      )
                    }}</span>
                  </p>
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    label="Export to Excel"
                    :loading="
                      sectionExporter.busy.value &&
                      activeExportSection === 'impact'
                    "
                    :disabled="sectionExporter.busy.value"
                    @click="exportDetailSection('impact')"
                  />
                </div>
              </div>
              <UTable
                :data="detail.functions"
                :columns="impactColumns"
                :meta="impactTableMeta"
                :ui="{
                  th: 'first:ps-4 last:pe-4 whitespace-nowrap',
                  td: 'first:ps-4 last:pe-4 align-top',
                }"
              >
                <template #suggested_mtd-header>
                  <span class="inline-flex items-center gap-1">
                    <span>Suggested MTD</span>
                    <UTooltip
                      text="Recommended Maximum Tolerable Downtime derived from financial loss and regulatory/customer impact."
                    >
                      <UIcon name="i-lucide-info" class="size-3.5 text-muted" />
                    </UTooltip>
                  </span>
                </template>
                <template #expected_mtd-header>
                  <span class="inline-flex items-center gap-1">
                    <span>Expected MTD</span>
                    <UTooltip
                      text="Committed Maximum Tolerable Downtime target for this business function."
                    >
                      <UIcon name="i-lucide-info" class="size-3.5 text-muted" />
                    </UTooltip>
                  </span>
                </template>
                <template #name-cell="{ row }">
                  <span class="font-medium text-highlighted">{{
                    row.original.name
                  }}</span>
                </template>
                <template #suggested_mtd-cell="{ row }">
                  <div class="inline-flex items-center gap-1.5">
                    <span>{{ row.original.suggested_mtd }}</span>
                    <UTooltip
                      v-if="
                        row.original.suggested_mtd_matches === false &&
                        row.original.computed_suggested_mtd
                      "
                      :text="`Rule suggests ${row.original.computed_suggested_mtd}${triggerSummary(row.original) ? ` · ${triggerSummary(row.original)}` : ''}`"
                    >
                      <UIcon
                        name="i-lucide-triangle-alert"
                        class="size-3.5 text-warning"
                      />
                    </UTooltip>
                    <UTooltip
                      v-else-if="triggerSummary(row.original)"
                      :text="triggerSummary(row.original)!"
                    >
                      <UIcon
                        name="i-lucide-calculator"
                        class="size-3.5 text-muted"
                      />
                    </UTooltip>
                  </div>
                </template>
                <template #expected_mtd-cell="{ row }">
                  <div class="inline-flex items-center gap-1.5">
                    <span
                      :class="
                        row.original.expected_within_suggested === false
                          ? 'font-medium text-error'
                          : ''
                      "
                    >
                      {{ row.original.expected_mtd }}
                    </span>
                    <UTooltip
                      v-if="row.original.expected_within_suggested === true"
                      text="Expected MTD is equal to or shorter than Suggested MTD"
                    >
                      <UIcon
                        name="i-lucide-circle-check"
                        class="size-3.5 text-success"
                      />
                    </UTooltip>
                    <UTooltip
                      v-else-if="
                        row.original.expected_within_suggested === false
                      "
                      text="Expected MTD exceeds Suggested MTD"
                    >
                      <UIcon
                        name="i-lucide-triangle-alert"
                        class="size-3.5 text-error"
                      />
                    </UTooltip>
                  </div>
                </template>
                <template #category-cell="{ row }">
                  <StatusBadge
                    :scale="biaCategory"
                    :value="row.original.category"
                    size="sm"
                  />
                </template>
                <template #peak_loss-cell="{ row }">
                  <span
                    :class="
                      lossTone(
                        row.original.peak_loss ?? row.original.fin_loss_w4,
                      )
                    "
                  >
                    {{
                      formatCurrency(
                        row.original.peak_loss ?? row.original.fin_loss_w4,
                      )
                    }}
                  </span>
                </template>
                <template #scores-cell="{ row }">
                  <span class="tabular-nums"
                    >A: {{ row.original.reg_score_max }} · B:
                    {{ row.original.cust_score_max }}</span
                  >
                </template>
              </UTable>
            </UCard>

            <UCard :ui="{ body: 'p-0 sm:p-0' }">
              <template #header>
                <h2 class="text-base font-semibold text-highlighted">
                  Potential cumulative financial loss (IDR) —
                  {{ impactPeriods[0] }} to
                  {{ impactPeriods[impactPeriods.length - 1] }}
                </h2>
              </template>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead>
                    <tr
                      class="border-b border-default text-xs font-medium uppercase tracking-wide text-muted"
                    >
                      <th class="py-3 ps-4 pe-3 whitespace-nowrap">No</th>
                      <th class="py-3 px-3 whitespace-nowrap">
                        Business function
                      </th>
                      <th
                        v-for="periodLabel in impactPeriods"
                        :key="`loss-h-${periodLabel}`"
                        class="py-3 px-3 text-right whitespace-nowrap"
                      >
                        {{ periodLabel }}
                      </th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-default">
                    <tr
                      v-for="fn in detail.functions"
                      :key="`loss-${fn.seq_no}`"
                    >
                      <td class="py-3 ps-4 pe-3 tabular-nums text-muted">
                        {{ fn.seq_no }}
                      </td>
                      <td
                        class="py-3 px-3 font-medium text-highlighted whitespace-nowrap"
                      >
                        {{ fn.name }}
                      </td>
                      <td
                        v-for="(periodLabel, idx) in impactPeriods"
                        :key="`loss-${fn.seq_no}-${periodLabel}`"
                        class="py-3 px-3 text-right tabular-nums whitespace-nowrap"
                        :class="[
                          lossTone(fn.losses?.[idx]),
                          isTriggerPeriod(fn, idx, 'loss')
                            ? 'bg-error/10 ring-1 ring-inset ring-error/30'
                            : '',
                        ]"
                        :title="lossCellTitle(fn.losses?.[idx])"
                      >
                        {{ formatCurrency(fn.losses?.[idx] ?? 0) }}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot v-if="detail.functions.length">
                    <tr
                      class="border-t border-default bg-elevated/40 font-semibold text-highlighted"
                    >
                      <td class="py-3 ps-4 pe-3" />
                      <td class="py-3 px-3 whitespace-nowrap">Total</td>
                      <td
                        v-for="(totalVal, idx) in lossPeriodTotals"
                        :key="`loss-total-${idx}`"
                        class="py-3 px-3 text-right tabular-nums whitespace-nowrap"
                      >
                        {{ formatCurrency(totalVal) }}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </UCard>

            <UCard :ui="{ body: 'p-0 sm:p-0' }">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-base font-semibold text-highlighted">
                    Potential regulatory (A) &amp; customer service (B) impact
                    (Score {{ scoreRangeLabel }}) — {{ impactPeriods[0] }} to
                    {{ impactPeriods[impactPeriods.length - 1] }}
                  </h2>
                  <span class="text-xs text-muted"
                    >A = Regulatory Impact · B = Customer Service Impact</span
                  >
                </div>
              </template>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-sm">
                  <thead>
                    <tr
                      class="border-b border-default text-xs font-medium uppercase tracking-wide text-muted"
                    >
                      <th class="py-3 ps-4 pe-3 whitespace-nowrap">No</th>
                      <th class="py-3 px-3 whitespace-nowrap">
                        Business function
                      </th>
                      <th class="py-3 px-3 whitespace-nowrap">Impact</th>
                      <th
                        v-for="periodLabel in impactPeriods"
                        :key="`score-h-${periodLabel}`"
                        class="py-3 px-3 text-center whitespace-nowrap"
                      >
                        {{ periodLabel }}
                      </th>
                      <th class="py-3 px-3 text-right whitespace-nowrap">
                        Suggested MTD
                      </th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-default">
                    <template
                      v-for="fn in detail.functions"
                      :key="`score-${fn.seq_no}`"
                    >
                      <tr>
                        <td
                          rowspan="2"
                          class="py-3 ps-4 pe-3 align-top tabular-nums text-muted"
                        >
                          {{ fn.seq_no }}
                        </td>
                        <td
                          rowspan="2"
                          class="py-3 px-3 align-top font-medium text-highlighted whitespace-nowrap"
                        >
                          {{ fn.name }}
                        </td>
                        <td
                          class="py-2 px-3 text-xs font-medium text-muted whitespace-nowrap"
                        >
                          Regulatory (A)
                        </td>
                        <td
                          v-for="(periodLabel, idx) in impactPeriods"
                          :key="`reg-${fn.seq_no}-${periodLabel}`"
                          class="py-2 px-3 text-center tabular-nums"
                          :class="[
                            scoreTone(fn.regulatory_scores?.[idx]),
                            isTriggerPeriod(fn, idx, 'regulatory')
                              ? 'bg-error/10 ring-1 ring-inset ring-error/30'
                              : '',
                          ]"
                          :title="
                            impactScoreTitle(
                              'regulatory',
                              fn.regulatory_scores?.[idx],
                            )
                          "
                        >
                          {{ fn.regulatory_scores?.[idx] ?? "—" }}
                        </td>
                        <td rowspan="2" class="py-3 px-3 text-right align-top">
                          <p
                            class="font-medium text-highlighted whitespace-nowrap"
                          >
                            {{ fn.suggested_mtd }}
                          </p>
                          <p
                            v-if="
                              fn.suggested_mtd_matches === false &&
                              fn.computed_suggested_mtd
                            "
                            class="mt-1 text-[11px] font-medium text-warning whitespace-nowrap"
                          >
                            Rule suggests: {{ fn.computed_suggested_mtd }}
                          </p>
                          <p
                            v-if="triggerSummary(fn)"
                            class="mt-1 max-w-56 text-[11px] leading-snug text-muted"
                          >
                            {{ triggerSummary(fn) }}
                          </p>
                        </td>
                      </tr>
                      <tr class="bg-elevated/30">
                        <td
                          class="py-2 px-3 text-xs font-medium text-muted whitespace-nowrap"
                        >
                          Customer (B)
                        </td>
                        <td
                          v-for="(periodLabel, idx) in impactPeriods"
                          :key="`cust-${fn.seq_no}-${periodLabel}`"
                          class="py-2 px-3 text-center tabular-nums"
                          :class="[
                            scoreTone(fn.customer_scores?.[idx]),
                            isTriggerPeriod(fn, idx, 'customer')
                              ? 'bg-error/10 ring-1 ring-inset ring-error/30'
                              : '',
                          ]"
                          :title="
                            impactScoreTitle(
                              'customer',
                              fn.customer_scores?.[idx],
                            )
                          "
                        >
                          {{ fn.customer_scores?.[idx] ?? "—" }}
                        </td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
            </UCard>

            <UCard v-if="detail.impact_reference">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-base font-semibold text-highlighted">
                    Impact reference matrix (Config
                    {{ detail.config_version || "active" }})
                  </h2>
                  <span class="text-xs text-muted">
                    Alert threshold: &gt;
                    {{
                      formatCurrency(detail.impact_reference.loss_alert_idr)
                    }}
                    or Score ≥ {{ detail.impact_reference.score_alert }}
                  </span>
                </div>
              </template>
              <div class="grid gap-6 lg:grid-cols-2">
                <div v-if="detail.impact_reference.financial_bands.length">
                  <h3
                    class="text-xs font-semibold uppercase tracking-wide text-muted"
                  >
                    Potential cumulative financial loss matrix
                  </h3>
                  <dl class="mt-2 divide-y divide-default text-sm">
                    <div
                      v-for="band in detail.impact_reference.financial_bands"
                      :key="band.code"
                      class="flex items-baseline justify-between gap-4 py-2"
                    >
                      <dt class="font-medium text-highlighted">
                        {{ band.label }}
                      </dt>
                      <dd class="text-right text-muted tabular-nums">
                        {{ band.description }}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div v-if="detail.impact_reference.impact_matrix.length">
                  <h3
                    class="text-xs font-semibold uppercase tracking-wide text-muted"
                  >
                    Regulatory (A) &amp; customer service (B) matrix
                  </h3>
                  <div class="mt-2 divide-y divide-default text-xs">
                    <div
                      v-for="item in detail.impact_reference.impact_matrix"
                      :key="item.score"
                      class="py-2"
                    >
                      <p class="font-semibold" :class="scoreTone(item.score)">
                        Score {{ item.score }}
                      </p>
                      <p class="mt-0.5 text-muted">
                        <span class="font-medium text-highlighted"
                          >Regulatory (A):</span
                        >
                        {{ item.regulatory }}
                      </p>
                      <p class="mt-0.5 text-muted">
                        <span class="font-medium text-highlighted"
                          >Customer (B):</span
                        >
                        {{ item.customer }}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div
                v-if="detail.impact_reference.expected_mtd?.length"
                class="mt-4 border-t border-default pt-4"
              >
                <h3
                  class="text-xs font-semibold uppercase tracking-wide text-muted"
                >
                  Expected MTD → Business Function Category mapping (Config
                  {{ detail.config_version || "active" }})
                </h3>
                <div class="mt-2 flex flex-wrap gap-2">
                  <div
                    v-for="row in detail.impact_reference.expected_mtd"
                    :key="row.value"
                    class="inline-flex items-center gap-1.5 rounded-md border border-default px-2.5 py-1 text-xs"
                  >
                    <span class="font-medium text-highlighted">{{
                      row.value
                    }}</span>
                    <span class="text-muted">→</span>
                    <StatusBadge
                      :scale="biaCategory"
                      :value="row.category"
                      size="sm"
                    />
                  </div>
                </div>
              </div>
              <div
                v-if="
                  detail.guides?.suggested_mtd || detail.guides?.expected_mtd
                "
                class="mt-4 space-y-1.5 border-t border-default pt-3 text-xs text-muted"
              >
                <p v-if="detail.guides?.suggested_mtd">
                  <span class="font-medium text-highlighted"
                    >Suggested MTD guide:</span
                  >
                  {{ detail.guides.suggested_mtd }}
                </p>
                <p v-if="detail.guides?.expected_mtd">
                  <span class="font-medium text-highlighted"
                    >Expected MTD guide:</span
                  >
                  {{ detail.guides.expected_mtd }}
                </p>
              </div>
            </UCard>

            <UCard>
              <template #header>
                <h2 class="text-base font-semibold text-highlighted">
                  Financial loss formula &amp; rating justifications (Part 1)
                </h2>
              </template>
              <dl class="divide-y divide-default text-sm">
                <div class="grid grid-cols-3 gap-4 py-2.5">
                  <dt class="text-muted">Financial loss formula</dt>
                  <dd class="col-span-2 whitespace-pre-line">
                    <span v-if="detail.notes?.loss_formula">{{
                      detail.notes.loss_formula
                    }}</span>
                    <UBadge
                      v-else
                      color="warning"
                      variant="subtle"
                      size="xs"
                      label="Not provided"
                    />
                  </dd>
                </div>
                <div
                  v-if="
                    detail.notes?.justification_regulatory || !hasPart1Notes
                  "
                  class="grid grid-cols-3 gap-4 py-2.5"
                >
                  <dt class="text-muted">Regulatory impact (A)</dt>
                  <dd class="col-span-2 whitespace-pre-line text-muted">
                    {{ detail.notes?.justification_regulatory || "—" }}
                  </dd>
                </div>
                <div
                  v-if="detail.notes?.justification_customer || !hasPart1Notes"
                  class="grid grid-cols-3 gap-4 py-2.5"
                >
                  <dt class="text-muted">Customer service impact (B)</dt>
                  <dd class="col-span-2 whitespace-pre-line text-muted">
                    {{ detail.notes?.justification_customer || "—" }}
                  </dd>
                </div>
              </dl>
            </UCard>
          </div>

          <div v-show="functionPart === 'dependencies'" class="space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div
                v-if="
                  detail.guides?.it_dependency ||
                  detail.guides?.non_it_dependency
                "
                class="min-w-0 flex-1 space-y-1 text-xs text-muted"
              >
                <p v-if="detail.guides?.it_dependency">
                  <span class="font-medium text-highlighted"
                    >IT dependency guide:</span
                  >
                  {{ detail.guides.it_dependency }}
                </p>
                <p v-if="detail.guides?.non_it_dependency">
                  <span class="font-medium text-highlighted"
                    >Non-IT dependency guide:</span
                  >
                  {{ detail.guides.non_it_dependency }}
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <div
                  class="inline-flex shrink-0 rounded-md border border-default p-0.5 text-xs"
                  role="group"
                  aria-label="Filter dependency functions"
                >
                  <button
                    type="button"
                    class="rounded px-2.5 py-1 font-medium transition"
                    :class="
                      depsFilter === 'all'
                        ? 'bg-elevated text-highlighted shadow-xs'
                        : 'text-muted hover:text-highlighted'
                    "
                    @click="depsFilter = 'all'"
                  >
                    All functions ({{ detail.functions.length }})
                  </button>
                  <button
                    type="button"
                    class="rounded px-2.5 py-1 font-medium transition"
                    :class="
                      depsFilter === 'issues'
                        ? 'bg-elevated text-highlighted shadow-xs'
                        : 'text-muted hover:text-highlighted'
                    "
                    @click="depsFilter = 'issues'"
                  >
                    With gaps / alerts ({{
                      detail.functions.filter(fnHasDepIssue).length
                    }})
                  </button>
                </div>
                <UButton
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-file-spreadsheet"
                  label="Export to Excel"
                  :loading="
                    sectionExporter.busy.value &&
                    activeExportSection === 'dependencies'
                  "
                  :disabled="sectionExporter.busy.value"
                  @click="exportDetailSection('dependencies')"
                />
              </div>
            </div>

            <UCard v-if="!displayedDepFunctions.length">
              <p class="py-6 text-center text-sm text-muted">
                No business function has IT or non-IT dependency gaps or alerts.
              </p>
            </UCard>

            <UCard
              v-for="fn in displayedDepFunctions"
              :key="fn.seq_no"
              :data-gap-target="gapKey('dep-fn', fn.seq_no)"
              :class="
                activeGapRow === gapKey('dep-fn', fn.seq_no)
                  ? 'gap-flash-box'
                  : ''
              "
            >
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 class="text-base font-semibold text-highlighted">
                      {{ fn.seq_no }}. {{ fn.name }}
                    </h2>
                    <p class="text-xs text-muted">
                      Suggested MTD:
                      <span class="font-medium text-highlighted">{{
                        fn.suggested_mtd
                      }}</span>
                      · Expected MTD:
                      <span
                        :class="
                          fn.expected_within_suggested === false
                            ? 'font-medium text-error'
                            : 'font-medium text-highlighted'
                        "
                      >
                        {{ fn.expected_mtd }}
                      </span>
                      · Planned capacity:
                      <span class="font-medium text-highlighted">{{
                        fn.planned_capacity
                      }}</span>
                    </p>
                  </div>
                  <StatusBadge
                    :scale="biaCategory"
                    :value="fn.category"
                    size="sm"
                  />
                </div>
              </template>

              <div class="space-y-4">
                <div
                  v-for="itSection in itDependencySections(fn)"
                  :key="`${fn.seq_no}-it-${itSection.key}`"
                >
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="text-sm font-semibold text-highlighted">
                      {{ itSection.title }}
                    </h3>
                    <UBadge
                      v-if="itSection.rows.length"
                      color="neutral"
                      variant="subtle"
                      size="xs"
                      :label="plural(itSection.rows.length, 'app')"
                    />
                  </div>
                  <div class="mt-2 overflow-x-auto">
                    <table class="w-full text-left text-sm">
                      <thead
                        class="border-b border-default bg-muted text-xs uppercase text-muted"
                      >
                        <tr>
                          <th class="px-3 py-2 whitespace-nowrap">
                            Application
                          </th>
                          <th class="px-3 py-2 whitespace-nowrap">
                            <span class="inline-flex items-center gap-1">
                              <span>Committed RTO</span>
                              <UTooltip
                                :text="
                                  detail.guides?.rto ||
                                  'Recovery Time Objective — target maximum time to restore the IT application.'
                                "
                              >
                                <UIcon
                                  name="i-lucide-info"
                                  class="size-3.5 text-muted"
                                />
                              </UTooltip>
                            </span>
                          </th>
                          <th class="px-3 py-2 whitespace-nowrap">
                            <span class="inline-flex items-center gap-1">
                              <span>Committed RPO</span>
                              <UTooltip
                                :text="
                                  detail.guides?.rpo ||
                                  'Recovery Point Objective — maximum acceptable data loss (LST, LSB, or LDB).'
                                "
                              >
                                <UIcon
                                  name="i-lucide-info"
                                  class="size-3.5 text-muted"
                                />
                              </UTooltip>
                            </span>
                          </th>
                          <th class="px-3 py-2 whitespace-nowrap">
                            Workaround
                          </th>
                          <th class="px-3 py-2 whitespace-nowrap">
                            Backlog clear
                          </th>
                          <th class="px-3 py-2 whitespace-nowrap">
                            <span class="inline-flex items-center gap-1">
                              <span>DAAT</span>
                              <UTooltip
                                :text="
                                  detail.guides?.daat ||
                                  'Damage Assessment & Activation Time (Expected MTD − RTO − Backlog). Negative means RTO + backlog exceeds MTD.'
                                "
                              >
                                <UIcon
                                  name="i-lucide-info"
                                  class="size-3.5 text-muted"
                                />
                              </UTooltip>
                            </span>
                          </th>
                          <th class="px-3 py-2 whitespace-nowrap">
                            System usage
                          </th>
                          <th class="px-3 py-2 whitespace-nowrap">
                            Workaround critical gaps
                          </th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-default">
                        <tr v-if="!itSection.rows.length">
                          <td colspan="8" class="px-3 py-3 text-xs text-muted">
                            {{ itSection.empty }}
                          </td>
                        </tr>
                        <tr
                          v-for="dep in itSection.rows"
                          :key="`${itSection.key}-${dep.app_code}-${dep.app_name}`"
                          :data-gap-target="
                            gapKey(
                              'dep-it',
                              fn.seq_no,
                              dep.app_name || dep.app_code,
                            )
                          "
                          :class="
                            isGapTargetActive(
                              gapKey(
                                'dep-it',
                                fn.seq_no,
                                dep.app_name || dep.app_code,
                              ),
                            )
                              ? 'gap-flash-row'
                              : ''
                          "
                        >
                          <td class="px-3 py-2 font-medium text-highlighted">
                            <template
                              v-if="dep.app_name?.trim().toUpperCase() === 'NA'"
                            >
                              <span class="text-muted"
                                >No IT application dependency (NA)</span
                              >
                            </template>
                            <template v-else>
                              {{ dep.app_name }}
                            </template>
                          </td>
                          <td class="px-3 py-2 tabular-nums whitespace-nowrap">
                            <div class="inline-flex items-center gap-1">
                              <span
                                :class="
                                  dep.rto_reaches_mtd
                                    ? 'font-medium text-warning'
                                    : ''
                                "
                              >
                                {{ dep.rto }}
                              </span>
                              <UTooltip
                                v-if="dep.rto_reaches_mtd"
                                text="RTO ≥ Expected MTD — requires Part 2a justification"
                              >
                                <UIcon
                                  name="i-lucide-triangle-alert"
                                  class="size-3.5 text-warning"
                                />
                              </UTooltip>
                            </div>
                          </td>
                          <td
                            class="px-3 py-2 font-mono text-xs whitespace-nowrap"
                          >
                            {{ dep.rpo }}
                          </td>
                          <td class="px-3 py-2 whitespace-nowrap">
                            {{ dep.workaround }}
                          </td>
                          <td class="px-3 py-2 whitespace-nowrap">
                            {{ dep.backlog_time }}
                          </td>
                          <td class="px-3 py-2 whitespace-nowrap">
                            <div class="inline-flex items-center gap-1.5">
                              <span
                                :class="
                                  dep.daat_negative || dep.daat.startsWith('-')
                                    ? 'font-medium text-error'
                                    : ''
                                "
                              >
                                {{ dep.daat }}
                              </span>
                              <UBadge
                                v-if="
                                  dep.daat &&
                                  dep.daat !== '—' &&
                                  dep.daat.toUpperCase() !== 'NA'
                                "
                                :color="
                                  dep.daat_negative || dep.daat.startsWith('-')
                                    ? 'error'
                                    : 'success'
                                "
                                variant="subtle"
                                size="xs"
                                :label="
                                  dep.daat_negative || dep.daat.startsWith('-')
                                    ? 'Gap'
                                    : 'OK'
                                "
                              />
                              <UTooltip
                                v-if="dep.daat_warnings?.length"
                                :text="dep.daat_warnings.join(' ')"
                              >
                                <UIcon
                                  name="i-lucide-info"
                                  class="size-3.5 text-muted"
                                />
                              </UTooltip>
                            </div>
                          </td>
                          <td class="px-3 py-2 whitespace-nowrap">
                            {{ dep.system_usage }}
                          </td>
                          <td class="px-3 py-2 text-muted">
                            <UBadge
                              v-if="
                                dep.workaround_gap_required && !dep.critical_gap
                              "
                              color="error"
                              variant="subtle"
                              size="xs"
                              label="Mandatory gap note missing"
                            />
                            <template v-else>
                              {{ dep.critical_gap || "—" }}
                            </template>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div
                  v-for="section in nonItDependencySections(fn)"
                  :key="`${fn.seq_no}-${section.key}`"
                >
                  <h3 class="text-sm font-semibold text-highlighted">
                    {{ section.title }}
                  </h3>
                  <div class="mt-2 overflow-x-auto">
                    <table class="w-full text-left text-sm">
                      <thead
                        class="border-b border-default bg-muted text-xs uppercase text-muted"
                      >
                        <tr>
                          <th class="px-3 py-2">Party / business unit</th>
                          <th class="px-3 py-2">Planned capacity</th>
                          <th class="px-3 py-2">Expected MTD</th>
                          <th class="px-3 py-2">SLA</th>
                          <th class="px-3 py-2">Outsourcing</th>
                          <th class="px-3 py-2">Material service</th>
                          <th class="px-3 py-2">Alignment</th>
                          <th class="px-3 py-2">Justification</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-default">
                        <tr v-if="!section.rows.length">
                          <td colspan="8" class="px-3 py-3 text-xs text-muted">
                            {{ section.empty }}
                          </td>
                        </tr>
                        <tr
                          v-for="(ndep, idx) in section.rows"
                          :key="idx"
                          :data-gap-target="
                            gapKey(
                              'dep-nonit',
                              fn.seq_no,
                              section.key,
                              ndep.party_name,
                            )
                          "
                          :class="
                            isGapTargetActive(
                              gapKey(
                                'dep-nonit',
                                fn.seq_no,
                                section.key,
                                ndep.party_name,
                              ),
                            )
                              ? 'gap-flash-row'
                              : ''
                          "
                        >
                          <td class="px-3 py-2 font-medium text-highlighted">
                            {{ ndep.party_name }}
                          </td>
                          <td class="px-3 py-2 tabular-nums">
                            {{ ndep.planned_capacity }}
                          </td>
                          <td class="px-3 py-2">
                            {{ ndep.expected_mtd }}
                          </td>
                          <td class="px-3 py-2">
                            {{ ndep.sla }}
                          </td>
                          <td class="px-3 py-2">
                            {{ ndep.is_outsourcing }}
                          </td>
                          <td class="px-3 py-2">
                            {{ ndep.is_material }}
                          </td>
                          <td class="px-3 py-2">
                            <UTooltip
                              v-if="ndep.alignment_warnings?.length"
                              :text="ndep.alignment_warnings.join(' ')"
                            >
                              <UBadge
                                color="warning"
                                variant="subtle"
                                size="xs"
                                label="Needs justification"
                              />
                            </UTooltip>
                            <UBadge
                              v-else
                              color="success"
                              variant="subtle"
                              size="xs"
                              label="Aligned"
                            />
                          </td>
                          <td
                            class="max-w-xs px-3 py-2 whitespace-pre-line text-xs text-muted"
                          >
                            <span
                              v-if="ndep.justification"
                              class="text-default"
                              >{{ ndep.justification }}</span
                            >
                            <UBadge
                              v-else-if="
                                ndep.alignment_warnings?.length &&
                                !detail.notes?.justification_dependency
                              "
                              color="error"
                              variant="subtle"
                              size="xs"
                              label="Required"
                            />
                            <template v-else> — </template>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </UCard>

            <UCard
              v-if="
                detail.notes?.justification_rto ||
                detail.notes?.justification_dependency ||
                detailSummary.missingRtoJustification ||
                detailSummary.missingDepJustification
              "
            >
              <template #header>
                <h2 class="text-base font-semibold text-highlighted">
                  RTO &amp; dependency justifications (Part 2a &amp; Part 2b)
                </h2>
              </template>
              <dl class="divide-y divide-default text-sm">
                <div
                  v-if="
                    detail.notes?.justification_rto ||
                    detailSummary.missingRtoJustification
                  "
                  data-gap-target="dep-rto-note"
                  class="grid grid-cols-3 gap-4 rounded-md px-2 -mx-2 py-2.5"
                  :class="
                    isGapTargetActive('dep-rto-note') ? 'gap-flash-box' : ''
                  "
                >
                  <dt class="text-muted">IT RTO justification (Part 2a)</dt>
                  <dd class="col-span-2 whitespace-pre-line">
                    <span v-if="detail.notes?.justification_rto">{{
                      detail.notes.justification_rto
                    }}</span>
                    <UBadge
                      v-else
                      color="error"
                      variant="subtle"
                      size="xs"
                      label="Required (an IT RTO ≥ Expected MTD)"
                    />
                  </dd>
                </div>
                <div
                  v-if="
                    detail.notes?.justification_dependency ||
                    detailSummary.missingDepJustification
                  "
                  class="grid grid-cols-3 gap-4 py-2.5"
                >
                  <dt class="text-muted">
                    Dependency capacity / MTD justification (Part 2b)
                  </dt>
                  <dd class="col-span-2 whitespace-pre-line">
                    <span v-if="detail.notes?.justification_dependency">{{
                      detail.notes.justification_dependency
                    }}</span>
                    <UBadge
                      v-else
                      color="error"
                      variant="subtle"
                      size="xs"
                      label="Required (misaligned capacity or MTD)"
                    />
                  </dd>
                </div>
              </dl>
            </UCard>
          </div>

          <div v-show="functionPart === 'recovery'" class="space-y-6">
            <UCard :ui="{ body: 'p-0 sm:p-0' }">
              <div
                class="flex flex-wrap items-start justify-between gap-3 border-b border-default p-4"
              >
                <div class="min-w-0 flex-1 space-y-1.5">
                  <p class="text-sm text-muted">
                    Part 3: full recovery strategies, staffing, BCP seats,
                    alternate-site equipment, and vital records.
                  </p>
                  <p v-if="detail.guides?.recovery" class="text-xs text-muted">
                    <span class="font-medium text-highlighted"
                      >Recovery guide (Config
                      {{ detail.config_version || "active" }}):</span
                    >
                    {{ detail.guides.recovery }}
                  </p>
                  <p
                    v-if="detail.guides?.alternate_site"
                    class="text-xs text-muted"
                  >
                    <span class="font-medium text-highlighted"
                      >Alternate site guide:</span
                    >
                    {{ detail.guides.alternate_site }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-3">
                  <span
                    class="inline-flex shrink-0 items-center gap-1 text-xs text-muted"
                  >
                    <UIcon name="i-lucide-move-horizontal" class="size-3.5" />
                    <span>Scroll horizontally · Function pinned</span>
                  </span>
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    label="Export to Excel"
                    :loading="
                      sectionExporter.busy.value &&
                      activeExportSection === 'recovery'
                    "
                    :disabled="sectionExporter.busy.value"
                    @click="exportDetailSection('recovery')"
                  />
                </div>
              </div>
              <div class="overflow-x-auto">
                <table
                  class="w-full border-separate border-spacing-0 text-left text-sm"
                >
                  <thead>
                    <tr
                      class="bg-elevated/60 text-[11px] font-semibold uppercase tracking-wide text-muted"
                    >
                      <th
                        colspan="2"
                        class="sticky left-0 z-20 border-b border-r border-default bg-elevated/95 py-2 ps-4 pe-3 backdrop-blur-xs"
                      >
                        Business function
                      </th>
                      <th colspan="3" class="border-b border-default px-3 py-2">
                        Target &amp; classification
                      </th>
                      <th
                        colspan="3"
                        class="border-b border-l border-default px-3 py-2"
                      >
                        Staffing &amp; recovery level
                      </th>
                      <th
                        colspan="3"
                        class="border-b border-l border-default px-3 py-2"
                      >
                        Recovery strategies
                      </th>
                      <th
                        colspan="2"
                        class="border-b border-l border-default px-3 py-2"
                      >
                        BCP seats
                      </th>
                      <th
                        colspan="5"
                        class="border-b border-l border-default px-3 py-2"
                      >
                        Alternate-site equipment
                      </th>
                      <th
                        colspan="2"
                        class="border-b border-l border-default ps-3 pe-4 py-2"
                      >
                        Vital records
                      </th>
                    </tr>
                    <tr
                      class="bg-default text-xs font-medium uppercase tracking-wide text-muted"
                    >
                      <th
                        class="sticky left-0 z-20 w-12 border-b border-default bg-default py-2.5 ps-4 pe-2 whitespace-nowrap"
                      >
                        No
                      </th>
                      <th
                        class="sticky left-12 z-20 min-w-48 max-w-60 border-b border-r border-default bg-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Name of business function
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Planned capacity
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Category
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Expected MTD
                      </th>
                      <th
                        class="border-b border-l border-default px-3 py-2.5 text-right whitespace-nowrap"
                      >
                        Total staff
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 text-right whitespace-nowrap"
                      >
                        Staff required
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Recovery level
                      </th>
                      <th
                        class="min-w-56 border-b border-l border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Prioritization strategy
                      </th>
                      <th
                        class="min-w-56 border-b border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Outstanding strategy
                      </th>
                      <th
                        class="min-w-44 border-b border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Alternate site strategy
                      </th>
                      <th
                        class="border-b border-l border-default px-3 py-2.5 text-right whitespace-nowrap"
                      >
                        Current seats
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 text-right whitespace-nowrap"
                      >
                        Seats required
                      </th>
                      <th
                        class="border-b border-l border-default px-3 py-2.5 text-right whitespace-nowrap"
                      >
                        PC
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 text-right whitespace-nowrap"
                      >
                        Phone (Fixed Line)
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 text-right whitespace-nowrap"
                      >
                        Fax
                      </th>
                      <th
                        class="border-b border-default px-3 py-2.5 text-right whitespace-nowrap"
                      >
                        Copier
                      </th>
                      <th
                        class="min-w-36 border-b border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Others
                      </th>
                      <th
                        class="min-w-44 border-b border-l border-default px-3 py-2.5 whitespace-nowrap"
                      >
                        Vital record
                      </th>
                      <th
                        class="min-w-44 border-b border-default ps-3 pe-4 py-2.5 whitespace-nowrap"
                      >
                        Vital record location
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-if="!detail.functions.length">
                      <td
                        colspan="20"
                        class="px-4 py-6 text-center text-sm text-muted"
                      >
                        No business functions recorded.
                      </td>
                    </tr>
                    <tr
                      v-for="fn in detail.functions"
                      :key="`rec-${fn.seq_no}`"
                      :data-gap-target="gapKey('recovery-fn', fn.seq_no)"
                      class="group hover:bg-elevated/40"
                      :class="
                        activeGapRow === gapKey('recovery-fn', fn.seq_no)
                          ? 'gap-flash-row'
                          : ''
                      "
                    >
                      <td
                        class="sticky left-0 z-10 w-12 border-b border-default bg-default py-3 ps-4 pe-2 align-top tabular-nums text-muted group-hover:bg-elevated/40"
                      >
                        {{ fn.seq_no }}
                      </td>
                      <td
                        class="sticky left-12 z-10 min-w-48 max-w-60 border-b border-r border-default bg-default px-3 py-3 align-top font-medium text-highlighted group-hover:bg-elevated/40"
                      >
                        {{ fn.name }}
                      </td>
                      <td
                        class="border-b border-default px-3 py-3 align-top tabular-nums whitespace-nowrap"
                      >
                        {{ fn.planned_capacity }}
                      </td>
                      <td
                        class="border-b border-default px-3 py-3 align-top whitespace-nowrap"
                      >
                        <StatusBadge
                          :scale="biaCategory"
                          :value="fn.category"
                          size="sm"
                        />
                      </td>
                      <td
                        class="border-b border-default px-3 py-3 align-top whitespace-nowrap"
                      >
                        {{ fn.expected_mtd }}
                      </td>
                      <td
                        class="border-b border-l border-default px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                      >
                        {{ formatNumber(fn.total_staff, 0) }}
                      </td>
                      <td
                        :data-gap-target="
                          gapKey('recovery-cell', fn.seq_no, 'staff')
                        "
                        class="border-b border-default px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                        :class="
                          isGapTargetActive(
                            gapKey('recovery-cell', fn.seq_no, 'staff'),
                          )
                            ? 'gap-flash-cell'
                            : ''
                        "
                      >
                        <div class="inline-flex items-center justify-end gap-1">
                          <span
                            :class="
                              fn.total_staff > 0 &&
                              fn.required_staff > fn.total_staff
                                ? 'font-semibold text-warning'
                                : ''
                            "
                          >
                            {{ formatNumber(fn.required_staff, 0) }}
                          </span>
                          <UTooltip
                            v-if="
                              fn.total_staff > 0 &&
                              fn.required_staff > fn.total_staff
                            "
                            text="Required recovery staff exceeds total staff in the unit"
                          >
                            <UIcon
                              name="i-lucide-triangle-alert"
                              class="size-3.5 text-warning"
                            />
                          </UTooltip>
                        </div>
                      </td>
                      <td
                        class="border-b border-default px-3 py-3 align-top tabular-nums whitespace-nowrap"
                      >
                        {{ fn.recovery_level }}
                      </td>
                      <td
                        class="min-w-56 max-w-72 border-b border-l border-default px-3 py-3 align-top whitespace-pre-line text-xs leading-relaxed text-default"
                      >
                        {{ fn.prioritization_strategy || "—" }}
                      </td>
                      <td
                        class="min-w-56 max-w-72 border-b border-default px-3 py-3 align-top whitespace-pre-line text-xs leading-relaxed text-default"
                      >
                        {{ fn.outstanding_strategy || "—" }}
                      </td>
                      <td
                        :data-gap-target="
                          gapKey('recovery-cell', fn.seq_no, 'altsite')
                        "
                        class="min-w-44 border-b border-default px-3 py-3 align-top"
                        :class="
                          isGapTargetActive(
                            gapKey('recovery-cell', fn.seq_no, 'altsite'),
                          )
                            ? 'gap-flash-cell'
                            : ''
                        "
                      >
                        <div class="space-y-1">
                          <span class="block text-sm">{{
                            fn.alt_site_strategy
                          }}</span>
                          <UTooltip
                            v-if="altSiteOffRecommendation(fn)"
                            :text="`Workbook recommends for ${fn.category}: ${altSiteOffRecommendation(fn)}`"
                          >
                            <UBadge
                              color="warning"
                              variant="subtle"
                              size="xs"
                              label="Outside category guidance"
                            />
                          </UTooltip>
                        </div>
                      </td>
                      <td
                        class="border-b border-l border-default px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                      >
                        <UTooltip
                          v-if="isWfhStrategy(fn)"
                          text="Alternate-site resource requirements exclude Work from Home (WFH)"
                        >
                          <UBadge
                            color="neutral"
                            variant="subtle"
                            size="xs"
                            label="WFH"
                          />
                        </UTooltip>
                        <span v-else>{{
                          formatNumber(fn.bcp_seats_current, 0)
                        }}</span>
                      </td>
                      <td
                        :data-gap-target="
                          gapKey('recovery-cell', fn.seq_no, 'seats')
                        "
                        class="border-b border-default px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                        :class="
                          isGapTargetActive(
                            gapKey('recovery-cell', fn.seq_no, 'seats'),
                          )
                            ? 'gap-flash-cell'
                            : ''
                        "
                      >
                        <span v-if="isWfhStrategy(fn)" class="text-muted"
                          >—</span
                        >
                        <span
                          v-else
                          :class="
                            fn.bcp_seats_current < fn.bcp_seats_required
                              ? 'font-semibold text-error'
                              : ''
                          "
                        >
                          {{ formatNumber(fn.bcp_seats_required, 0) }}
                          <template
                            v-if="fn.bcp_seats_current < fn.bcp_seats_required"
                          >
                            (-{{
                              fn.bcp_seats_required - fn.bcp_seats_current
                            }})
                          </template>
                        </span>
                      </td>
                      <td
                        class="border-b border-l border-default px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                      >
                        <span v-if="isWfhStrategy(fn)" class="text-muted"
                          >—</span
                        >
                        <span v-else>{{
                          formatNumber(fn.equipment?.pc ?? 0, 0)
                        }}</span>
                      </td>
                      <td
                        class="border-b border-default px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                      >
                        <span v-if="isWfhStrategy(fn)" class="text-muted"
                          >—</span
                        >
                        <span v-else>{{
                          formatNumber(fn.equipment?.phone ?? 0, 0)
                        }}</span>
                      </td>
                      <td
                        class="border-b border-default px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                      >
                        <span v-if="isWfhStrategy(fn)" class="text-muted"
                          >—</span
                        >
                        <span v-else>{{
                          formatNumber(fn.equipment?.fax ?? 0, 0)
                        }}</span>
                      </td>
                      <td
                        class="border-b border-default px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                      >
                        <span v-if="isWfhStrategy(fn)" class="text-muted"
                          >—</span
                        >
                        <span v-else>{{
                          formatNumber(fn.equipment?.copier ?? 0, 0)
                        }}</span>
                      </td>
                      <td
                        class="min-w-36 max-w-56 border-b border-default px-3 py-3 align-top text-xs text-muted"
                      >
                        <span v-if="isWfhStrategy(fn)">Excluded (WFH)</span>
                        <span v-else>{{ fn.equipment?.others || "—" }}</span>
                      </td>
                      <td
                        :data-gap-target="
                          gapKey('recovery-cell', fn.seq_no, 'vital')
                        "
                        class="min-w-44 max-w-60 border-b border-l border-default px-3 py-3 align-top"
                        :class="
                          isGapTargetActive(
                            gapKey('recovery-cell', fn.seq_no, 'vital'),
                          )
                            ? 'gap-flash-cell'
                            : ''
                        "
                      >
                        <UBadge
                          v-if="
                            fn.category === 'Business Critical' &&
                            (!fn.vital_record || fn.vital_record === '—')
                          "
                          color="error"
                          variant="subtle"
                          size="sm"
                          label="Vital record required"
                        />
                        <span v-else class="font-medium text-highlighted">{{
                          fn.vital_record
                        }}</span>
                      </td>
                      <td
                        class="min-w-44 max-w-60 border-b border-default ps-3 pe-4 py-3 align-top"
                      >
                        <UBadge
                          v-if="
                            fn.category === 'Business Critical' &&
                            (!fn.vital_record_location ||
                              fn.vital_record_location === '—')
                          "
                          color="error"
                          variant="subtle"
                          size="sm"
                          label="Storage location required"
                        />
                        <span v-else class="text-muted">{{
                          fn.vital_record_location
                        }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </UCard>
          </div>

          <div v-show="functionPart === 'timings'" class="space-y-6">
            <UCard :ui="{ body: 'p-0 sm:p-0' }">
              <div
                class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4"
              >
                <p class="text-sm text-muted">
                  Part 4: critical timing, frequency and activities that must be
                  performed at the deadline.
                </p>
                <UButton
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-file-spreadsheet"
                  label="Export to Excel"
                  :loading="
                    sectionExporter.busy.value &&
                    activeExportSection === 'timings'
                  "
                  :disabled="sectionExporter.busy.value"
                  @click="exportDetailSection('timings')"
                />
              </div>
              <UTable
                :data="detail.functions"
                :columns="timingColumns"
                :ui="{
                  th: 'first:ps-4 last:pe-4 whitespace-nowrap',
                  td: 'first:ps-4 last:pe-4 align-top',
                }"
              >
                <template #name-cell="{ row }">
                  <span class="font-medium text-highlighted">{{
                    row.original.name
                  }}</span>
                </template>
                <template #category-cell="{ row }">
                  <StatusBadge
                    :scale="biaCategory"
                    :value="row.original.category"
                    size="sm"
                  />
                </template>
                <template #description-cell="{ row }">
                  <p class="max-w-md whitespace-normal text-muted">
                    {{ row.original.description || "—" }}
                  </p>
                </template>
                <template #critical_activity-cell="{ row }">
                  <p class="max-w-md whitespace-normal">
                    {{ row.original.critical_activity || "—" }}
                  </p>
                </template>
              </UTable>
            </UCard>
          </div>
        </div>
      </template>

      <template #approval>
        <div class="mt-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm text-muted">
              Management attestation, approval sign-off steps, review comments,
              and approval history.
            </p>
            <UButton
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-file-spreadsheet"
              label="Export to Excel"
              :loading="
                sectionExporter.busy.value && activeExportSection === 'signoff'
              "
              :disabled="sectionExporter.busy.value"
              @click="exportDetailSection('signoff')"
            />
          </div>
          <UCard v-if="detail.guides?.attestation">
            <template #header>
              <h2 class="text-base font-semibold text-highlighted">
                Management attestation (Config
                {{ detail.config_version || "active" }})
              </h2>
            </template>
            <p class="whitespace-pre-line text-xs leading-relaxed text-muted">
              {{ detail.guides.attestation }}
            </p>
          </UCard>
          <div class="grid gap-4 sm:grid-cols-2">
            <UCard v-for="step in detail.signoffs" :key="step.role">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="text-xs uppercase tracking-wide text-muted">
                    {{ step.label }}
                  </p>
                  <p class="mt-0.5 text-sm font-semibold text-highlighted">
                    {{ step.title }}
                  </p>
                  <p class="mt-2 text-sm text-default">
                    {{ step.signer_name }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ step.signer_title }}
                  </p>
                  <p v-if="step.signed_at" class="mt-2 text-xs text-muted">
                    Signed {{ formatDateTime(step.signed_at) }}
                  </p>
                  <p v-if="step.decision_note" class="mt-1 text-xs text-error">
                    Note: {{ step.decision_note }}
                  </p>
                </div>
                <StatusBadge
                  :scale="signoffStatus"
                  :value="step.status"
                  size="sm"
                />
              </div>
            </UCard>
          </div>

          <UCard v-if="detail.comments?.length">
            <template #header>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-base font-semibold text-highlighted">
                  Review comments
                </h2>
                <span class="text-xs text-muted">{{
                  plural(detail.comments.length, "comment")
                }}</span>
              </div>
            </template>
            <ul class="divide-y divide-default text-sm">
              <li
                v-for="comment in detail.comments"
                :key="comment.id"
                class="space-y-1 py-3"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge
                      color="neutral"
                      variant="subtle"
                      size="xs"
                      :label="commentTabLabel(comment.tab)"
                    />
                    <span class="font-medium text-highlighted">{{
                      comment.author || "Approver"
                    }}</span>
                    <span v-if="comment.role_title" class="text-xs text-muted"
                      >· {{ comment.role_title }}</span
                    >
                  </div>
                  <span
                    v-if="comment.created_at"
                    class="text-xs text-muted whitespace-nowrap"
                  >
                    {{ formatDateTime(comment.created_at) }}
                  </span>
                </div>
                <p class="whitespace-pre-line text-sm text-default">
                  {{ comment.body }}
                </p>
              </li>
            </ul>
          </UCard>

          <UCard v-if="detail.events?.length">
            <template #header>
              <h2 class="text-base font-semibold text-highlighted">
                Approval &amp; reminder history
              </h2>
            </template>
            <ul class="divide-y divide-default text-sm">
              <li
                v-for="(ev, idx) in detail.events"
                :key="idx"
                class="flex flex-wrap items-start justify-between gap-2 py-2.5"
              >
                <div class="min-w-0 space-y-0.5">
                  <p class="font-medium text-highlighted capitalize">
                    {{ ev.action.replaceAll("_", " ")
                    }}<template v-if="ev.role_title">
                      · {{ ev.role_title }}
                    </template>
                  </p>
                  <p v-if="ev.note || ev.actor" class="text-xs text-muted">
                    <template v-if="ev.actor">
                      {{ ev.actor }}
                    </template>
                    <template v-if="ev.actor && ev.note"> — </template>
                    <template v-if="ev.note">
                      {{ ev.note }}
                    </template>
                  </p>
                </div>
                <span
                  v-if="ev.created_at"
                  class="text-xs text-muted whitespace-nowrap"
                >
                  {{ formatDateTime(ev.created_at) }}
                </span>
              </li>
            </ul>
          </UCard>
        </div>
      </template>

      <template #appendix>
        <div class="mt-4 space-y-6">
          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <div class="space-y-3 border-b border-default p-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-base font-semibold text-highlighted">
                    Business Function Criticality Summary
                  </h2>
                  <p class="text-xs text-muted">
                    For BCM use only: overview of Business Functions&apos;
                    Criticality and Expected MTD (automatically propagated from
                    Part 1 &amp; Part 2a).
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <UBadge
                    color="neutral"
                    variant="subtle"
                    size="sm"
                    label="For BCM Use Only"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="sm"
                    icon="i-lucide-file-spreadsheet"
                    label="Export section summary"
                    :loading="
                      sectionExporter.busy.value &&
                      activeExportSection === 'appendix'
                    "
                    :disabled="sectionExporter.busy.value"
                    @click="exportDetailSection('appendix')"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="sm"
                    icon="i-lucide-file-spreadsheet"
                    :label="
                      appendixPicked.length
                        ? `Export ${appendixPicked.length} selected to Excel`
                        : 'Export selected to Excel'
                    "
                    :disabled="!appendixPicked.length"
                    :loading="exporter.busy.value"
                    @click="exportAppendixFunctions(appendixPicked)"
                  />
                  <UButton
                    size="sm"
                    icon="i-lucide-file-spreadsheet"
                    label="Export all to Excel"
                    :disabled="!detail.functions.length"
                    :loading="exporter.busy.value"
                    @click="exportAppendixFunctions()"
                  />
                </div>
              </div>
              <div
                class="grid gap-3 rounded-lg border border-default bg-elevated/40 p-3 text-xs sm:grid-cols-4"
              >
                <div>
                  <span class="text-muted">Sub-directorate:</span>
                  <p class="mt-0.5 font-medium text-highlighted">
                    {{ detail.group.sub_directorate }}
                  </p>
                </div>
                <div>
                  <span class="text-muted">Group:</span>
                  <p class="mt-0.5 font-medium text-highlighted">
                    {{ detail.group.name }}
                  </p>
                </div>
                <div>
                  <span class="text-muted">Highest category:</span>
                  <div class="mt-1">
                    <StatusBadge
                      v-if="detail.highest_category"
                      :scale="biaCategory"
                      :value="detail.highest_category"
                      size="sm"
                    />
                    <span v-else class="text-muted">—</span>
                  </div>
                </div>
                <div>
                  <span class="text-muted">Shortest Expected MTD:</span>
                  <p class="mt-0.5 font-medium text-highlighted">
                    {{ detail.shortest_mtd || "—" }}
                  </p>
                </div>
              </div>
            </div>
            <UTable
              :data="detail.functions"
              :columns="appendixColumns"
              :ui="{
                th: 'first:ps-4 last:pe-4 whitespace-nowrap',
                td: 'first:ps-4 last:pe-4 align-top',
              }"
            >
              <template #select-header>
                <UCheckbox
                  :model-value="
                    allAppendixPicked
                      ? true
                      : appendixPicked.length
                        ? 'indeterminate'
                        : false
                  "
                  aria-label="Select every function"
                  :disabled="!detail.functions.length"
                  @update:model-value="toggleAllAppendix($event === true)"
                />
              </template>
              <template #select-cell="{ row }">
                <UCheckbox
                  :model-value="appendixPicked.includes(row.original.seq_no)"
                  :aria-label="`Select ${row.original.name}`"
                  @update:model-value="
                    toggleAppendixPick(row.original.seq_no, $event === true)
                  "
                />
              </template>
              <template #name-cell="{ row }">
                <NuxtLink
                  :to="biancaReportPath(detail.id, row.original.seq_no)"
                  class="font-medium text-primary hover:underline"
                >
                  {{ row.original.name }}
                </NuxtLink>
              </template>
              <template #category-cell="{ row }">
                <StatusBadge
                  :scale="biaCategory"
                  :value="row.original.category"
                  size="sm"
                />
              </template>
              <template #actions-cell="{ row }">
                <div class="flex justify-end">
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-file-spreadsheet"
                    label="Excel"
                    :aria-label="`Export ${row.original.name} to Excel`"
                    :disabled="exporter.busy.value"
                    @click="exportAppendixFunctions([row.original.seq_no])"
                  />
                </div>
              </template>
            </UTable>
          </UCard>

          <UCard>
            <template #header>
              <h2 class="text-base font-semibold text-highlighted">
                Group Organisation Structure (RA Questionnaire Attachment)
              </h2>
            </template>
            <div
              v-if="detail.org_structure"
              class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default p-3.5 text-sm"
            >
              <div class="flex items-center gap-3 min-w-0">
                <UIcon
                  name="i-lucide-paperclip"
                  class="size-5 shrink-0 text-muted"
                />
                <div class="min-w-0">
                  <p class="truncate font-medium text-highlighted">
                    {{ detail.org_structure.filename }}
                  </p>
                  <p class="text-xs text-muted">
                    {{ formatFileSize(detail.org_structure.size) }}
                    <template v-if="detail.org_structure.uploaded_by">
                      · Uploaded by {{ detail.org_structure.uploaded_by }}
                    </template>
                    <template v-if="detail.org_structure.uploaded_at">
                      · {{ formatDateTime(detail.org_structure.uploaded_at) }}
                    </template>
                  </p>
                </div>
              </div>
              <UButton
                :to="detail.org_structure.url"
                external
                download
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-download"
                label="Download"
              />
            </div>
            <p v-else class="text-sm text-muted">
              No organisation structure file attached to this BIA.
            </p>
          </UCard>
        </div>
      </template>
    </UTabs>
  </AppPage>
</template>

<style scoped>
@keyframes gap-flash-fade {
  0% {
    background-color: rgba(239, 68, 68, 0.22);
    box-shadow:
      inset 0 0 0 2px rgba(245, 158, 11, 0.85),
      0 0 0 3px rgba(239, 68, 68, 0.2);
  }
  25% {
    background-color: rgba(245, 158, 11, 0.22);
    box-shadow:
      inset 0 0 0 2px rgba(239, 68, 68, 0.7),
      0 0 0 3px rgba(245, 158, 11, 0.16);
  }
  65% {
    background-color: rgba(245, 158, 11, 0.1);
    box-shadow:
      inset 0 0 0 1px rgba(245, 158, 11, 0.35),
      0 0 0 0 transparent;
  }
  100% {
    background-color: transparent;
    box-shadow:
      inset 0 0 0 0 transparent,
      0 0 0 0 transparent;
  }
}

@keyframes gap-flash-row-fade {
  0% {
    box-shadow:
      inset 0 0 0 9999px rgba(239, 68, 68, 0.16),
      inset 0 1px 0 rgba(245, 158, 11, 0.85),
      inset 0 -1px 0 rgba(245, 158, 11, 0.85);
  }
  25% {
    box-shadow:
      inset 0 0 0 9999px rgba(245, 158, 11, 0.16),
      inset 0 1px 0 rgba(239, 68, 68, 0.65),
      inset 0 -1px 0 rgba(239, 68, 68, 0.65);
  }
  65% {
    box-shadow:
      inset 0 0 0 9999px rgba(245, 158, 11, 0.08),
      inset 0 1px 0 rgba(245, 158, 11, 0.25),
      inset 0 -1px 0 rgba(245, 158, 11, 0.25);
  }
  100% {
    box-shadow:
      inset 0 0 0 9999px transparent,
      inset 0 1px 0 transparent,
      inset 0 -1px 0 transparent;
  }
}

@keyframes gap-flash-cell-fade {
  0% {
    box-shadow:
      inset 0 0 0 9999px rgba(239, 68, 68, 0.24),
      inset 0 0 0 2px rgba(245, 158, 11, 0.9);
  }
  25% {
    box-shadow:
      inset 0 0 0 9999px rgba(245, 158, 11, 0.24),
      inset 0 0 0 2px rgba(239, 68, 68, 0.75);
  }
  65% {
    box-shadow:
      inset 0 0 0 9999px rgba(245, 158, 11, 0.12),
      inset 0 0 0 1px rgba(245, 158, 11, 0.35);
  }
  100% {
    box-shadow:
      inset 0 0 0 9999px transparent,
      inset 0 0 0 0 transparent;
  }
}

:deep(.gap-flash-box) {
  animation: gap-flash-fade 3s ease-out forwards;
}

:deep(tr.gap-flash-row > td) {
  animation: gap-flash-row-fade 3s ease-out forwards;
}

:deep(td.gap-flash-cell) {
  animation: gap-flash-cell-fade 3s ease-out forwards;
}
</style>
