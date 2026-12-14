import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { KIND_LABEL } from "@/lib/format";
import LessonView from "./LessonView";
import Notes from "./Notes";

export default async function LessonPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  const { id, lessonId } = await params;
  const { supabase, user, profile } = await getMe();
  const [{ data: lessons }, { data: meta }, { data: enr }, { data: content }, { data: course }] = await Promise.all([
    supabase.from("lessons").select("id, position, title, kind, is_preview, duration_min").eq("course_id", id).order("position"),
    supabase.from("lessons").select("id, title, kind, pass_pct, quiz_role, is_preview, duration_min").eq("id", lessonId).eq("course_id", id).single(),
    user ? supabase.from("enrollments").select("course_id").eq("user_id", user.id).eq("course_id", id).maybeSingle() : Promise.resolve({ data: null }),
    // text and video come from a function that checks enrolment; the table itself does not give them out
    supabase.rpc("lms_lesson_content", { p_lesson: lessonId }).maybeSingle<{ body: string; video_url: string | null }>(),
    supabase.from("courses").select("title, published, trainer_id").eq("id", id).maybeSingle(),
  ]);
  if (!meta || !lessons || !course) notFound();
  const isStaff = !!profile && (profile.role === "admin" || course.trainer_id === profile.id);
  const lesson = { ...meta, body: content?.body ?? "", video_url: content?.video_url ?? null };
  const preview = !enr && !isStaff && lesson.is_preview && lesson.kind !== "quiz" && lesson.kind !== "exam";
  if (!course.published && !isStaff) {
    return (
      <section className="band"><div className="wrap empty" style={{ maxWidth: 560 }}>
        <p style={{ fontWeight: 700, color: "var(--ink)" }}>კურსი დროებით დახურულია. შენი პროგრესი შენახულია.</p>
        <Link className="btn" href={`/courses/${id}`}>კურსის გვერდი</Link>
      </div></section>
    );
  }
  if (!enr && !preview && !isStaff) {
    if (!user) redirect(`/login?next=${encodeURIComponent(`/courses/${id}/lessons/${lessonId}`)}`);
    return (
      <section className="band"><div className="wrap empty" style={{ maxWidth: 560 }}>
        <p style={{ fontWeight: 700, color: "var(--ink)" }}>ამ გაკვეთილის სანახავად ჩაირიცხე კურსზე.</p>
        <Link className="btn acc" href={`/courses/${id}`}>კურსის გვერდი</Link>
      </div></section>
    );
  }

  // uploaded videos live in private storage: hand out a short-lived link
  let videoSrc = lesson.video_url;
  if (videoSrc?.startsWith("storage:")) {
    const { data } = await supabase.storage.from("materials").createSignedUrl(videoSrc.slice(8), 4 * 3600);
    videoSrc = data?.signedUrl ?? null;
  }

  const [{ data: questions }, { data: progress }, { data: note }, { data: results }] = await Promise.all([
    lesson.kind === "quiz" && (enr || isStaff)
      ? supabase.from("quiz_questions_public").select("id, prompt, options").eq("lesson_id", lessonId).order("position").order("id")
      : Promise.resolve({ data: [] as { id: string; prompt: string; options: string[] }[] }),
    user ? supabase.from("lesson_progress").select("lesson_id").eq("user_id", user.id).in("lesson_id", lessons.map((l) => l.id))
      : Promise.resolve({ data: [] as { lesson_id: string }[] }),
    user && enr ? supabase.from("lesson_notes").select("body").eq("user_id", user.id).eq("lesson_id", lessonId).maybeSingle()
      : Promise.resolve({ data: null }),
    lesson.kind === "exam" && user
      ? supabase.from("exam_results").select("score, max_score, passed, received_at").eq("user_id", user.id).eq("lesson_id", lessonId).order("received_at", { ascending: false }).limit(1)
      : Promise.resolve({ data: [] as { score: number; max_score: number; passed: boolean; received_at: string }[] }),
  ]);
  const done = new Set(progress?.map((p) => p.lesson_id));
  const idx = lessons.findIndex((l) => l.id === lessonId);
  const next = lessons[idx + 1];
  const prev = lessons[idx - 1];
  const pct = Math.round((100 * done.size) / (lessons.length || 1));

  return (
    <section className="band">
      <div className="wrap two">
        <div>
          <Link href={`/courses/${id}`} className="small muted">← კურსის გვერდი</Link>
          <div className="small muted" style={{ marginTop: 10 }}>გაკვეთილი {idx + 1} / {lessons.length} · {KIND_LABEL[lesson.kind]} · {lesson.duration_min} წთ</div>
          <h1 style={{ marginTop: 4 }}>{lesson.title}</h1>
          {preview && (
            <div className="notice">
              ეს უფასო პრევიუა. სრული კურსისთვის <Link href={`/courses/${id}`}><b>ჩაირიცხე</b></Link>.
            </div>
          )}
          {isStaff && !enr && <div className="notice">ასე ხედავს გაკვეთილს მსმენელი. შენი პროგრესი არ აღირიცხება.</div>}
          <LessonView
            key={lessonId}
            staff={isStaff && !enr}
            result={results?.[0] ? { pct: Number(results[0].max_score) > 0 ? Math.round((100 * Number(results[0].score)) / Number(results[0].max_score)) : 0, passed: !!results[0].passed } : null}
            lesson={{ ...lesson, video_url: videoSrc }}
            questions={questions ?? []}
            done={done.has(lessonId)}
            preview={preview}
            prevHref={prev ? `/courses/${id}/lessons/${prev.id}` : null}
            nextHref={next ? `/courses/${id}/lessons/${next.id}` : `/courses/${id}`}
          />
        </div>
        <aside style={{ display: "grid", gap: 18, alignContent: "start" }}>
          <div className="pane">
            <h3>პროგრამა</h3>
            {enr && <div className="pb" style={{ margin: "8px 0 10px" }}><i style={{ width: `${pct}%` }} /></div>}
            <ul className="lessons">
              {lessons.map((l, i) => {
                const open = !!enr || isStaff || (l.is_preview && l.kind !== "quiz" && l.kind !== "exam");
                return (
                  <li key={l.id}>
                    <Link href={open ? `/courses/${id}/lessons/${l.id}` : `/courses/${id}`} className={l.id === lessonId ? "on" : ""}>
                      <span className={`dot ${done.has(l.id) ? "d" : ""}`}>{done.has(l.id) ? "✓" : open ? i + 1 : "🔒"}</span>
                      <span>{l.title}<br /><span className="small muted">{KIND_LABEL[l.kind]} · {l.duration_min} წთ</span></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          {enr && <Notes key={lessonId} lessonId={lessonId} initial={note?.body ?? ""} />}
        </aside>
      </div>
    </section>
  );
}
