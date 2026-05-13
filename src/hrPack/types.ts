/** 简历场景：与文件名对应 */
export type ResumeScenario = "HRBP" | "HROD" | "Recruitment";

export const RESUME_FILES: Record<ResumeScenario, string> = {
  HRBP: "Resume_HRBP.pdf",
  HROD: "Resume_HROD.pdf",
  Recruitment: "Resume_HR_Recruitment.pdf",
};

export type OutreachRow = {
  company: string;
  jobTitle: string;
  resumeFile: string;
  hiringManagerName: string;
  mandarinRequired: "Y" | "N";
};
