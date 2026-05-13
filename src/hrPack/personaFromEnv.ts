import type { InmailPersona } from "./inmailBuilder.js";

export function loadPersonaFromEnv(): InmailPersona {
  const userDisplayName = process.env.USER_DISPLAY_NAME?.trim();
  const emailPrimary = process.env.CONTACT_EMAIL_PRIMARY?.trim();
  const emailAlt = process.env.CONTACT_EMAIL_ALT?.trim();
  const whatsappOrTg = process.env.CONTACT_WHATSAPP_TG?.trim();
  const wechat = process.env.CONTACT_WECHAT?.trim();
  if (!userDisplayName || !emailPrimary || !emailAlt || !whatsappOrTg || !wechat) {
    throw new Error(
      "Set USER_DISPLAY_NAME, CONTACT_EMAIL_PRIMARY, CONTACT_EMAIL_ALT, CONTACT_WHATSAPP_TG, CONTACT_WECHAT in .env"
    );
  }
  return {
    userDisplayName,
    emailPrimary,
    emailAlt,
    whatsappOrTg,
    wechat,
  };
}
