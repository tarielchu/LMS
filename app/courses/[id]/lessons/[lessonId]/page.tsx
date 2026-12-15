import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { KIND_LABEL } from "@/lib/format";
import LessonView from "./LessonView";
import Notes from "./Notes";
import Icon from "@/components/Icon";
import LessonList, { freeLook } from "@/components/LessonList";
import Tally from "@/components/Hours";

export default async function LessonPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  const { id, lessonId } = await params;
  const { supabase, user, profile } = await getMe();
  const [{ data: lessons }, { data: meta }, { data: enr }, { data: content }, { data: course }] = await Promise.all([
    supabase.from("lessons").select("id, position, title, kind, is_preview, duration_min").eq("course_id", id).order("position"),
    supabase.from("lessons").select("id, title, kind, pass_pct, quiz_role, is_preview, duration_min").eq("id", lessonId).eq("course_id", id).single(),
    user ? supabase.from("enrollments").select("course_id").eq("user_id", user.id).eq("course_id", id).maybeSingle() : Promise.resolve({ data: null }),
    // text and video come from a function that checks enrolment; the table itself does not give them out
    supabase.rpc("lms_lesson_content", { p_lesson: lessonId }).maybeSingle<{ body: string; video_url: string | null }>(),
    supabase.from("courses").select("title, hours, published, trainer_id").eq("id", id).maybeSingle(),
  ]);
  if (!meta || !lessons || !course) notFound();
  const isStaff = !!profile && (profile.role === "admin" || course.trainer_id === profile.id);
  const lesson = { ...meta, body: content?.body ?? "", video_url: content?.video_url ?? null };
  const preview = !enr && !isStaff && lesson.is_preview && lesson.kind !== "quiz" && lesson.kind !== "exam";
  if (!course.published && !isStaff) {
    return (
      <section className="band"><div className="wrap empty" style={{ maxWidth: 560 }}>
        <p className="lead">ტრენინგი დროებით დახურულია. თქვენი ჩანაწერი შენახულია.</p>
        <Link className="btn" href={`/courses/${id}`}>ტრენინგის გვერდი</Link>
      </div></section>
    );
  }
  if (!enr && !preview && !isStaff) {
    if (!user) redirect(`/login?next=${encodeURIComponent(`/courses/${id}/lessons/${lessonId}`)}`);
    return (
      <section className="band"><div className="wrap empty" style={{ maxWidth: 560 }}>
        <p className="lead">ამ გაკვეთილის სანახავად ჩაირიცხეთ ტრენინგზე.</p>
        <Link className="btn" href={`/courses/${id}`}>ტრენინგის გვერდი</Link>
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
  const count = lessons.filter((l) => done.has(l.id)).length, hours = Number(course.hours) || 0;

  return (
    <section className="band" style={{ paddingTop: 12 }}>
      <div className="wrap">
        <Link href={`/courses/${id}`} className="back" style={{ minHeight: 44 }}><Icon n="left" size={18} />{course.title}</Link>
      </div>
      <div className="wrap lesson">
        <div>
          <h1 style={{ margin: "0 0 22px" }}>{lesson.title}</h1>
          <dl className="facts" style={{ margin: "0 0 26px" }}>
            <div><dt>გაკვეთილი</dt><dd className="mono">{idx + 1}/{lessons.length}</dd></div>
            <div><dt>სახე</dt><dd>{KIND_LABEL[lesson.kind]}</dd></div>
            <div><dt>ხანგრძლივობა</dt><dd>{lesson.duration_min} წუთი</dd></div>
            {user && enr && <div><dt>მდგომარეობა</dt><dd style={done.has(lessonId) ? { color: "var(--ok)" } : undefined}>{done.has(lessonId) ? "დასრულებულია" : "მიმდინარეობს"}</dd></div>}
          </dl>
          {preview && (
            <div className="notice">
              ეს გაკვეთილი ჩარიცხვამდეც ღიაა. სრული ტრენინგისთვის <Link href={`/courses/${id}`}><b>ჩაირიცხეთ</b></Link>.
            </div>
          )}
          {isStaff && !enr && <div className="notice">ასე ხედავს გაკვეთილს მსმენელი. თქვენი პროგრესი არ აღირიცხება.</div>}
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
            last={!next}
          />
        </div>
        <aside className="stack">
          <details className="pane fold" open>
            <summary>ტრენინგის შინაარსი<Icon n="down" /></summary>
            <LessonList course={id} lessons={lessons} done={done} now={lessonId} open={(l) => !!enr || isStaff || freeLook(l)} />
            <div className="total small" style={{ marginTop: 0, paddingTop: 12 }}>
              {enr ? <span>დასრულებულია <span className="num">{count}/{lessons.length}</span></span> : <span />}
              <span>სულ <span className="num">{lessons.reduce((a, l) => a + l.duration_min, 0)}</span> წთ</span>
            </div>
          </details>
          {enr && hours > 0 && (
            <div>
              <div className="row between" style={{ marginBottom: 8 }}><b>{hours} საათი</b><span className="small muted">{count >= lessons.length ? "დასრულებულია" : "მიმდინარე"}</span></div>
              <Tally n={hours} size="m" tone={count >= lessons.length ? "ok" : "wait"} />
              <p className="small muted" style={{ margin: "10px 0 0" }}>საათები თქვენს ჩანაწერში სერტიფიკატთან ერთად დადასტურდება.</p>
            </div>
          )}
          {enr && <Notes key={lessonId} lessonId={lessonId} initial={note?.body ?? ""} />}
        </aside>
      </div>
    </section>
  );
}
