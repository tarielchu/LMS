import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { KIND_LABEL, XP_PER_LEVEL, clock, fmtDay, level, today } from "@/lib/format";
import { FEW_ONLINE, featured } from "@/lib/home";
import { AcademyCard, CourseCard, Empty } from "@/components/Cards";
import { Cover, Path, Ring } from "@/components/Bars";
import DailyQuestion from "@/components/DailyQuestion";
import Icon from "@/components/Icon";

type Rec = { id: string; title: string; cover_color: string; hours: number; level: string; category: string | null; rating: number | null; learners: number };
type Weak = { topic: string; total: number; wrong: number };
type Enr = { course_id: string; courses: { id: string; title: string; cover_color: string; published: boolean; lessons: { id: string; position: number; title: string; kind: string; duration_min: number }[] } };

const greeting = () => {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Tbilisi" }));
  return h >= 5 && h < 12 ? "დილა მშვიდობისა" : h >= 18 || h < 5 ? "საღამო მშვიდობისა" : "დღე მშვიდობისა";
};

export default async function Home({ db, me }: { db: SupabaseClient; me: { id: string; full_name: string; xp: number; streak_days: number } }) {
  const [{ data: enr }, { data: prog }, dq, rec, weak, sess, academy, { count: certs }, { count: nOnline }] = await Promise.all([
    db.from("enrollments").select("course_id, courses!inner(id, title, cover_color, published, lessons(id, position, title, kind, duration_min))").eq("user_id", me.id).is("completed_at", null)
      // an academy's training is shown from the first day, also while its trainer still prepares the lessons
      .or("published.eq.true,and(source.eq.erp,erp_closed_at.is.null)", { referencedTable: "courses" }).returns<Enr[]>(),
    db.from("lesson_progress").select("lesson_id, completed_at").eq("user_id", me.id).order("completed_at", { ascending: false }),
    db.rpc("daily_question"),
    db.rpc("lms_recommendations"),
    db.rpc("lms_my_weak_topics"),
    db.from("course_sessions").select("id, title, starts_at, course_id, courses(title)").gte("starts_at", new Date().toISOString()).order("starts_at").limit(20)
      .returns<{ id: string; title: string; starts_at: string; course_id: string; courses: { title: string } }[]>(),
    featured(db, 4),
    db.from("certificates").select("code", { count: "exact", head: true }).eq("user_id", me.id),
    db.from("courses").select("id", { count: "exact", head: true }).eq("published", true).eq("source", "lms"),
  ]);
  // few online courses yet: the academy's trainings before the suggested courses
  const few = (nOnline ?? 0) < FEW_ONLINE;
  const order = new Map(prog?.map((p, i) => [p.lesson_id as string, i]));
  const active = (enr ?? []).map(({ courses: c }) => {
    const ls = c.lessons.slice().sort((a, b) => a.position - b.position);
    return {
      ...c, total: ls.length, done: ls.filter((l) => order.has(l.id)).length,
      next: c.published ? ls.find((l) => !order.has(l.id)) : undefined,
      last: Math.min(Infinity, ...ls.map((l) => order.get(l.id) ?? Infinity)), // the smaller, the more recently studied
    };
  }).sort((a, b) => a.last - b.last || b.done - a.done);
  const now = active.find((c) => c.next);
  const mine = new Set(enr?.map((e) => e.course_id));
  const sessions = (sess.data ?? []).filter((s) => mine.has(s.course_id)).slice(0, 3);
  const weakTopics = ((weak.data ?? []) as Weak[]).filter((w) => w.wrong > 0).slice(0, 5);
  const recs = ((rec.data ?? []) as Rec[]).slice(0, 4);
  const name = me.full_name.trim().split(" ")[0];

  return (
    <>
      <section className="band hero">
        <Ring />
        <div className="wrap hello">
          <div>
            <p className="small">{today()}</p>
            <h1>{greeting()}{name && `, ${name}`}</h1>
            {now ? (
              <div className="next">
                <div>
                  <span className="small">{now.done ? "შემდეგი გაკვეთილი" : "დაიწყეთ აქედან"}</span>
                  <b>{now.next!.title}</b>
                  <span className="small">{now.title} · {KIND_LABEL[now.next!.kind]}, {now.next!.duration_min} წთ</span>
                </div>
                <Link className="btn light" href={`/courses/${now.id}/lessons/${now.next!.id}`}><Icon n="play" size={18} />{now.done ? "გაგრძელება" : "დაწყება"}</Link>
              </div>
            ) : (
              <div className="next">
                <div><b>აირჩიეთ პირველი ნაბიჯი</b><span className="small">მიმდინარე კურსი არ გაქვთ. კატალოგში იპოვეთ თემა, რომელიც ახლა გჭირდებათ.</span></div>
                <Link className="btn light" href="/catalog">კატალოგი</Link>
              </div>
            )}
          </div>
          <div className="glass">
            <Link href="/leaderboard"><b>{level(me.xp)}</b><span>დონე, კიდევ {XP_PER_LEVEL - (me.xp % XP_PER_LEVEL)} XP</span></Link>
            <div><b>{me.streak_days}</b><span>{me.streak_days === 1 ? "დღე" : "დღე"} ზედიზედ</span></div>
            <Link href="/profile"><b>{certs ?? 0}</b><span>სერტიფიკატი</span></Link>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap two">
          <div className="stack" style={{ gap: 34 }}>
            <div>
              <div className="sec-head"><h2>ჩემი კურსები</h2>{active.length > 0 && <Link className="more" href="/profile">ყველა ჩემი კურსი</Link>}</div>
              {active.length ? (
                <div className="pane list">
                  {active.map((c) => (
                    <Link key={c.id} href={`/courses/${c.id}`}>
                      <Cover square seed={c.id} color={c.cover_color} />
                      <span className="grow">
                        <b style={{ display: "block", lineHeight: 1.4 }}>{c.title}</b>
                        {c.published && c.total > 0 && <span style={{ display: "block", margin: "8px 0 4px", maxWidth: 420 }}><Path total={c.total} done={c.done} /></span>}
                        <span className="small muted">{c.published ? `გავლილია ${c.done} / ${c.total}` : "ტრენერი მასალას ამზადებს"}</span>
                      </span>
                      <Icon n="right" />
                    </Link>
                  ))}
                </div>
              ) : <Empty title="აქტიური კურსი არ გაქვთ"><Link href="/catalog" className="btn">კურსის არჩევა</Link></Empty>}
            </div>
            {(few ? ["academy", "recs"] : ["recs", "academy"]).map((part) => part === "recs" ? recs.length > 0 && (
              <div key="recs">
                <div className="sec-head"><h2>თქვენთვის შერჩეული</h2><Link className="more" href="/catalog?tab=online">ყველა ონლაინ კურსი</Link></div>
                <div className="grid">{recs.slice(0, recs.length === 3 ? 2 : 4).map((c) => <CourseCard key={c.id} c={c} />)}</div>
              </div>
            ) : academy.items.length > 0 && (
              <div key="academy">
                <div className="sec-head"><h2>{academy.soon ? "აკადემიაში მალე იწყება" : "აკადემიის ტრენინგები"}</h2><Link className="more" href="/catalog?tab=academy">ყველა ტრენინგი</Link></div>
                <div className="grid">{academy.items.map((c) => <AcademyCard key={c.erp_id} c={c} />)}</div>
              </div>
            ))}
          </div>
          <div className="stack">
            {dq.data && <DailyQuestion q={dq.data} />}
            <div className="pane">
              <div className="sec-head"><h2>მომავალი შეხვედრები</h2><Link className="more" href="/calendar">კალენდარი</Link></div>
              {sessions.length ? (
                <div className="list">
                  {sessions.map((s) => (
                    <Link key={s.id} href={`/courses/${s.course_id}`}>
                      <span className="date"><b>{fmtDay(s.starts_at).split(" ")[0]}</b><span>{fmtDay(s.starts_at).split(" ")[1]}</span></span>
                      <span className="grow"><b>{s.title}</b><span className="small muted" style={{ display: "block" }}>{clock(s.starts_at)} · {s.courses.title}</span></span>
                    </Link>
                  ))}
                </div>
              ) : <p className="muted small">დაგეგმილი შეხვედრა არ გაქვთ.</p>}
            </div>
            <div className="pane">
              <h2>გასამეორებელი თემები</h2>
              {weakTopics.length ? (
                <>
                  {weakTopics.map((w) => {
                    const r = Math.round((100 * (w.total - w.wrong)) / w.total);
                    return (
                      <div key={w.topic} style={{ margin: "0 0 14px" }}>
                        <div className="row small between"><b>{w.topic}</b><span className="muted">{r}% სწორი</span></div>
                        <div className="pb" style={{ marginTop: 5 }}><i style={{ width: `${r}%`, background: r < 50 ? "var(--bad)" : undefined }} /></div>
                      </div>
                    );
                  })}
                  <p className="small muted">გაიმეორეთ გაკვეთილი და ქვიზი თავიდან გაიარეთ.</p>
                </>
              ) : <p className="muted small">ქვიზების შემდეგ აქ დაინახავთ თემებს, რომლებშიც შეცდომა დაუშვით.</p>}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
