const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const API_URL = "https://open.er-api.com/v6/latest/USD";

const FALLBACK_RATES: Record<string, number> = {
  AED: 3.6725,
  PHP: 56.2,
  THB: 34.5,
  SGD: 1.35,
  MYR: 4.47,
  USD: 1.0,
  INR: 83.5,
  IDR: 15700,
  KHR: 4100,
  EUR: 0.92,
  GBP: 0.79,
  HKD: 7.82,
  CNY: 7.24,
};

let cachedRates: Record<string, number> | null = null;
let cacheTime = 0;

export async function getExchangeRates(): Promise<Record<string, number>> {
  if (cachedRates && Date.now() - cacheTime < CACHE_TTL_MS) {
    return cachedRates;
  }

  try {
    const res = await fetch(API_URL, { signal: AbortSignal.timeout(10_000) });
    const data = (await res.json()) as {
      result: string;
      rates: Record<string, number>;
    };
    if (data.result === "success" && data.rates) {
      cachedRates = data.rates;
      cacheTime = Date.now();
      console.log("[exchange] rates refreshed from API");
      return cachedRates;
    }
  } catch (e) {
    console.warn(
      "[exchange] API failed, using fallback rates:",
      e instanceof Error ? e.message : e,
    );
  }

  return FALLBACK_RATES;
}

export function convertToUsd(
  amount: number,
  currency: string,
  rates: Record<string, number>,
): number {
  const cur = currency.toUpperCase();
  if (cur === "USD") return amount;
  const rate = rates[cur];
  if (!rate) {
    console.warn(`[exchange] unknown currency: ${cur}, treating as USD`);
    return amount;
  }
  return amount / rate;
}
