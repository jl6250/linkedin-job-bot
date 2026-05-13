import type {
  NormalizedJob,
  FilterStats,
  GeoPriority,
  WorkMode,
} from "./types.js";

// ─── Stage 1: Title Relevance (mandatory) ───────────────────────────────────

const TITLE_KEYWORDS = [
  "hrbp",
  "hrm",
  "hrd",
  "人力资源高级管理",
  "human resources",
  "people operations",
  "people & culture",
  "people and culture",
  "people partner",
  "talent acquisition",
  "talent partner",
  "recruiter",
  "personnel",
  "people consultant",
  "senior hr",
  "hr director",
  "hr manager",
  "hr business partner",
  "head of hr",
  "head of people",
  "chief people officer",
  "chief hr officer",
  "vp hr",
  "vp of hr",
  "vp people",
  "hr generalist",
  "hr lead",
  "hr specialist",
  "hr officer",
  "hr supervisor",
];

function matchesTitleKeyword(title: string): boolean {
  const lower = title.toLowerCase();
  return TITLE_KEYWORDS.some((k) => lower.includes(k));
}

// ─── Stage 2: Salary Range (hard filter) ────────────────────────────────────

const SALARY_FLOOR_USD = 4000;
const SALARY_CEIL_USD = 12000;

function passesSalaryFilter(job: NormalizedJob): boolean {
  if (job.salaryUnspecified) return true;

  if (job.salaryMaxUsd !== null && job.salaryMaxUsd < SALARY_FLOOR_USD)
    return false;
  if (job.salaryMinUsd !== null && job.salaryMinUsd > SALARY_CEIL_USD)
    return false;

  return true;
}

// ─── Pipeline ───────────────────────────────────────────────────────────────

export function runFilterPipeline(jobs: NormalizedJob[]): {
  filtered: NormalizedJob[];
  stats: FilterStats;
} {
  const stats: FilterStats = {
    total: jobs.length,
    afterStage1: 0,
    afterStage2: 0,
    geoBreakdown: { P0: 0, P1: 0, P2: 0 },
    modeBreakdown: { Remote: 0, "On-site": 0, Hybrid: 0, Unknown: 0 },
  };

  // Stage 1 — title relevance
  let result = jobs.filter((j) => matchesTitleKeyword(j.cleanTitle));
  stats.afterStage1 = result.length;
  console.log(
    `[filter] Stage 1 (title relevance): ${jobs.length} → ${result.length}`,
  );

  // Stage 2 — salary range
  result = result.filter(passesSalaryFilter);
  stats.afterStage2 = result.length;
  console.log(
    `[filter] Stage 2 (salary ~$${SALARY_FLOOR_USD}–$${SALARY_CEIL_USD}/mo): ${stats.afterStage1} → ${result.length}`,
  );

  // Stage 3 — geo classification (tag only, no discard)
  for (const j of result) stats.geoBreakdown[j.geo]++;
  console.log(
    `[filter] Stage 3 (geo): P0=${stats.geoBreakdown.P0} P1=${stats.geoBreakdown.P1} P2=${stats.geoBreakdown.P2}`,
  );

  // Stage 4 — work mode classification (tag only, no discard)
  for (const j of result) stats.modeBreakdown[j.workMode]++;
  console.log(
    `[filter] Stage 4 (mode): Remote=${stats.modeBreakdown.Remote} On-site=${stats.modeBreakdown["On-site"]} Hybrid=${stats.modeBreakdown.Hybrid} Unknown=${stats.modeBreakdown.Unknown}`,
  );

  return { filtered: result, stats };
}
