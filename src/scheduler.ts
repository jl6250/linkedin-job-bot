import cron from "node-cron";
import { config } from "./config.js";
import { runScheduledJob } from "./jobRun.js";

export function startScheduler(): void {
  const schedule = config.cronSchedule;
  if (!cron.validate(schedule)) {
    throw new Error(`Invalid CRON_SCHEDULE: ${schedule}`);
  }

  console.log(`[scheduler] Cron: "${schedule}" TZ=${process.env.TZ ?? "(system)"}`);

  cron.schedule(
    schedule,
    async () => {
      console.log("[scheduler] tick", new Date().toISOString());
      try {
        await runScheduledJob();
      } catch (e) {
        console.error("[scheduler] job failed", e);
      }
    },
    { timezone: process.env.TZ }
  );
}
