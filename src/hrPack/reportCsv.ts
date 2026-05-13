import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { OutreachRow } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..", "..");
const DEFAULT_PATH = join(projectRoot, "reports", "outreach-report.csv");

function escapeCsvField(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function appendOutreachReport(row: OutreachRow, filePath: string = DEFAULT_PATH): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const header = "公司名称,职位名称,所用简历,招聘负责人姓名,是否要求中文\n";
  if (!existsSync(filePath)) {
    appendFileSync(filePath, "\uFEFF" + header, "utf-8");
  }
  const line = [
    escapeCsvField(row.company),
    escapeCsvField(row.jobTitle),
    escapeCsvField(row.resumeFile),
    escapeCsvField(row.hiringManagerName),
    row.mandarinRequired,
  ].join(",");
  appendFileSync(filePath, line + "\n", "utf-8");
}
