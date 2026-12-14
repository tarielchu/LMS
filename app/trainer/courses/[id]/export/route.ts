import { getMe } from "@/lib/supabase/server";
import { csvResponse } from "@/lib/csv";
import { dayOf } from "@/lib/format";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await getMe();
  const { data: course } = await supabase.from("courses").select("title, trainer_id, lessons(id)").eq("id", id).single();
  if (!course || (course.trainer_id !== profile?.id && profile?.role !== "admin")) return new Response("Not found", { status: 404 });
  const ids = course.lessons.map((l) => l.id);
  const [{ data: learners }, { data: prog }] = await Promise.all([
    supabase.from("enrollments").select("user_id, enrolled_at, completed_at, profiles(full_name, email)").eq("course_id", id)
      .returns<{ user_id: string; enrolled_at: string; completed_at: string | null; profiles: { full_name: string; email: string } | null }[]>(),
    ids.length ? supabase.from("lesson_progress").select("user_id, score_pct").in("lesson_id", ids) : Promise.resolve({ data: [] as { user_id: string; score_pct: number | null }[] }),
  ]);
  const done = new Map<string, number>();
  const scores = new Map<string, number[]>();
  prog?.forEach((p) => {
    done.set(p.user_id, (done.get(p.user_id) ?? 0) + 1);
    if (p.score_pct != null) scores.set(p.user_id, [...(scores.get(p.user_id) ?? []), p.score_pct]);
  });
  const avg = (a?: number[]) => (a?.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : "");
  return csvResponse(
    `course-${id.slice(0, 8)}-learners.csv`,
    ["სახელი", "ელ. ფოსტა", "ჩაირიცხა", "გავლილი გაკვეთილი", "პროგრესი %", "ქვიზის საშუალო %", "დაასრულა"],
    (learners ?? []).map((l) => [l.profiles?.full_name, l.profiles?.email, dayOf(l.enrolled_at), `${done.get(l.user_id) ?? 0}/${ids.length}`,
      Math.round((100 * (done.get(l.user_id) ?? 0)) / (ids.length || 1)), avg(scores.get(l.user_id)), dayOf(l.completed_at)]),
  );
}
