/** 从 JD 中挑选 3 个与岗位相关的英文关键词/短语（启发式，可人工改草稿） */
const PHRASES: string[] = [
  "stakeholder management",
  "employee relations",
  "organizational development",
  "change management",
  "talent acquisition",
  "workforce planning",
  "performance management",
  "learning and development",
  "compensation and benefits",
  "diversity and inclusion",
  "HR business partnering",
  "culture transformation",
  "succession planning",
  "HR analytics",
  "people operations",
  "technical recruiting",
  "AI talent",
  "cross-cultural leadership",
  "multicultural teams",
  "remote-first",
  "global HR",
  "mandarin",
  "china",
];

function normalize(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function pushUnique(found: string[], phrase: string): void {
  const n = normalize(phrase).toLowerCase();
  if (!n) return;
  if (found.some((x) => x.toLowerCase() === n || n.includes(x.toLowerCase()) || x.toLowerCase().includes(n)))
    return;
  found.push(normalize(phrase));
}

export function pickThreeKeywordsFromJd(jd: string): string[] {
  const lower = jd.toLowerCase();
  const found: string[] = [];
  const sorted = [...PHRASES].sort((a, b) => b.length - a.length);
  for (const p of sorted) {
    if (lower.includes(p.toLowerCase())) {
      pushUnique(found, p);
      if (found.length >= 3) break;
    }
  }
  if (found.length < 3) {
    const words = lower
      .replace(/[^a-z0-9\s/-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 6 && !STOP.has(w));
    const extra = [...new Set(words)].sort((a, b) => b.length - a.length);
    for (const w of extra) {
      pushUnique(found, w);
      if (found.length >= 3) break;
    }
  }
  while (found.length < 3) {
    pushUnique(found, "HR leadership");
  }
  return found.slice(0, 3);
}

const STOP = new Set([
  "experience",
  "including",
  "ability",
  "working",
  "company",
  "position",
  "looking",
  "candidate",
  "requirements",
  "responsible",
  "seeking",
  "strong",
  "business",
  "stakeholders",
  "stakeholder",
  "global",
  "teams",
  "skills",
  "required",
  "preferred",
  "preferred.",
]);
