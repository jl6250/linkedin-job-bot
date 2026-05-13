import type { ResumeScenario } from "./types.js";

type PatternGroup = { scenario: ResumeScenario; weight: number; patterns: RegExp[] };

/** 基于关键词加权；同分优先 HRBP 管理类 */
const GROUPS: PatternGroup[] = [
  {
    scenario: "HRBP",
    weight: 1,
    patterns: [
      /\bhrbp\b/i,
      /\bhr\s*manager\b/i,
      /\bhrm\b/i,
      /\bhr\s*supervisor\b/i,
      /\bhr\s*lead\b/i,
      /\bpeople\s+manager\b/i,
      /\bstrategic\s+hr\b/i,
      /\bhr\s*business\s+partner\b/i,
      /\bdepartment(al)?\s+hr\b/i,
      /\bgeneralist\b.*\bhr\b/i,
      /\bhead\s+of\s+hr\b/i,
    ],
  },
  {
    scenario: "HROD",
    weight: 1.1,
    patterns: [
      /\borgani[sz]ational\s+development\b/i,
      /\bod\b/i,
      /\bculture\b/i,
      /\bchange\s+management\b/i,
      /\btransformation\b/i,
      /\bemployee\s+engagement\b/i,
      /\bworkforce\s+planning\b/i,
      /\borganizational\s+design\b/i,
    ],
  },
  {
    scenario: "Recruitment",
    weight: 1,
    patterns: [
      /\brecruit(?:er|ing|ment)?\b/i,
      /\btalent\s+acquisition\b/i,
      /\btechnical\s+recruit/i,
      /\br&d\b/i,
      /\bresearch\s*(?:and|&)\s*development\b/i,
      /\bai\b.*\b(talent|hire|recruit)/i,
      /\bhire\b.*\b(ai|engineering|research)\b/i,
      /\bsourcing\b.*\b(engineer|research|ai)\b/i,
    ],
  },
];

const TIE_ORDER: ResumeScenario[] = ["HRBP", "HROD", "Recruitment"];

export function classifyResumeFromJd(jd: string): ResumeScenario {
  const text = jd.slice(0, 50_000);
  const scores = new Map<ResumeScenario, number>();
  for (const g of GROUPS) {
    let score = 0;
    for (const re of g.patterns) {
      if (re.test(text)) score += g.weight;
    }
    scores.set(g.scenario, score);
  }
  let best: ResumeScenario = "HRBP";
  let bestScore = -1;
  for (const s of TIE_ORDER) {
    const sc = scores.get(s) ?? 0;
    if (sc > bestScore) {
      bestScore = sc;
      best = s;
    }
  }
  return best;
}
