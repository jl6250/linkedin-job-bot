import { config } from "./config.js";
import type { ScoredJob, FilterStats } from "./types.js";

const API = "https://api.telegram.org";

export type SendMessageOptions = {
  parse_mode?: "HTML" | "Markdown" | "MarkdownV2";
  disable_web_page_preview?: boolean;
};

export async function sendTelegramMessage(
  text: string,
  options: SendMessageOptions = {},
): Promise<void> {
  const token = config.telegramBotToken;
  const chatId = config.telegramChatId;
  if (!token || !chatId) {
    console.error(
      "[telegram] TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID missing — no push. Fix .env and restart PM2.",
    );
    return;
  }

  const url = `${API}/bot${token}/sendMessage`;
  const body: Record<string, unknown> = {
    chat_id: chatId,
    text,
    disable_web_page_preview:
      options.disable_web_page_preview ?? config.telegramDisableLinkPreview,
  };
  if (options.parse_mode) body.parse_mode = options.parse_mode;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });

  const data = (await res.json()) as { ok?: boolean; description?: string };
  if (!res.ok || !data.ok) {
    throw new Error(
      `Telegram API error: ${res.status} ${data.description ?? res.statusText}`,
    );
  }
  console.log("[telegram] sendMessage ok, chars:", text.length);
}

const TG_MAX = 4000;

export async function sendTelegramMessageChunks(
  text: string,
  options: SendMessageOptions = {},
): Promise<void> {
  if (text.length <= TG_MAX) {
    await sendTelegramMessage(text, options);
    return;
  }
  const parts: string[] = [];
  for (let i = 0; i < text.length; i += TG_MAX) {
    parts.push(text.slice(i, i + TG_MAX));
  }
  for (let p = 0; p < parts.length; p++) {
    const prefix = parts.length > 1 ? `[${p + 1}/${parts.length}]\n` : "";
    await sendTelegramMessage(prefix + parts[p], options);
  }
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function escapeHrefAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

// ─── Grade Badges ───────────────────────────────────────────────────────────

const GRADE_ICON: Record<string, string> = {
  A: "🟢",
  B: "🟡",
  C: "⚪",
};

function salaryLabel(job: ScoredJob): string {
  if (job.salaryUnspecified) return "面议";
  if (job.salaryText) return escapeHtml(job.salaryText);
  const parts: string[] = [];
  if (job.salaryMinUsd !== null) parts.push(`$${job.salaryMinUsd.toLocaleString()}`);
  if (job.salaryMaxUsd !== null && job.salaryMaxUsd !== job.salaryMinUsd)
    parts.push(`$${job.salaryMaxUsd.toLocaleString()}`);
  return parts.join(" – ") + "/mo" || "面议";
}

function workModeIcon(mode: string): string {
  switch (mode) {
    case "Remote":
      return "🏠";
    case "On-site":
      return "🏢";
    case "Hybrid":
      return "🔀";
    default:
      return "❓";
  }
}

function geoFlag(job: ScoredJob): string {
  const tag = job.geo === "P0" ? " ⭐P0" : job.geo === "P1" ? " P1" : "";
  return tag;
}

// ─── Build Digest ───────────────────────────────────────────────────────────

export function buildScoredJobsDigest(
  jobs: ScoredJob[],
  headerHtml: string,
): string {
  const lines = jobs.map((j, i) => {
    const badge = GRADE_ICON[j.grade] ?? "⚪";
    const parts = [
      `${i + 1}. ${badge} <b>${j.grade}级 ${j.score}分</b>`,
      `<a href="${escapeHrefAttr(j.href)}">${escapeHtml(j.cleanTitle || j.title)}</a>`,
    ];
    if (j.company) parts.push(`🏢 ${escapeHtml(j.company)}`);

    const locParts: string[] = [];
    if (j.country && j.country !== "Unknown") locParts.push(escapeHtml(j.country));
    locParts.push(`${workModeIcon(j.workMode)} ${j.workMode}`);
    parts.push(`📍 ${locParts.join(" | ")}${geoFlag(j)}`);

    parts.push(`💰 ${salaryLabel(j)}`);

    return parts.join("\n");
  });

  return `${headerHtml}\n\n${lines.join("\n\n")}`;
}

export function buildFilterSummaryHtml(stats: FilterStats): string {
  return (
    `🔍 抓取 ${stats.total}` +
    ` → 标题筛选 ${stats.afterStage1}` +
    ` → 薪资筛选 ${stats.afterStage2}`
  );
}

// Keep the legacy helper for backward compatibility (hrPack, etc.)
export function buildJobsHtmlDigest(
  jobs: { title: string; href: string }[],
  headerHtml: string,
): string {
  const lines = jobs.map(
    (j, i) =>
      `${i + 1}. <a href="${escapeHrefAttr(j.href)}">${escapeHtml(j.title)}</a>`,
  );
  return `${headerHtml}\n\n${lines.join("\n\n")}`;
}
