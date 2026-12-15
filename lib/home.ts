import type { SupabaseClient } from "@supabase/supabase-js";
import { ACADEMY, type Academy, type Online } from "@/components/Register";

export type OnlineRow = { id: string; title: string; hours: number; level: string; categories: { name: string } | null; lessons: { id: string }[] };
export const ONLINE = "id, title, hours, level, categories(name), lessons(id)";

// the trainer's name: a learner may not read other people's profiles, so the database gives the names alone
export async function trainerNames(db: SupabaseClient) {
  const { data } = await db.rpc("lms_course_trainers").returns<{ course_id: string; full_name: string }[]>();
  return new Map(Array.isArray(data) ? data.map((t) => [t.course_id, t.full_name]) : []);
}
// how many lessons of each course this person has done
export async function progressOf(db: SupabaseClient, user: string | undefined) {
  const n = new Map<string, number>();
  if (!user) return n;
  const { data } = await db.from("lesson_progress").select("lesson_id, lessons(course_id)").eq("user_id", user).returns<{ lesson_id: string; lessons: { course_id: string } | null }[]>();
  data?.forEach((d) => d.lessons && n.set(d.lessons.course_id, (n.get(d.lessons.course_id) ?? 0) + 1));
  return n;
}
export const asCard = (c: OnlineRow, trainers: Map<string, string>, progress: Map<string, number>): Online => ({
  ...c, category: c.categories?.name, lessons: c.lessons.length, trainer: trainers.get(c.id), done: progress.get(c.id),
});

// the academy's trainings that start next
export async function soonest(db: SupabaseClient, limit: number) {
  const { data } = await db.from("erp_course").select(ACADEMY).gte("next_start", new Date().toISOString().slice(0, 10)).eq("shown", true)
    .order("next_start").limit(limit).returns<Academy[]>();
  return data ?? [];
}

// While there are few online courses, the academy's trainings lead the front pages (the owner chose it on 15.12.2026).
export const FEW_ONLINE = 3;
// the trainings to show: those that start next; when too few have a date ahead, those with an open registration, then a quarter
export async function featured(db: SupabaseClient, limit: number): Promise<{ soon: boolean; items: Academy[] }> {
  const soon = await soonest(db, limit);
  if (soon.length >= limit) return { soon: true, items: soon };
  const { data } = await db.from("erp_course").select(ACADEMY).eq("shown", true)
    .order("register_url", { ascending: true, nullsFirst: false }).order("starts", { ascending: false }).order("title")
    .limit(limit + soon.length).returns<Academy[]>();
  const have = new Set(soon.map((c) => c.erp_id));
  return { soon: false, items: [...soon, ...(data ?? []).filter((c) => !have.has(c.erp_id))].slice(0, limit) };
}
// The register: every training that may be shown, open registration first, then the one that starts soonest, then the longest.
// A few hundred short rows at most, so they are put in order here: the database would sort the open ones by their addresses.
export async function register(db: SupabaseClient, f: { q?: string; dir?: string; open?: boolean } = {}) {
  let ask = db.from("erp_course").select(ACADEMY).eq("shown", true);
  if (f.q) ask = ask.ilike("search", `%${f.q.replace(/[%_\\]/g, "\\$&").toLowerCase()}%`);
  if (f.dir) ask = ask.eq("direction", f.dir);
  if (f.open) ask = ask.not("register_url", "is", null);
  const { data } = await ask.limit(1000).returns<Academy[]>();
  const far = "9999";
  return (data ?? []).sort((a, b) =>
    Number(!!b.register_url) - Number(!!a.register_url) || (a.next_start ?? far).localeCompare(b.next_start ?? far) || b.hours - a.hours || a.title.localeCompare(b.title, "ka"));
}
// the directions of those trainings, with the hours of each
export function byDirection(items: Academy[]) {
  const m = new Map<string, { direction: string; n: number; hours: number }>();
  items.forEach((c) => { const d = m.get(c.direction) ?? { direction: c.direction, n: 0, hours: 0 }; d.n++; d.hours += Number(c.hours) || 0; m.set(c.direction, d); });
  return [...m.values()].sort((a, b) => Number(!a.direction) - Number(!b.direction) || b.hours - a.hours);
}
