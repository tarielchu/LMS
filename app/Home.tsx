import Link from "next/link";
import QRCode from "qrcode";
import type { SupabaseClient } from "@supabase/supabase-js";
import { GAME, KIND_LABEL, WEEKDAYS, addDays, clock, dayMonth, dayOf, daysBetween, fmtDate, today, weekdayNo } from "@/lib/format";
import { FEW_ONLINE, featured } from "@/lib/home";
import { finished } from "@/lib/record";
import { Courses, Trainings } from "@/components/Register";
import Tally, { Squares, sumHours } from "@/components/Hours";
import Weeks, { placeName, type Meeting } from "@/components/Weeks";
import DailyQuestion from "@/components/DailyQuestion";
import Icon from "@/components/Icon";

type Rec = { id: string; title: string; hours: number; level: string; category: string | null };
type Weak = { topic: string; total: number; wrong: number };
type Lesson = { id: string; position: number; title: string; kind: string; duration_min: number };
type Enr = { course_id: string; courses: { id: string; title: string; hours: number; published: boolean; source: string; categories: { name: string } | null; lessons: Lesson[] } };
type Row = { key: string; day: string; what: string; course: string; href: string; time?: string; place?: string };

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lms.emofa.ge";
const left = (n: number) => (n === 0 ? "დღეს" : n === 1 ? "ხვალ" : <>დარჩა <span className="num">{n}</span> დღე</>);

