import "dotenv/config";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");

export type JobFilters = {
  keywords?: string[];
  locations?: string[];
  remoteOnly?: boolean;
  maxAgeDays?: number;
  companyBlocklist?: string[];
};

function loadFilters(): JobFilters {
  const path = join(projectRoot, "config", "filters.json");
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, "utf-8")) as JobFilters;
  } catch {
    return {};
  }
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v?.trim()) throw new Error(`Missing required env: ${name}`);
  return v.trim();
}

function intEnv(name: string, fallback: number): number {
  const v = process.env[name]?.trim();
  if (!v) return fallback;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const config = {
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID?.trim() ?? "",
  cronSchedule: process.env.CRON_SCHEDULE?.trim() || "0 10 * * *",
  headless: process.env.HEADLESS !== "false",
  linkedInJobsSearchUrl: process.env.LINKEDIN_JOBS_SEARCH_URL?.trim() ?? "",
  linkedInUserDataDir: process.env.LINKEDIN_USER_DATA_DIR?.trim() ?? "",
  maxJobsPerRun: intEnv("MAX_JOBS_PER_RUN", 15),
  deduplicateJobs: process.env.DEDUPLICATE_JOBS !== "false",
  telegramDisableLinkPreview:
    process.env.TELEGRAM_DISABLE_LINK_PREVIEW !== "false",
  sendSchedulerPing: process.env.SEND_SCHEDULER_PING === "true",
  playwrightIgnoreHttpsErrors:
    process.env.PLAYWRIGHT_IGNORE_HTTPS_ERRORS === "true",
  playwrightChannel: process.env.PLAYWRIGHT_CHANNEL?.trim() || "",

  /** 是否逐条点击职位并抓取详情面板（薪资/地点/工作模式），较慢但数据更丰富 */
  scrapeJobDetails: process.env.SCRAPE_JOB_DETAILS !== "false",

  filters: loadFilters(),
};

export function assertTelegramConfigured(): void {
  requireEnv("TELEGRAM_BOT_TOKEN");
  requireEnv("TELEGRAM_CHAT_ID");
}
