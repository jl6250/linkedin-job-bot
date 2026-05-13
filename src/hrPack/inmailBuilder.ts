import { jdRequiresMandarinOrChinese } from "./mandarin.js";
import { pickThreeKeywordsFromJd } from "./keywordPick.js";

export type InmailPersona = {
  userDisplayName: string;
  emailPrimary: string;
  emailAlt: string;
  whatsappOrTg: string;
  wechat: string;
};

export type InmailInput = {
  hiringManagerName: string;
  jobTitle: string;
  jd: string;
  persona: InmailPersona;
};

export function buildInmailEnglish(input: InmailInput): string {
  const { hiringManagerName, jobTitle, jd, persona } = input;
  const hm = hiringManagerName.trim() || "Hiring Manager";
  const title =
    jobTitle.trim() ||
    "the role";
  const mandarin = jdRequiresMandarinOrChinese(jd);
  const kws = pickThreeKeywordsFromJd(jd);
  const kwLine = kws.join(", ");

  const mandarinLead = mandarin
    ? `As your posting highlights Mandarin or Chinese language capability, I want to lead with my strongest match: I have delivered HR programs for bilingual and China–APAC–global stakeholder groups, and Mandarin is a first-tier advantage I bring to multicultural teams.`
    : "";

  const body: string[] = [`Dear ${hm},`, ""];
  if (mandarinLead) {
    body.push(mandarinLead, "");
  }
  body.push(
    "I hope this message finds you well. I’m reaching out to express my strong interest in the " +
      title +
      " role.",
    "",
    "With over 16 years of HR experience across Shanghai and Manila, I specialize in driving HR excellence for Sales, Marketing, and R&D/AI Technical teams. I have a proven track record in supporting multicultural organizations and am highly proficient in English as a professional working language.",
    "",
    `My expertise in ${kwLine} aligns closely with your team's needs. I have attached my resume for your consideration.`,
    "",
    "My Contact Details:",
    `Email: ${persona.emailPrimary} / ${persona.emailAlt}`,
    `WhatsApp/TG: ${persona.whatsappOrTg}`,
    `WeChat: ${persona.wechat}`,
    "",
    "I look forward to your reply.",
    "",
    `Best regards,`,
    persona.userDisplayName
  );
  return body.join("\n");
}
