const MANDARIN_RE =
  /\b(mandarin|chinese|putonghua|cantonese|中文|汉语|普通话|简体|繁体)\b|chinese\s*language|fluent\s+in\s+chinese/i;

export function jdRequiresMandarinOrChinese(jd: string): boolean {
  return MANDARIN_RE.test(jd);
}
