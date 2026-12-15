const MONTHS = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];

// The calendar day in Tbilisi (YYYY-MM-DD), whatever the server's own time zone is.
export const dayOf = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Tbilisi" }) : "";

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = dayOf(iso).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// Days are counted as plain YYYY-MM-DD, so nothing shifts between the server's time zone and Tbilisi.
const LONG = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];
export const WEEKDAYS = ["ორშაბათი", "სამშაბათი", "ოთხშაბათი", "ხუთშაბათი", "პარასკევი", "შაბათი", "კვირა"];
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 864e5);
export const weekdayNo = (day: string) => (new Date(utc(day)).getUTCDay() + 6) % 7;
export const monthName = (day: string) => LONG[Number(day.slice(5, 7)) - 1];
export const dayMonth = (day: string) => `${Number(day.slice(8))} ${monthName(day)}`;

// "15 იან" without the year; "ორშაბათი, 14 დეკემბერი" for the greeting
export const fmtDay = (iso: string) => fmtDate(iso).replace(/ \d{4}$/, "");
export const today = () => new Date().toLocaleDateString("ka-GE", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Tbilisi" });
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("ka-GE", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" });

// Messages of the sign-in service come in English.
export function authError(message: string) {
  if (/already (been )?registered|already exists/i.test(message)) return "ეს ელ. ფოსტა უკვე რეგისტრირებულია. შედით ან აღადგინეთ პაროლი.";
  if (/rate limit|too many|security purposes/i.test(message)) return "ძალიან ბევრი მცდელობა იყო. სცადეთ რამდენიმე წუთში.";
  if (/different from the old/i.test(message)) return "ახალი პაროლი ძველისგან უნდა განსხვავდებოდეს.";
  // the e-mail could not be sent (no sender set, or the address is refused): not the person's mistake
  if (/error sending|not authorized/i.test(message)) return "წერილი ვერ გაიგზავნა. სცადეთ ცოტა ხანში ან მოგვწერეთ.";
  if (/password/i.test(message)) return "პაროლი ძალიან მარტივია. აირჩიეთ მინიმუმ 8 სიმბოლო, ასოებითა და ციფრებით.";
  if (/email/i.test(message)) return "ელ. ფოსტის მისამართი არასწორია.";
  return "ვერ შესრულდა. სცადეთ თავიდან.";
}

// The site says „თქვენ“; these three messages of the database were written earlier, with „შენ“.
const FORMAL: Record<string, string> = {
  "ქვიზი შეიცვალა. განაახლე გვერდი და უპასუხე თავიდან": "ქვიზი შეიცვალა. განაახლეთ გვერდი და უპასუხეთ თავიდან",
  "ჩაწერე სახელი და გვარი": "ჩაწერეთ სახელი და გვარი",
  "საკუთარ თავს ადმინის როლს ვერ ჩამოართმევ": "საკუთარ თავს ადმინის როლს ვერ ჩამოართმევთ",
};
export const dbError = (message: string) => FORMAL[message] ?? message;

// Points, levels, the ranking, achievements and the question of the day. The learners are working professionals, so the register does not show them.
// Nothing is deleted: the database goes on counting, and "true" brings them all back.
export const GAME: boolean = false;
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
