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
