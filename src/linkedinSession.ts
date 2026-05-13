import { chromium, type BrowserContext, type Page } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import type { RawJob } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const STORAGE_DIR = join(__dirname, "..", "storage");
const DEFAULT_PROFILE = join(STORAGE_DIR, "linkedin-browser");
const LOG_DIR = join(__dirname, "..", "logs");

/**
 * LinkedIn 禁止自动化登录与批量投递；本工具不执行登录、不点击「申请」。
 * 使用持久化用户目录：请在本机首次运行 `HEADLESS=false npm run once`，在打开的窗口中手动登录，
 * 之后定时任务可在 headless 下复用该会话以抓取列表（仍可能触发风控，自担风险）。
 */
export async function withLinkedInPage<T>(
  fn: (page: Page, context: BrowserContext) => Promise<T>,
): Promise<T> {
  const userDataDir =
    (config.linkedInUserDataDir || DEFAULT_PROFILE).trim() || DEFAULT_PROFILE;
  await mkdir(userDataDir, { recursive: true });

  console.log("[playwright] launch persistent context, profile:", userDataDir);
  const certBypass = config.playwrightIgnoreHttpsErrors;
  const context = await chromium.launchPersistentContext(userDataDir, {
    ...(config.playwrightChannel ? { channel: config.playwrightChannel } : {}),
    headless: config.headless,
    locale: "en-US",
    viewport: { width: 1400, height: 900 },
    ignoreHTTPSErrors: certBypass,
    args: [
      "--disable-blink-features=AutomationControlled",
      ...(certBypass ? ["--ignore-certificate-errors"] : []),
    ],
  });

  const page = await context.newPage();
  try {
    return await fn(page, context);
  } finally {
    await context.close();
    console.log("[playwright] context closed");
  }
}

// ─── List Scraping (basic link extraction) ──────────────────────────────────

interface BasicLink {
  title: string;
  href: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** LinkedIn logged-in UI often renders cards before anchor text is filled; scroll helps lazy-load. */
async function scrollJobResults(page: Page): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => {
      const selectors = [
        ".jobs-search-results-list",
        ".scaffold-layout__list",
        '[class*="jobs-search-results-list"]',
        ".jobs-search__results-list",
      ];
      for (const sel of selectors) {
        for (const el of document.querySelectorAll(sel)) {
          const box = el as HTMLElement;
          box.scrollTop = box.scrollHeight;
        }
      }
      window.scrollBy(0, 700);
    });
    await sleep(650);
  }
}

