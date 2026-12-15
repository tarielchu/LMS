import type { SupabaseClient } from "@supabase/supabase-js";

type Done = { course_id: string; completed_at: string; courses: { id: string; title: string; hours: number; source: string; categories: { name: string } | null } | null };
export type Entry = { id: string; title: string; hours: number; source: string; topic: string; date: string; code: string | null };

// What a person has finished, with the certificate that confirms it. Hours count as confirmed only when there is a certificate.
export async function finished(db: SupabaseClient, user: string): Promise<{ items: Entry[]; confirmed: Entry[] }> {
  const [{ data: enr }, { data: certs }] = await Promise.all([
    db.from("enrollments").select("course_id, completed_at, courses(id, title, hours, source, categories(name))").eq("user_id", user).not("completed_at", "is", null).returns<Done[]>(),
    db.from("certificates").select("code, course_id, issued_at").eq("user_id", user).returns<{ code: string; course_id: string; issued_at: string }[]>(),
  ]);
  const of = new Map(certs?.map((c) => [c.course_id, c]));
  const items = (enr ?? []).filter((e) => e.courses).map((e) => ({
    id: e.course_id, title: e.courses!.title, hours: Number(e.courses!.hours) || 0, source: e.courses!.source, topic: e.courses!.categories?.name ?? "",
    date: of.get(e.course_id)?.issued_at ?? e.completed_at, code: of.get(e.course_id)?.code ?? null,
  })).sort((a, b) => b.date.localeCompare(a.date));
  return { items, confirmed: items.filter((e) => e.code) };
}
