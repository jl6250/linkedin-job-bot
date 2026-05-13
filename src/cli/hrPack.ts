/**
 * 人工流程辅助：粘贴 JD 文本 -> 输出简历建议、InMail 英文草稿、写入 CSV。
 * 不在此脚本中连接或自动化 LinkedIn。
 *
 * 用法:
 *   npx tsx src/cli/hrPack.ts --company "Acme" --title "HR Manager" --hm "Jane Doe" --jd ./jd.txt
 *   cat jd.txt | npx tsx src/cli/hrPack.ts --company "Acme" --title "HR Manager" --hm "Jane"
 */
import { readFile } from "node:fs/promises";
import "dotenv/config";
import { buildInmailEnglish } from "../hrPack/inmailBuilder.js";
import { classifyResumeFromJd } from "../hrPack/resumeClassifier.js";
import { jdRequiresMandarinOrChinese } from "../hrPack/mandarin.js";
import { RESUME_FILES, type ResumeScenario } from "../hrPack/types.js";
import { appendOutreachReport } from "../hrPack/reportCsv.js";
import { loadPersonaFromEnv } from "../hrPack/personaFromEnv.js";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i === -1 || !process.argv[i + 1]) return undefined;
  return process.argv[i + 1];
}

async function readJd(): Promise<string> {
  const path = arg("--jd");
  if (path) return readFile(path, "utf-8");
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    process.stdin.on("data", (c) => chunks.push(c));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    process.stdin.on("error", reject);
  });
}

async function main() {
  const company = arg("--company") ?? "";
  const title = arg("--title") ?? "";
  const hm = arg("--hm") ?? "";
  const jd = (await readJd()).trim();
  if (!jd) {
    console.error("No JD text. Provide --jd file or pipe stdin.");
    process.exit(1);
  }

  const scenario: ResumeScenario = classifyResumeFromJd(jd);
  const resumeFile = RESUME_FILES[scenario];
  const mandarin = jdRequiresMandarinOrChinese(jd) ? "Y" : "N";

  const persona = loadPersonaFromEnv();
  const inmail = buildInmailEnglish({
    hiringManagerName: hm || "Hiring Manager",
    jobTitle: title || "this",
    jd,
    persona,
  });

  appendOutreachReport({
    company,
    jobTitle: title,
    resumeFile,
    hiringManagerName: hm,
    mandarinRequired: mandarin as "Y" | "N",
  });

  console.log("--- Resume suggestion ---");
  console.log(`Scenario: ${scenario}`);
  console.log(`File: ${resumeFile}`);
  console.log(`Mandarin/Chinese in JD: ${mandarin}`);
  console.log("");
  console.log("--- InMail draft (English) ---");
  console.log(inmail);
  console.log("");
  console.log("Row appended to reports/outreach-report.csv");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
