import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { level, XP_PER_LEVEL, fmtDate } from "@/lib/format";
import DailyQuestion from "@/components/DailyQuestion";
import { StarRow } from "@/components/Stars";

type Rec = { id: string; title: string; cover_color: string; hours: number; level: string; category: string | null; rating: number | null; learners: number };
type Weak = { topic: string; total: number; wrong: number };

export default async function Plan() {
  const { supabase, profile } = await getMe();
  if (!profile) redirect("/login?next=/plan");
  const [{ data: enr }, { data: prog }, dq, rec, weak, sess] = await Promise.all([
    supabase.from("enrollments").select("course_id, completed_at, courses!inner(id, title, cover_color, published, lessons(id, position, title, kind))").eq("user_id", profile.id).is("completed_at", null)
      // an academy's training is shown from the first day, also while its trainer still prepares the lessons
      .or("published.eq.true,and(source.eq.erp,erp_closed_at.is.null)", { referencedTable: "courses" })
      .returns<{ course_id: string; completed_at: null; courses: { id: string; title: string; cover_color: string; published: boolean; lessons: { id: string; position: number; title: string; kind: string }[] } }[]>(),
    supabase.from("lesson_progress").select("lesson_id").eq("user_id", profile.id),
    supabase.rpc("daily_question"),
    supabase.rpc("lms_recommendations"),
    supabase.rpc("lms_my_weak_topics"),
    supabase.from("course_sessions").select("id, title, starts_at, course_id, courses(title)").gte("starts_at", new Date().toISOString()).order("starts_at").limit(20)
      .returns<{ id: string; title: string; starts_at: string; course_id: string; courses: { title: string } }[]>(),
  ]);
  const done = new Set(prog?.map((p) => p.lesson_id));
  const active = (enr ?? []).map((e) => {
    const ls = e.courses.lessons.slice().sort((a, b) => a.position - b.position);
    const next = e.courses.published ? ls.find((l) => !done.has(l.id)) : undefined;
    return { ...e.courses, pct: Math.round((100 * ls.filter((l) => done.has(l.id)).length) / (ls.length || 1)), next };
  }).sort((a, b) => b.pct - a.pct);
  const myCourses = new Set(enr?.map((e) => e.course_id));
  const sessions = (sess.data ?? []).filter((s) => myCourses.has(s.course_id)).slice(0, 3);
  const weakTopics = ((weak.data ?? []) as Weak[]).filter((w) => w.wrong > 0).slice(0, 5);
  const recs = (rec.data ?? []) as Rec[];
  const into = profile.xp % XP_PER_LEVEL;

  return (
    <>
      <section className="band hero">
        <div className="wrap">
          <h1>ჩემი გეგმა</h1>
          <p>დონე {level(profile.xp)} · შემდეგ დონემდე {XP_PER_LEVEL - into} XP · {profile.streak_days}-დღიანი სერია 🔥</p>
          <div className="pb a" style={{ background: "#ffffff26", height: 10, maxWidth: 420 }}><i style={{ width: `${(100 * into) / XP_PER_LEVEL}%` }} /></div>
        </div>
      </section>
      <section className="band">
        <div className="wrap two">
          <div style={{ display: "grid", gap: 24, alignContent: "start" }}>
            <div className="pane">
              <h2>▶ გააგრძელე</h2>
              {active.length ? active.map((c) => (
                <div key={c.id} className="row" style={{ padding: "12px 0", borderTop: "1px solid var(--line)" }}>
                  <span className="sq" style={{ width: 48, height: 48, borderRadius: 12, flex: "none", background: `linear-gradient(135deg, ${c.cover_color}, var(--navy))` }} />
                  <div style={{ flex: 1 }}>
                    <b>{c.title}</b>
                    <div className="pb a" style={{ margin: "6px 0 2px" }}><i style={{ width: `${c.pct}%` }} /></div>
                    <span className="small muted">{c.published ? <>{c.pct}%{c.next && ` · შემდეგი: ${c.next.title}`}</> : "ტრენერი მასალას ამზადებს"}</span>
                  </div>
                  <Link className="btn acc sm" href={c.next ? `/courses/${c.id}/lessons/${c.next.id}` : `/courses/${c.id}`}>{c.published ? "გაგრძელება" : "ნახვა"}</Link>
                </div>
              )) : <p className="muted">აქტიური კურსი არ გაქვს. აირჩიე ქვემოთ შემოთავაზებულებიდან.</p>}
            </div>
            <div className="pane">
              <h2>✨ შენთვის შერჩეული</h2>
              <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))" }}>
                {recs.map((c) => (
                  <Link key={c.id} href={`/courses/${c.id}`} className="card">
                    <div className="cv" style={{ height: 70, background: `linear-gradient(135deg, ${c.cover_color}, var(--navy))` }}><span>{c.category ?? "კურსი"}</span></div>
                    <div className="in">
                      <b>{c.title}</b>
                      <div className="meta">{c.rating != null && <StarRow value={Number(c.rating)} size={13} />}<span>{c.hours} სთ</span><span>{c.learners} მსმენელი</span></div>
                    </div>
                  </Link>
                ))}
              </div>
              {!recs.length && <p className="muted small">ახალი კურსი ჯერ არ არის: ყველაზე უკვე ჩარიცხული ხარ. 👏</p>}
            </div>
          </div>
          <div style={{ display: "grid", gap: 24, alignContent: "start" }}>
            {dq.data && <DailyQuestion q={dq.data} />}
            <div className="pane">
              <h2>💪 გასაძლიერებელი თემები</h2>
              {weakTopics.length ? weakTopics.map((w) => {
                const r = Math.round((100 * (w.total - w.wrong)) / w.total);
                return (
                  <div key={w.topic} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                    <div className="row small" style={{ justifyContent: "space-between" }}><b>{w.topic}</b><span>{r}% სწორი</span></div>
                    <div className="pb a" style={{ marginTop: 6 }}><i style={{ width: `${r}%`, background: r < 50 ? "var(--bad)" : undefined }} /></div>
                  </div>
                );
              }) : <p className="muted small">ქვიზების გავლის შემდეგ აქ გამოჩნდება თემები, რომლებიც გასამეორებელია.</p>}
              {weakTopics.length > 0 && <p className="small muted">გაიმეორე შესაბამისი გაკვეთილი და გაიარე ქვიზი თავიდან.</p>}
            </div>
            <div className="pane">
              <h2>📅 მომავალი შეხვედრები</h2>
              {sessions.length ? sessions.map((s) => (
                <div key={s.id} className="small" style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                  <b>{s.title}</b><div className="muted">{s.courses.title} · {fmtDate(s.starts_at)} {new Date(s.starts_at).toLocaleTimeString("ka-GE", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" })}</div>
                </div>
              )) : <p className="muted small">დაგეგმილი შეხვედრა არ არის.</p>}
              <Link href="/calendar" className="btn ghost sm" style={{ marginTop: 8 }}>კალენდარი</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
