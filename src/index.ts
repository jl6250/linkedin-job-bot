import { assertTelegramConfigured, config } from "./config.js";
import { startScheduler } from "./scheduler.js";
import { runScheduledJob } from "./jobRun.js";

async function main() {
  assertTelegramConfigured();

  if (!config.linkedInJobsSearchUrl) {
    console.warn("[warn] LINKEDIN_JOBS_SEARCH_URL is empty — scheduled runs will only notify about missing URL.");
  }

  if (process.env.STARTUP_RUN !== "false") {
    await runScheduledJob().catch((e) => console.error("[startup] first run failed", e));
  }
  startScheduler();
  console.log("[index] Scheduler started. Press Ctrl+C to exit.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
