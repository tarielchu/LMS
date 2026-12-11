import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { KIND_LABEL } from "@/lib/format";
import LessonView from "./LessonView";
import Notes from "./Notes";

export default async function LessonPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  const { id, lessonId } = await params;
  const { supabase, user } = await getMe();
  const [{ data: lessons }, { data: lesson }, { data: enr }] = await Promise.all([
    supabase.from("lessons").select("id, position, title, kind").eq("course_id", id).order("position"),
    supabase.from("lessons").select("id, title, kind, body, video_url, pass_pct").eq("id", lessonId).eq("course_id", id).single(),
    supabase.from("enrollments").select("course_id").eq("user_id", user!.id).eq("course_id", id).maybeSingle(),
  ]);
  if (!lesson || !lessons) notFound();
  if (!enr) return <section className="band"><div className="wrap"><p>ჯერ ჩაირიცხე კურსზე. <Link href={`/courses/${id}`}>კურსის გვერდი</Link></p></div></section>;

  const [{ data: questions }, { data: progress }, { data: note }] = await Promise.all([
    lesson.kind === "quiz"
      ? supabase.from("quiz_questions_public").select("id, prompt, options").eq("lesson_id", lessonId).order("position")
      : Promise.resolve({ data: [] as { id: string; prompt: string; options: string[] }[] }),
    supabase.from("lesson_progress").select("lesson_id").eq("user_id", user!.id).in("lesson_id", lessons.map((l) => l.id)),
    supabase.from("lesson_notes").select("body").eq("user_id", user!.id).eq("lesson_id", lessonId).maybeSingle(),
  ]);
  const done = new Set(progress?.map((p) => p.lesson_id));
  const idx = lessons.findIndex((l) => l.id === lessonId);
  const next = lessons[idx + 1];

  return (
    <section className="band">
      <div className="wrap two">
        <div>
          <Link href={`/courses/${id}`} className="small muted">← კურსის გვერდი</Link>
          <h1 style={{ marginTop: 10 }}>{lesson.title}</h1>
          <LessonView
            lesson={lesson}
            questions={questions ?? []}
            done={done.has(lessonId)}
            nextHref={next ? `/courses/${id}/lessons/${next.id}` : `/courses/${id}`}
          />
        </div>
        <aside style={{ display: "grid", gap: 18 }}>
          <div className="pane">
          <h3>პროგრამა</h3>
          <ul className="lessons">
            {lessons.map((l, i) => (
              <li key={l.id}>
                <Link href={`/courses/${id}/lessons/${l.id}`} className={l.id === lessonId ? "on" : ""}>
                  <span className={`dot ${done.has(l.id) ? "d" : ""}`}>{done.has(l.id) ? "✓" : i + 1}</span>
                  <span>{l.title}<br /><span className="small muted">{KIND_LABEL[l.kind]}</span></span>
                </Link>
              </li>
            ))}
          </ul>
          </div>
          <Notes lessonId={lessonId} initial={note?.body ?? ""} />
        </aside>
      </div>
    </section>
  );
}
