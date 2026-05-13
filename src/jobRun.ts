import { config } from "./config.js";
import { scrapeJobListings, withLinkedInPage } from "./linkedinSession.js";
import {
  buildScoredJobsDigest,
  buildFilterSummaryHtml,
  escapeHtml,
  sendTelegramMessage,
} from "./telegram.js";
import { filterUnseenJobs, rememberJobIds } from "./jobDedup.js";
import { getExchangeRates } from "./exchangeRate.js";
import { normalizeJobs } from "./normalize.js";
import { runFilterPipeline } from "./filterPipeline.js";
import { scoreAndRank } from "./scoring.js";
import type { ScoredJob } from "./types.js";

const BATCH = 8;

export async function runScheduledJob(): Promise<void> {
  const started = new Date().toISOString();
  console.log("[job] run start", started);

  if (config.sendSchedulerPing) {
    await sendTelegramMessage(
      `🤖 <b>linkedin-job-bot</b> 定时任务开始\n<code>${escapeHtml(started)}</code>`,
      { parse_mode: "HTML" },
    ).catch(() => undefined);
  }

  const url = config.linkedInJobsSearchUrl;
  if (!url) {
    console.error("[job] missing LINKEDIN_JOBS_SEARCH_URL");
    await sendTelegramMessage(
      "⚠️ 未设置 LINKEDIN_JOBS_SEARCH_URL。请在 .env 中填入你在浏览器里复制出来的职位搜索页完整 URL。",
    );
    return;
  }

  // ── Phase 1: Fetch exchange rates ──
  console.log("[job] fetching exchange rates…");
  const rates = await getExchangeRates();

  // ── Phase 2: Scrape ──
  console.log(
    "[job] launching Playwright & loading LinkedIn (may take 1–3 min)…",
  );
  const rawJobs = await withLinkedInPage(async (page) => {
    return scrapeJobListings(page, url);
  });
  console.log("[job] raw jobs scraped:", rawJobs.length);

  // ── Phase 3: Normalize ──
  const normalized = normalizeJobs(rawJobs, rates);
  console.log("[job] normalized:", normalized.length);

  // ── Phase 4: Four-stage filter pipeline ──
  const { filtered, stats } = runFilterPipeline(normalized);
  console.log("[job] after filter pipeline:", filtered.length);

  // ── Phase 5: Score & rank ──
  let scored = scoreAndRank(filtered);
  console.log("[job] scored and ranked:", scored.length);

  // ── Phase 6: Dedup ──
  if (config.deduplicateJobs) {
    const { unseen } = filterUnseenJobs(scored);
    scored = unseen as ScoredJob[];
    console.log("[job] after dedup:", scored.length);
  }

  scored = scored.slice(0, config.maxJobsPerRun);

  // ── Phase 7: Notify ──
  const tz = process.env.TZ;
  const dateStr = new Date().toLocaleString("zh-CN", {
    timeZone: tz || undefined,
  });

  if (scored.length === 0) {
    console.log("[job] nothing to push — sending empty notice to Telegram");
    const zeroCrawl = stats.total === 0;
    await sendTelegramMessage(
      [
        `📭 <b>职位推送</b> <code>${escapeHtml(dateStr)}</code>`,
        "",
        buildFilterSummaryHtml(stats),
        "",
        "暂无符合条件的新职位。",
        "",
        zeroCrawl
          ? [
              "<b>抓取为 0</b> 时优先排查：",
              "① 办公网/防火墙是否拦截 LinkedIn（本机可打开 <code>logs/linkedin-scrape-diagnostics.txt</code> 与 <code>logs/linkedin-scrape-last.png</code> 看是否出现 FortiGate、Application Blocked 等字样）；",
              "② 会话失效：在项目目录执行 <code>HEADLESS=false npm run once</code>，在弹出浏览器中重新登录；",
              "③ 可尝试 <code>PLAYWRIGHT_CHANNEL=chrome</code> 使用本机 Chrome 内核后再 <code>npm run build</code> 并重启 PM2。",
            ].join("\n")
          : "提示：首次请运行 <code>HEADLESS=false npm run once</code>，在弹出浏览器中手动登录 LinkedIn；本工具不执行自动登录与自动投递。",
      ].join("\n"),
      { parse_mode: "HTML" },
    );
    console.log("[job] run done (empty)");
    return;
  }

  console.log("[job] sending Telegram:", scored.length, "job(s)");
  const totalBatches = Math.ceil(scored.length / BATCH);
  for (let b = 0; b < totalBatches; b++) {
    const chunk = scored.slice(b * BATCH, (b + 1) * BATCH);
    const partLabel =
      totalBatches > 1 ? ` <i>(${b + 1}/${totalBatches})</i>` : "";
    const header = [
      `📋 <b>职位推荐</b>${partLabel}`,
      `<code>${escapeHtml(dateStr)}</code>`,
      buildFilterSummaryHtml(stats),
    ].join("\n");
    const html = buildScoredJobsDigest(chunk, header);
    await sendTelegramMessage(html, { parse_mode: "HTML" });
  }

  rememberJobIds(scored);
  console.log("[job] run done, telegram batches:", totalBatches);
}