async function scrapeBasicLinks(page: Page): Promise<BasicLink[]> {
  const items = await page
    .evaluate(() => {
      const out: { title: string; href: string }[] = [];
      const seen = new Set<string>();

      function normalizeHref(href: string): string {
        try {
          const u = new URL(href, "https://www.linkedin.com");
          u.hash = "";
          return u.href.split("?")[0];
        } catch {
          return href.split("?")[0];
        }
      }

      function titleFromSlug(href: string): string {
        try {
          const path = new URL(href).pathname;
          const slug = path
            .replace(/^\/jobs\/view\//, "")
            .replace(/-\d{8,}\/?$/, "");
          const words = slug.split("-").filter(Boolean);
          return words.slice(0, 14).join(" ").trim() || "Job";
        } catch {
          return "Job";
        }
      }

      function push(href: string, rawTitle: string) {
        const clean = normalizeHref(href);
        if (!clean.includes("/jobs/view/") || seen.has(clean)) return;
        seen.add(clean);
        let title = rawTitle.replace(/\s+/g, " ").trim();
        if (title.length < 2) title = titleFromSlug(clean);
        out.push({ title, href: clean });
      }

      for (const el of document.querySelectorAll('a[href*="/jobs/view/"]')) {
        const a = el as HTMLAnchorElement;
        let title = (a.textContent ?? "").trim().replace(/\s+/g, " ");
        if (title.length < 2) {
          title = (a.getAttribute("aria-label") ?? "")
            .trim()
            .replace(/\s+/g, " ");
        }
        if (title.length < 2) {
          const card = a.closest(
            ".job-card-container, li[class*='jobs-search-results__list-item'], li[class*='jobs-search-result'], [data-job-id], .artdeco-list__item",
          );
          if (card) {
            const t =
              card.querySelector(
                ".job-card-list__title, h3, [class*='job-card-list__title']",
              )?.textContent ?? "";
            title = t.trim().replace(/\s+/g, " ");
          }
        }
        push(a.href, title);
      }

      const cardRoots = document.querySelectorAll(
        "li.jobs-search-results__list-item, li[class*='jobs-search-results__list-item'], li[class*='jobs-search-result'], .job-card-container, .scaffold-layout__list-item",
      );
      for (const card of cardRoots) {
        const id = ((): string | null => {
          const oc = card.getAttribute("data-occludable-job-id");
          if (oc && /^\d+$/.test(oc)) return oc;
          const dj = card.getAttribute("data-job-id");
          if (dj && /^\d+$/.test(dj)) return dj;
          const urn = card.getAttribute("data-entity-urn");
          if (urn) {
            const m = urn.match(/(?:jobPosting|fsd_jobPosting):(\d+)/i);
            if (m?.[1]) return m[1];
          }
          const inner = card.querySelector(
            "[data-occludable-job-id], [data-job-id], [data-entity-urn*='jobPosting']",
          );
          if (!inner) return null;
          return (
            inner.getAttribute("data-occludable-job-id") ||
            inner.getAttribute("data-job-id") ||
            (() => {
              const u = inner.getAttribute("data-entity-urn");
              const mm = u?.match(/(?:jobPosting|fsd_jobPosting):(\d+)/i);
              return mm?.[1] ?? null;
            })()
          );
        })();
        if (!id || !/^\d+$/.test(id)) continue;
        const synthetic = `https://www.linkedin.com/jobs/view/${id}/`;
        if (seen.has(synthetic)) continue;
        const hasViewLink = card.querySelector('a[href*="/jobs/view/"]');
        if (hasViewLink) continue;
        let title =
          (
            card.querySelector(
              ".job-card-list__title, h3, [class*='job-card-list__title'], a.job-card-container__link",
            )?.textContent ?? ""
          )
            .trim()
            .replace(/\s+/g, " ");
        if (title.length < 2) title = `Job ${id}`;
        push(synthetic, title);
      }

      for (const card of document.querySelectorAll("[data-job-id]")) {
        const id = card.getAttribute("data-job-id");
        if (!id || !/^\d+$/.test(id)) continue;
        const synthetic = `https://www.linkedin.com/jobs/view/${id}/`;
        if (seen.has(synthetic)) continue;
        if (card.querySelector('a[href*="/jobs/view/"]')) continue;
        let title =
          (
            card.querySelector(
              ".job-card-list__title, h3, [class*='job-card-list__title']",
            )?.textContent ?? ""
          )
            .trim()
            .replace(/\s+/g, " ");
        if (title.length < 2) title = `Job ${id}`;
        push(synthetic, title);
      }

      return out;
    })
    .catch(() => [] as BasicLink[]);

  return items.slice(0, 30);
}

async function waitForJobListSignals(page: Page, maxMs: number): Promise<void> {
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    const n = await page
      .evaluate(
        () =>
          document.querySelectorAll(
            'a[href*="/jobs/view/"],[data-occludable-job-id],[data-job-id],[data-entity-urn*="jobPosting"]',
          ).length,
      )
      .catch(() => 0);
    if (n > 0) return;
    await sleep(1500);
  }
}

