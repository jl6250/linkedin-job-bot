/**
 * 单次执行（调试）：npx tsx src/runOnce.ts
 */
import { assertTelegramConfigured } from "./config.js";
import { runScheduledJob } from "./jobRun.js";

assertTelegramConfigured();
runScheduledJob().catch((e) => {
  console.error(e);
  process.exit(1);
});
