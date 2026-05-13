import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type JobLink = { title: string; href: string };

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");
const SEEN_PATH = join(projectRoot, "storage", "seen-job-ids.json");
const MAX_IDS = 3000;

type Store = { ids: string[] };

function load(): Set<string> {
  if (!existsSync(SEEN_PATH)) return new Set();
  try {
    const raw = JSON.parse(readFileSync(SEEN_PATH, "utf-8")) as Store;
    return new Set(Array.isArray(raw.ids) ? raw.ids : []);
  } catch {
    return new Set();
  }
}

function save(ids: Set<string>): void {
  mkdirSync(dirname(SEEN_PATH), { recursive: true });
  const arr = [...ids];
  while (arr.length > MAX_IDS) arr.shift();
  writeFileSync(SEEN_PATH, JSON.stringify({ ids: arr }, null, 0), "utf-8");
}

export function extractLinkedInJobId(href: string): string | null {
  const m = href.match(/\/jobs\/view\/(\d+)/);
  return m?.[1] ?? null;
}

/** 过滤已见过的职位；无 ID 的链接视为新职位 */
export function filterUnseenJobs(items: JobLink[]): { unseen: JobLink[]; seen: Set<string> } {
  const seen = load();
  const unseen: JobLink[] = [];
  for (const j of items) {
    const id = extractLinkedInJobId(j.href);
    if (id && seen.has(id)) continue;
    unseen.push(j);
  }
  return { unseen, seen };
}

export function rememberJobIds(items: JobLink[]): void {
  const seen = load();
  for (const j of items) {
    const id = extractLinkedInJobId(j.href);
    if (id) seen.add(id);
  }
  save(seen);
}