export default async function Home({ db, me, show }: { db: SupabaseClient; me: { id: string; full_name: string }; show: string }) {
  const now = new Date().toISOString(), day = dayOf(now), monday = addDays(day, -weekdayNo(day));
  const [{ data: enr }, { data: prog }, { data: dues }, { items: done, confirmed }, rec, weak, dq, academy, { count: nOnline }] = await Promise.all([
    db.from("enrollments").select("course_id, courses!inner(id, title, hours, published, source, categories(name), lessons(id, position, title, kind, duration_min))").eq("user_id", me.id).is("completed_at", null)
      // an academy's training is shown from the first day, also while its trainer still prepares the lessons
      .or("published.eq.true,and(source.eq.erp,erp_closed_at.is.null)", { referencedTable: "courses" }).returns<Enr[]>(),
    db.from("lesson_progress").select("lesson_id, completed_at").eq("user_id", me.id).order("completed_at", { ascending: false }),
    db.from("assignments").select("course_id, due_date").eq("user_id", me.id).not("due_date", "is", null).returns<{ course_id: string; due_date: string }[]>(),
    finished(db, me.id),
    db.rpc("lms_recommendations"),
    db.rpc("lms_my_weak_topics"),
    GAME ? db.rpc("daily_question") : Promise.resolve({ data: null }),
    featured(db, 6),
    db.from("courses").select("id", { count: "exact", head: true }).eq("published", true).eq("source", "lms"),
  ]);
  // a finished training can still have a meeting ahead
  const mine = [...(enr ?? []), ...done.map((e) => ({ course_id: e.id }))].map((e) => e.course_id);
  const { data: sess } = mine.length
    ? await db.from("course_sessions").select("id, title, starts_at, location, course_id").in("course_id", mine).gte("starts_at", `${monday}T00:00:00+04:00`).order("starts_at").limit(200).returns<(Meeting & { course_id: string })[]>()
    : { data: [] };
  const order = new Map(prog?.map((p, i) => [p.lesson_id as string, i])), dueOf = new Map(dues?.map((d) => [d.course_id, d.due_date]));
  const active = (enr ?? []).map(({ courses: c }) => {
    const ls = c.lessons.slice().sort((a, b) => a.position - b.position), todo = ls.filter((l) => !order.has(l.id));
    return {
      ...c, hours: Number(c.hours) || 0, total: ls.length, done: ls.length - todo.length, minutes: todo.reduce((a, l) => a + l.duration_min, 0), due: dueOf.get(c.id) ?? null,
      next: c.published ? todo[0] : undefined, no: ls.indexOf(todo[0]) + 1, meetings: (sess ?? []).filter((s) => s.course_id === c.id),
      last: Math.min(Infinity, ...ls.map((l) => order.get(l.id) ?? Infinity)), // the smaller, the more recently studied
    };
  }).sort((a, b) => a.last - b.last || b.done - a.done);
  type C = (typeof active)[number];
  const go = active.find((c) => c.next), ahead = (sess ?? []).filter((s) => s.starts_at > now), soon = ahead[0];
  const open = (c: C) => (c.next ? `/courses/${c.id}/lessons/${c.next.id}` : `/courses/${c.id}`);
  const state = (c: C) => (!c.published || !c.total ? "ტრენერი მასალას ამზადებს" : `დასრულებულია ${c.done} / ${c.total}${c.minutes ? `, დარჩა ${c.minutes} წთ` : ""}`);

  const title = new Map([...done, ...active].map((c) => [c.id, c.title]));
  const lanes = [
    ...active.map((c) => ({ id: c.id, href: open(c), name: c.title, meta: state(c), meetings: c.meetings as Meeting[], due: c.due, minutes: c.published ? c.minutes : 0 })),
    ...done.map((c) => ({ id: c.id, href: `/courses/${c.id}`, name: c.title, meta: c.code ? "დასრულებულია, სერტიფიკატი გაცემულია" : "დასრულებულია", meetings: (sess ?? []).filter((s) => s.course_id === c.id && s.starts_at > now) as Meeting[], due: null, minutes: 0 }))
      .filter((c) => c.meetings.some((m) => dayOf(m.starts_at) < addDays(monday, 21))),
  ];
  const all = ([
    ...ahead.map((s) => ({ key: s.id, day: dayOf(s.starts_at), time: clock(s.starts_at), what: s.title, course: title.get(s.course_id)!, href: `/courses/${s.course_id}`, place: placeName(s.location) })),
    ...active.filter((c) => c.due).map((c) => ({ key: `d${c.id}`, day: c.due!, what: "ტრენინგის დასრულება", course: c.title, href: open(c) })),
  ] as Row[]).sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? "99").localeCompare(b.time ?? "99"));
  const rows = all.filter((r) => (show === "meet" ? r.time : show === "due" ? !r.time : true)).slice(0, 12);
  const weakTopics = ((weak.data ?? []) as Weak[]).filter((w) => w.wrong > 0).slice(0, 5);
  const recs = ((rec.data ?? []) as Rec[]).slice(0, 4);
  const qr = new Map(await Promise.all(confirmed.slice(0, 12).map(async (e) => [e.code, await QRCode.toString(`${site}/verify/${e.code}`, { type: "svg", margin: 0, color: { dark: "#1a1614ff", light: "#ffffff00" } })] as const)));
  const name = me.full_name.trim().split(" ")[0];

  let no = 0;
  const section = (id: string, head: string, body: React.ReactNode) => (
    <section className="sec" id={id} key={id} aria-labelledby={`h-${id}`}>
      <header><span className="mono" aria-hidden>{++no}</span><h2 id={`h-${id}`}>{head}</h2></header>
      <div>{body}</div>
    </section>
  );
  const register = academy.items.length > 0 && (
    <section className="band sheet" key="academy"><div className="wrap">
      <div className="sec-head"><h2 className="title">{academy.soon ? "აკადემიაში მალე იწყება" : "აკადემიის ტრენინგები"}</h2><Link className="more" href="/catalog?tab=academy">ტრენინგების რეესტრი</Link></div>
      <Trainings items={academy.items} />
    </div></section>
  );
  const courses = recs.length > 0 && (
    <section className="band sheet" key="recs"><div className="wrap">
      <div className="sec-head"><h2 className="title">თქვენთვის შერჩეული კურსები</h2><Link className="more" href="/catalog?tab=online">ყველა ონლაინ კურსი</Link></div>
      <Courses items={recs} />
    </div></section>
  );

  return (
    <>
      <section className="band page-top">
        <div className="wrap half mine">
          <div>
            <div>
              <p className="muted" style={{ margin: "0 0 6px" }}>მდგომარეობა: {today()} {day.slice(0, 4)}</p>
              <h1 style={{ margin: 0, maxWidth: "none" }}>{name ? `${name}, თქვენი ჩანაწერი` : "თქვენი ჩანაწერი"}</h1>
            </div>
            <div className="sums">
              <div className="sum-row">
                <span><b style={{ display: "block" }}>დადასტურებული</b><span className="small muted">{confirmed.length} სერტიფიკატი</span></span>
                <Tally n={sumHours(confirmed)} size="l" tone="ok" />
                <b style={{ color: "var(--acc)" }}><span className="mono">{sumHours(confirmed)}</span> სთ</b>
            </div>
              <div className="sum-row last">
                <span><b style={{ display: "block" }}>მიმდინარე</b><span className="small muted">{active.length} ტრენინგი</span></span>
                <Tally n={sumHours(active)} size="l" tone="wait" />
                <b><span className="mono">{sumHours(active)}</span> სთ</b>
            </div>
              <p className="small muted" style={{ margin: "12px 0 0" }}>ერთი ხაზი ერთი საათია. მიმდინარე ტრენინგის საათები ფანქრითაა მონიშნული და სერტიფიკატის მიღებისას ჩაიწერება მელნით.</p>
            </div>
          </div>
          <div className="dark next">
            {go ? (
              <>
                <p>{go.done ? "შემდეგი გაკვეთილი" : "პირველი გაკვეთილი"}</p>
                <h2 className="title">{go.next!.title}</h2>
                <p>{go.title}. გაკვეთილი <span className="mono">{go.no}/{go.total}</span>, {KIND_LABEL[go.next!.kind]}, <span className="mono">{go.next!.duration_min}</span> წუთი.</p>
                <div className="row" style={{ gap: "16px 28px" }}>
                  <Link className="btn big" href={open(go)}><Icon n="play" size={18} />{go.done ? "გაგრძელება" : "დაწყება"}</Link>
                  <span className="small row"><Squares total={go.total} done={go.done} />დასრულებულია {go.done} გაკვეთილი {go.total}-დან</span>
                </div>
              </>
            ) : soon ? (
              <>
                <p>შემდეგი შეხვედრა</p>
                <h2 className="title">{soon.title}</h2>
                <p>{title.get(soon.course_id)}. {dayMonth(dayOf(soon.starts_at))}, <span className="mono">{clock(soon.starts_at)}</span>, {placeName(soon.location)}.</p>
                <Link className="btn big" href={`/courses/${soon.course_id}`}>ტრენინგის გვერდი</Link>
              </>
            ) : active.length ? (
              <>
                <p>შემდეგი ნაბიჯი</p>
                <h2 className="title">ტრენერი მასალას ამზადებს</h2>
                <p>როცა გაკვეთილი ან შეხვედრა დაინიშნება, აქ გამოჩნდება.</p>
                <Link className="btn big" href={`/courses/${active[0].id}`}>ტრენინგის გვერდი</Link>
              </>
            ) : (
              <>
                <p>შემდეგი ნაბიჯი</p>
                <h2 className="title">აირჩიეთ ტრენინგი</h2>
                <p>მიმდინარე ტრენინგი არ გაქვთ. რეესტრში იპოვეთ თემა, რომელიც ახლა გჭირდებათ.</p>
                <Link className="btn big" href="/catalog">რეესტრის გახსნა</Link>
              </>
            )}
          </div>
        </div>
      </section>

      {lanes.length > 0 && (
        <section className="band" style={{ paddingTop: 8 }} aria-label="სამი კვირის დაფა">
          <div className="wrap"><Weeks lanes={lanes} /></div>
        </section>
      )}

      <div className="band sheet">
        <div className="wrap">
          {section("run", "მიმდინარე ტრენინგები", active.length ? (
            <div className="run">
              <div className="head" aria-hidden><span>ტრენინგი</span><span>საათები</span><span>გაკვეთილები</span><span>დასრულების ვადა</span><span /></div>
              {active.map((c) => (
                <div key={c.id}>
                  <span><span className="t">{c.title}</span><span className="small muted">{c.source === "erp" ? "აკადემიის ტრენინგი" : c.categories?.name}</span></span>
                  <span className="hrs">{c.hours > 0 ? <><b className="mono">{c.hours}</b><Tally n={c.hours} tone="wait" /></> : <span className="small muted">დაზუსტდება</span>}</span>
                  <span className="row">{c.published && c.total > 0 ? <><Squares total={c.total} done={c.done} /><span className="mono">{c.done}/{c.total}</span></> : <span className="small muted">მზადდება</span>}</span>
                  <span style={{ lineHeight: 1.35 }}>{c.due ? <><b style={{ display: "block", color: c.due < day ? "var(--bad)" : undefined }}><span className="nar">ვადა: </span>{dayMonth(c.due)}</b><span className="small muted">{c.due < day ? "ვადა გავიდა" : left(daysBetween(day, c.due))}</span></> : <span className="small muted">ვადის გარეშე</span>}</span>
                  <Link className="end" href={open(c)} aria-label={`${c.title}: ${c.done ? "გაგრძელება" : "გახსნა"}`}>{c.done ? "გაგრძელება" : "გახსნა"}</Link>
                </div>
              ))}
              <div className="rows-end" style={{ padding: 0 }} />
            </div>
          ) : <p style={{ margin: 0 }}>მიმდინარე ტრენინგი არ გაქვთ. <Link href="/catalog">კატალოგის გახსნა</Link></p>)}

          {all.length > 0 && section("dates", "შეხვედრები და ვადები", (
            <>
              <nav className="chips" aria-label="რა გამოჩნდეს" style={{ marginBottom: 18 }}>
                {[["", "ყველა"], ["meet", "შეხვედრები"], ["due", "ვადები"]].map(([k, label]) => <Link key={k} scroll={false} href={k ? `/?show=${k}` : "/"} className={`chip ${show === k ? "on" : ""}`} aria-current={show === k ? "true" : undefined}>{label}</Link>)}
              </nav>
              <div className="meet">
                <div className="head" aria-hidden><span>თარიღი</span><span>დრო</span><span>დასახელება</span><span>ტრენინგი</span><span>ადგილი</span></div>
                {rows.map((r) => (
                  <div key={r.key}>
                    <span><b className="mono">{Number(r.day.slice(8))}</b> {dayMonth(r.day).split(" ")[1]}, <span className="muted">{WEEKDAYS[weekdayNo(r.day)]}</span></span>
                    <span>{r.time ? <span className="mono">{r.time}</span> : <span className="due" style={r.day < day ? { background: "var(--bad)" } : undefined}>ვადა</span>}</span>
                    <b style={{ lineHeight: 1.35 }}>{r.what}</b>
                    <Link href={r.href}>{r.course}</Link>
                    <span>{r.place}</span>
                  </div>
                ))}
                {!rows.length && <div style={{ display: "block" }}>{show === "due" ? "ვადა არ გაქვთ დანიშნული." : "დაგეგმილი შეხვედრა არ გაქვთ."}</div>}
              </div>
              <p className="rows-end" style={{ margin: 0, paddingTop: 14 }}><Link href="/calendar">კალენდრის გახსნა</Link></p>
            </>
          ))}

          {done.length > 0 && section("docs", "დასრულებული ტრენინგები და დოკუმენტები", (
            <>
              <div className="fin">
                <div className="head" aria-hidden><span>ტრენინგი</span><span>საათები</span><span>დოკუმენტი</span><span /></div>
                {done.map((e) => (
                  <div key={e.id}>
                    <span><Link className="t" href={`/courses/${e.id}`} style={{ textDecoration: "none" }}>{e.title}</Link><span className="small muted">{[e.source === "erp" ? "აკადემიის ტრენინგი" : e.topic, fmtDate(e.date)].filter(Boolean).join(", ")}</span></span>
                    <span className="hrs" style={{ color: e.code ? "var(--acc)" : undefined }}>{e.hours > 0 && <><b className="mono">{e.hours}</b><Tally n={e.hours} tone={e.code ? "ok" : "wait"} /></>}</span>
                    {e.code ? (
                      <span className="row" style={{ gap: 16, flexWrap: "nowrap" }}>
                        {qr.has(e.code) && <span aria-hidden style={{ width: 64, height: 64, padding: 4, background: "var(--on)", flex: "none" }} dangerouslySetInnerHTML={{ __html: qr.get(e.code)! }} />}
                        <span style={{ lineHeight: 1.35 }}><span className="tiny muted" style={{ display: "block" }}>სერტიფიკატი</span><b className="mono">{e.code}</b></span>
                      </span>
                    ) : <span className="small muted">{e.source === "erp" ? "სერტიფიკატს აკადემია გასცემს" : "სერტიფიკატი ჯერ არ არის"}</span>}
                    <span>{e.code && <Link className="more" href={`/verify/${e.code}`}>ნახვა და PDF</Link>}</span>
                  </div>
                ))}
              </div>
              <div className="total">
                <span>ჩანაწერში დადასტურებულია სულ <b style={{ color: "var(--acc)" }}><span className="mono">{sumHours(confirmed)}</span> საათი</b>, <span className="mono">{confirmed.length}</span> დოკუმენტით.</span>
                {confirmed.length > 0 && <Link className="btn ghost" href="/record">ამონაწერი, PDF</Link>}
              </div>
            </>
          ))}

          {weakTopics.length > 0 && section("weak", "გასამეორებელი თემები", (
            <>
              {weakTopics.map((w) => {
                const r = Math.round((100 * (w.total - w.wrong)) / w.total);
                return (
                  <div key={w.topic} className="row between" style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}>
                    <b>{w.topic}</b>
                    <span className="row"><span className="pb" style={{ width: 160 }}><i style={{ width: `${r}%` }} /></span><span className="small"><span className="num">{r}%</span> სწორი</span></span>
                  </div>
                );
              })}
              <p className="small muted" style={{ margin: "14px 0 0" }}>ამ თემებზე ქვიზებში შეცდომა დაუშვით. გადახედეთ გაკვეთილს და ქვიზი თავიდან გაიარეთ.</p>
            </>
          ))}
          {GAME && dq.data && section("daily", "დღის კითხვა", <DailyQuestion q={dq.data} />)}
        </div>
      </div>
      {/* few online courses yet: the academy's trainings before the suggested courses */}
      {(nOnline ?? 0) < FEW_ONLINE ? [register, courses] : [courses, register]}
    </>
  );
}
