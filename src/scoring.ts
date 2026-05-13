import type { NormalizedJob, ScoredJob } from "./types.js";

// ─── Weight Table ───────────────────────────────────────────────────────────
//
//  Dimension      Max   Condition
//  ─────────      ───   ─────────
//  Title match     30   exact core keyword → 30, partial → 25
//  Salary  A       35   monthly 6 000 – 9 000 USD
//  Salary  B       20   monthly 5 000 – 6 000 USD or unspecified
//  Geo priority    25   P0 (Dubai / Philippines)
//  Work mode       10   Remote / Hybrid / On-site / Unknown
//  ─────────      ───
//  Total          100

const EXACT_KEYWORDS = ["hrbp", "hrm", "hrd", "人力资源高级管理"];

function scoreTitleMatch(cleanTitle: string): number {
  const lower = cleanTitle.toLowerCase();
  if (EXACT_KEYWORDS.some((k) => lower.includes(k))) return 30;
  return 25;
}

function scoreSalary(job: NormalizedJob): number {
  if (job.salaryUnspecified) return 20;

  const mid =
    ((job.salaryMinUsd ?? 0) + (job.salaryMaxUsd ?? job.salaryMinUsd ?? 0)) / 2;

  if (mid >= 6000 && mid <= 9000) return 35;
  if (mid >= 5000 && mid < 6000) return 20;

  return 10;
}

function scoreGeo(job: NormalizedJob): number {
  if (job.geo === "P0") return 25;
  if (job.geo === "P1") return 10;
  return 0;
}

function scoreWorkMode(job: NormalizedJob): number {
  switch (job.workMode) {
    case "Remote":
      return 10;
    case "Hybrid":
      return 7;
    case "On-site":
      return 5;
    default:
      return 3;
  }
}

// ─── Public API ─────────────────────────────────────────────────────────────

export function scoreAndRank(jobs: NormalizedJob[]): ScoredJob[] {
  const scored: ScoredJob[] = jobs.map((job) => {
    const t = scoreTitleMatch(job.cleanTitle);
    const s = scoreSalary(job);
    const g = scoreGeo(job);
    const w = scoreWorkMode(job);
    const total = t + s + g + w;

    let grade: "A" | "B" | "C";
    if (total >= 75) grade = "A";
    else if (total >= 50) grade = "B";
    else grade = "C";

    return { ...job, score: total, breakdown: { title: t, salary: s, geo: g, workMode: w }, grade };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}