async function dumpScrapeFailureArtifacts(page: Page): Promise<void> {
  await mkdir(LOG_DIR, { recursive: true });
  const diagPath = join(LOG_DIR, "linkedin-scrape-diagnostics.txt");
  const shotPath = join(LOG_DIR, "linkedin-scrape-last.png");
  const info = await page
    .evaluate(() => {
      const t = (document.body?.innerText ?? "").slice(0, 2500);
      return {
        url: location.href,
        title: document.title,
        textSample: t,
        anchorView: document.querySelectorAll('a[href*="/jobs/view/"]').length,
        occludable: document.querySelectorAll("[data-occludable-job-id]").length,
        dataJobId: document.querySelectorAll("[data-job-id]").length,
        jobCards: document.querySelectorAll(".job-card-container").length,
      };
    })
    .catch((e) => ({ error: String(e) }));

  const lines = [
    `time: ${new Date().toISOString()}`,
    JSON.stringify(info, null, 2),
    "",
    "If you see FortiGate / Application Blocked / policy text above, LinkedIn is blocked on this network.",
    "若在正文里看到 FortiGate、Application Blocked、策略拦截等字样，说明当前网络禁止访问领英，需换手机热点/家用宽带/境外机器运行。",
  ];
  await writeFile(diagPath, lines.join("\n"), "utf-8");
  await page.screenshot({ path: shotPath, fullPage: false }).catch(() => undefined);
  console.error("[playwright] wrote", diagPath, "and", shotPath);
}

async function clickJobLinkByHref(page: Page, cleanHref: string): Promise<void> {
  const clicked = await page.evaluate((target) => {
    const norm = (h: string) => {
      try {
        return new URL(h, "https://www.linkedin.com").href.split("?")[0];
      } catch {
        return h.split("?")[0];
      }
    };
    const t = norm(target);
    const a = Array.from(document.querySelectorAll("a")).find(
      (x) => norm((x as HTMLAnchorElement).href) === t,
    ) as HTMLAnchorElement | undefined;
    if (!a) return false;
    a.scrollIntoView({ block: "nearest", inline: "nearest" });
    a.click();
    return true;
  }, cleanHref);
  if (!clicked) throw new Error(`job anchor not found for ${cleanHref}`);
}

// ─── Detail Panel Scraping ──────────────────────────────────────────────────

async function extractDetailPanel(
  page: Page,
): Promise<{
  company: string;
  location: string;
  salaryText: string;
  workModeText: string;
}> {
  return page.evaluate(() => {
    let company = "";
    let location = "";
    let salaryText = "";
    let workModeText = "";

    const topCardSelectors = [
      ".job-details-jobs-unified-top-card__container--two-pane",
      ".jobs-unified-top-card",
      '[class*="jobs-unified-top-card"]',
      ".jobs-details-top-card",
      ".jobs-details__main-content",
    ];

    let panel: Element | null = null;
    for (const sel of topCardSelectors) {
      panel = document.querySelector(sel);
      if (panel) break;
    }
    if (!panel) return { company, location, salaryText, workModeText };

    // ── Company ──
    const companySelectors = [
      ".job-details-jobs-unified-top-card__company-name a",
      ".job-details-jobs-unified-top-card__company-name",
      '[class*="company-name"] a',
      '[class*="company-name"]',
      'a[href*="/company/"]',
    ];
    for (const sel of companySelectors) {
      const el = panel.querySelector(sel);
      if (el) {
        company = (el.textContent ?? "").trim();
        if (company) break;
      }
    }

    // ── Primary Description (location + work mode) ──
    const descSelectors = [
      ".job-details-jobs-unified-top-card__primary-description-container",
      '[class*="primary-description"]',
      ".job-details-jobs-unified-top-card__primary-description",
    ];
    for (const sel of descSelectors) {
      const el = panel.querySelector(sel);
      if (el) {
        const text = (el.textContent ?? "").trim().replace(/\s+/g, " ");
        const modeMatch = text.match(/\b(Remote|On-site|Hybrid)\b/i);
        if (modeMatch) workModeText = modeMatch[1];
        location = text;
        break;
      }
    }

    // ── Salary ──
    const insightSelectors = [
      ".job-details-jobs-unified-top-card__job-insight",
      '[class*="job-insight"]',
      '[class*="salary"]',
      '[class*="compensation"]',
    ];
    for (const sel of insightSelectors) {
      const els = panel.querySelectorAll(sel);
      for (const el of els) {
        const text = (el.textContent ?? "").trim();
        if (/[$₱฿]|AED|PHP|THB|SGD|MYR|USD|salary/i.test(text)) {
          salaryText = text.replace(/\s+/g, " ");
          break;
        }
      }
      if (salaryText) break;
    }

    // Fallback: regex scan the full panel text
    if (!salaryText) {
      const fullText = (panel as HTMLElement).innerText || "";
      const salaryMatch = fullText.match(
        /(?:[$₱฿]|AED|PHP|THB|SGD|MYR|USD)\s*[\d,]+(?:\.\d+)?[kK]?(?:\s*[-–—]\s*(?:[$₱฿]|AED|PHP|THB|SGD|MYR|USD)?\s*[\d,]+(?:\.\d+)?[kK]?)?(?:\s*\/?(?:mo(?:nth)?|yr|year|hour|hr|annual))?/i,
      );
      if (salaryMatch) salaryText = salaryMatch[0];
    }

    // ── Work mode from badges ──
    if (!workModeText) {
      const badges = panel.querySelectorAll("span, li");
      for (const badge of badges) {
        const text = (badge.textContent ?? "").trim();
        if (/^(Remote|On-?site|Hybrid)$/i.test(text)) {
          workModeText = text;
          break;
        }
      }
    }

    // ── Location fallback ──
    if (!location) {
      const bulletEls = panel.querySelectorAll(
        '[class*="bullet"], [class*="location"]',
      );
      for (const el of bulletEls) {
        const text = (el.textContent ?? "").trim();
        if (text && !/[$₱฿]/i.test(text) && text.length < 120) {
          location = text;
          break;
        }
      }
    }

    return { company, location, salaryText, workModeText };
  });
}

