const MONTHS = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export const XP_PER_LEVEL = 250;
export const level = (xp: number) => Math.floor(xp / XP_PER_LEVEL) + 1;

export const KIND_LABEL: Record<string, string> = {
  video: "ვიდეო",
  reading: "საკითხავი",
  quiz: "ქვიზი",
  exam: "გამოცდა",
};

export function fmtSize(bytes: number) {
  return bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}
