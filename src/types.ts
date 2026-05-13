export type GeoPriority = "P0" | "P1" | "P2";
export type WorkMode = "Remote" | "On-site" | "Hybrid" | "Unknown";

export interface RawJob {
  title: string;
  href: string;
  company: string;
  location: string;
  salaryText: string;
  workModeText: string;
}

export interface NormalizedJob {
  title: string;
  cleanTitle: string;
  href: string;
  company: string;
  location: string;
  salaryText: string;
  salaryMinUsd: number | null;
  salaryMaxUsd: number | null;
  salaryUnspecified: boolean;
  workMode: WorkMode;
  geo: GeoPriority;
  country: string;
}

export interface ScoredJob extends NormalizedJob {
  score: number;
  breakdown: {
    title: number;
    salary: number;
    geo: number;
    workMode: number;
  };
  grade: "A" | "B" | "C";
}

export interface FilterStats {
  total: number;
  afterStage1: number;
  afterStage2: number;
  geoBreakdown: Record<GeoPriority, number>;
  modeBreakdown: Record<WorkMode, number>;
}
