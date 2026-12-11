import { createClient } from "@/lib/supabase/server";
import { ics } from "@/lib/cal";

export async function GET(_req: Request, { params }: { params: Promise<{ sid: string }> }) {
  const { sid } = await params;
  const supabase = await createClient();
  const { data: s } = await supabase.from("course_sessions").select("id, title, starts_at, duration_min, location, course_id, courses(title)").eq("id", sid)
    .single<{ id: string; title: string; starts_at: string; duration_min: number; location: string; course_id: string; courses: { title: string } }>();
  if (!s) return new Response("Not found", { status: 404 });
  const site = `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://emofa-lms.netlify.app"}/courses/${s.course_id}`;
  return new Response(ics({ ...s, course_title: s.courses.title }, site), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="session-${sid.slice(0, 8)}.ics"` },
  });
}
