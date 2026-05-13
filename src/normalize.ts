import type { RawJob, NormalizedJob, WorkMode, GeoPriority } from "./types.js";
import { convertToUsd } from "./exchangeRate.js";

// ─── Title Semantic Cleaning ────────────────────────────────────────────────

const NOISE_WORDS = [
  "urgent",
  "urgently",
  "hiring",
  "hiring now",
  "we are hiring",
  "immediately",
  "asap",
  "new",
  "hot",
  "featured",
  "promoted",
  "apply now",
  "join us",
  "come join",
  "exceptional opportunity",
  "exciting opportunity",
  "great opportunity",
  "open position",
  "job opening",
  "vacancy",
  "wanted",
];

export function cleanTitle(title: string): string {
  let clean = title;
  for (const word of NOISE_WORDS) {
    clean = clean.replace(new RegExp(`\\b${word}\\b`, "gi"), "");
  }
  return clean
    .replace(/[!|•·—–:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ─── Salary Parsing ─────────────────────────────────────────────────────────

const CURRENCY_PATTERNS: [RegExp, string][] = [
  [/\bAED\b/i, "AED"],
  [/د\.إ/, "AED"],
  [/\bPHP\b/i, "PHP"],
  [/₱/, "PHP"],
  [/\bTHB\b/i, "THB"],
  [/฿/, "THB"],
  [/\bSGD\b/i, "SGD"],
  [/S\$/, "SGD"],
  [/\bMYR\b/i, "MYR"],
  [/\bRM\b/, "MYR"],
  [/\bIDR\b/i, "IDR"],
  [/\bRp\b/, "IDR"],
  [/\bKHR\b/i, "KHR"],
  [/\bINR\b/i, "INR"],
  [/₹/, "INR"],
  [/\bUSD\b/i, "USD"],
  [/US\$/, "USD"],
  [/\$/, "USD"],
];

interface ParsedSalary {
  min: number | null;
  max: number | null;
  currency: string;
  isAnnual: boolean;
}

export function parseSalary(text: string): ParsedSalary {
  const empty: ParsedSalary = {
    min: null,
    max: null,
    currency: "USD",
    isAnnual: false,
  };
  if (!text?.trim()) return empty;

  let currency = "USD";
  for (const [pattern, cur] of CURRENCY_PATTERNS) {
    if (pattern.test(text)) {
      currency = cur;
      break;
    }
  }

  const isAnnual = /\/yr|\/year|annual|per\s*year|p\.?\s*a\.?/i.test(text);

  const numPattern = /[\d,]+(?:\.\d+)?[kK]?/g;
  const numbers: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = numPattern.exec(text)) !== null) {
    let val = m[0].replace(/,/g, "");
    let num: number;
    if (/[kK]$/.test(val)) {
      num = parseFloat(val.slice(0, -1)) * 1000;
    } else {
      num = parseFloat(val);
    }
    if (!isNaN(num) && num > 0) numbers.push(num);
  }

  if (numbers.length === 0) return empty;

  const min = Math.min(...numbers);
  const max = numbers.length > 1 ? Math.max(...numbers) : min;

  return { min, max, currency, isAnnual };
}

function toMonthlyUsd(
  parsed: ParsedSalary,
  rates: Record<string, number>,
): { min: number | null; max: number | null } {
  if (parsed.min === null) return { min: null, max: null };

  let minUsd = convertToUsd(parsed.min, parsed.currency, rates);
  let maxUsd =
    parsed.max !== null
      ? convertToUsd(parsed.max, parsed.currency, rates)
      : minUsd;

  if (parsed.isAnnual) {
    minUsd /= 12;
    maxUsd /= 12;
  }

  // Heuristic: if "monthly" value > 50,000 USD it's almost certainly annual
  if (minUsd > 50_000) {
    minUsd /= 12;
    maxUsd /= 12;
  }

  return {
    min: Math.round(minUsd),
    max: Math.round(maxUsd),
  };
}

// ─── Geo Detection ──────────────────────────────────────────────────────────

const GEO_P0: Record<string, string[]> = {
  Dubai: ["dubai", "uae", "united arab emirates", "abu dhabi", "sharjah"],
  Philippines: [
    "philippines",
    "manila",
    "cebu",
    "davao",
    "makati",
    "taguig",
    "pasig",
    "bgc",
    "quezon city",
    "bonifacio global",
  ],
};

const GEO_P1: Record<string, string[]> = {
  Thailand: ["thailand", "bangkok", "chiang mai", "phuket", "pattaya"],
  Cambodia: ["cambodia", "phnom penh", "siem reap"],
  Malaysia: [
    "malaysia",
    "kuala lumpur",
    "kl",
    "penang",
    "johor",
    "selangor",
  ],
  Singapore: ["singapore"],
  Indonesia: ["indonesia", "jakarta", "bali", "surabaya", "bandung"],
};

function detectGeo(
  location: string,
  title: string,
): { geo: GeoPriority; country: string } {
  const text = `${location} ${title}`.toLowerCase();

  for (const [country, keywords] of Object.entries(GEO_P0)) {
    if (keywords.some((k) => text.includes(k)))
      return { geo: "P0", country };
  }
  for (const [country, keywords] of Object.entries(GEO_P1)) {
    if (keywords.some((k) => text.includes(k)))
      return { geo: "P1", country };
  }

  const locationClean = location.trim();
  return { geo: "P2", country: locationClean || "Unknown" };
}

// ─── Work Mode Detection ────────────────────────────────────────────────────

function detectWorkMode(
  workModeText: string,
  title: string,
  location: string,
): WorkMode {
  const text = `${workModeText} ${title} ${location}`.toLowerCase();

  if (/\bremote\b/.test(text)) return "Remote";
  if (/\bhybrid\b/.test(text)) return "Hybrid";
  if (/\bon[- ]?site\b|\bin[- ]?office\b/.test(text)) return "On-site";

  return "Unknown";
}

// ─── Main Normalization ─────────────────────────────────────────────────────

export function normalizeJobs(
  rawJobs: RawJob[],
  rates: Record<string, number>,
): NormalizedJob[] {
  return rawJobs.map((raw) => {
    const cleanedTitle = cleanTitle(raw.title);

    const parsed = parseSalary(raw.salaryText);
    const { min: salaryMinUsd, max: salaryMaxUsd } = toMonthlyUsd(
      parsed,
      rates,
    );
    const salaryUnspecified = parsed.min === null;

    const { geo, country } = detectGeo(raw.location, raw.title);
    const workMode = detectWorkMode(raw.workModeText, raw.title, raw.location);

    return {
      title: raw.title,
      cleanTitle: cleanedTitle,
      href: raw.href,
      company: raw.company,
      location: raw.location,
      salaryText: raw.salaryText,
      salaryMinUsd,
      salaryMaxUsd,
      salaryUnspecified,
      workMode,
      geo,
      country,
    };
  });
}
