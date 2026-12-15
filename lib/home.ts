import type { SupabaseClient } from "@supabase/supabase-js";
import { ACADEMY, type Academy, type Online } from "@/components/Cards";

export type OnlineRow = { id: string; title: string; hours: number; level: string; cover_color: string; categories: { name: string } | null; lessons: { id: string }[] };
export const ONLINE = "id, title, hours, level, cover_color, categories(name), lessons(id)";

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
// the catalogue's directions with how many trainings each has
export async function directions(db: SupabaseClient) {
  const { data } = await db.rpc("lms_catalog_directions").returns<{ direction: string; n: number }[]>();
  return Array.isArray(data) ? data : [];
}