// ─── Public API ─────────────────────────────────────────────────────────────

export async function scrapeJobListings(
  page: Page,
  searchUrl: string,
): Promise<RawJob[]> {
  console.log("[playwright] goto job search URL…");
  try {
    await page.goto(searchUrl, {
      waitUntil: "load",
      timeout: 90_000,
    });
    console.log("[playwright] page load event fired, waiting for job list…");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("ERR_CERT") || msg.includes("CERT_AUTHORITY")) {
      throw new Error(
        `${msg}\n\n` +
          "证书不被信任（常见于公司代理/杀毒 HTTPS 扫描）。请在 linkedin-job-bot/.env 中任选或组合：\n" +
          "PLAYWRIGHT_CHANNEL=chrome\n" +
          "PLAYWRIGHT_IGNORE_HTTPS_ERRORS=true\n" +
          "保存后执行：npm run build && npm start",
      );
    }
    throw e;
  }

  await waitForJobListSignals(page, 75_000);
  const prelim = await page
    .evaluate(
      () =>
        document.querySelectorAll(
          'a[href*="/jobs/view/"],[data-occludable-job-id],[data-job-id]',
        ).length,
    )
    .catch(() => 0);
  if (prelim === 0) {
    console.warn(
      "[playwright] no job-list signals yet (anchors / data-job-id / data-occludable-job-id). Will scroll and retry extract.",
    );
  }
  await scrollJobResults(page);
  await sleep(2000);

  let links = await scrapeBasicLinks(page);
  if (links.length === 0) {
    await scrollJobResults(page);
    await sleep(1500);
    links = await scrapeBasicLinks(page);
  }
  console.log("[playwright] raw job links found:", links.length);

  if (links.length === 0) {
    await dumpScrapeFailureArtifacts(page);
  }

  if (!config.scrapeJobDetails) {
    return links.map((l) => ({
      ...l,
      company: "",
      location: "",
      salaryText: "",
      workModeText: "",
    }));
  }

  // Click each card → read detail panel for salary / location / mode
  console.log("[playwright] scraping detail panels…");
  const jobs: RawJob[] = [];

  for (const link of links) {
    try {
      await clickJobLinkByHref(page, link.href);
      await sleep(1800);

      const details = await extractDetailPanel(page);
      jobs.push({
        title: link.title,
        href: link.href,
        company: details.company,
        location: details.location,
        salaryText: details.salaryText,
        workModeText: details.workModeText,
      });
    } catch {
      jobs.push({
        ...link,
        company: "",
        location: "",
        salaryText: "",
        workModeText: "",
      });
    }
  }

  console.log("[playwright] enriched job data:", jobs.length);
  return jobs;
}
