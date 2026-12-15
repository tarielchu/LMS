import type { EmailOtpType } from "@supabase/supabase-js";
import { safePath } from "@/lib/erp";

// The letters whose link opens /auth/confirm, by the link's type (supabase/templates).
export const LINK_KINDS: Record<string, { otp: EmailOtpType; title: string; text: string; button: string; then?: string; expired: string }> = {
  signup: {
    otp: "signup", title: "ელფოსტის დადასტურება", button: "დადასტურება და შესვლა",
    text: "დააჭირეთ ღილაკს: ელფოსტა დადასტურდება და საიტზე შეხვალთ.",
    expired: "ბმული ვადაგასულია ან უკვე გამოყენებულია. თუ ელფოსტა უკვე დაადასტურეთ, შედით პაროლით.",
  },
  recovery: {
    otp: "recovery", title: "პაროლის აღდგენა", button: "ახალი პაროლის დაყენება", then: "/reset-password",
    text: "დააჭირეთ ღილაკს და შემდეგ გვერდზე ჩაწერეთ ახალი პაროლი.",
    expired: "ბმული ვადაგასულია ან უკვე გამოყენებულია. მოითხოვეთ ახალი.",
  },
  invite: {
    otp: "invite", title: "მოწვევის მიღება", button: "მოწვევის მიღება", then: "/reset-password",
    text: "დააჭირეთ ღილაკს და შემდეგ გვერდზე მოიფიქრეთ პაროლი, რომლითაც მომავალში შეხვალთ.",
    expired: "მოწვევის ბმული ვადაგასულია ან უკვე გამოყენებულია. სთხოვეთ აკადემიას ახალი მოწვევა.",
  },
};

// Where the person goes after the link. `to` is the address the site asked Supabase for (RedirectTo in the letter):
// an address of this site gives the page to open; another site (the testing site) gets the link back as it was.
export function linkTarget(to: string, host: string): { path: string; elsewhere?: string } {
  let url: URL;
  try { url = new URL(to); } catch { return { path: "/" }; }
  if (url.host !== host) return { path: "/", elsewhere: url.toString() };
  // this site asks for /auth/callback?next=…, the page the person was on
  if (url.pathname === "/auth/callback") return { path: safePath(url.searchParams.get("next") ?? "/") };
  return { path: safePath(url.pathname + url.search) };
}
