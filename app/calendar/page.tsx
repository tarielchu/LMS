import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { gcalUrl } from "@/lib/cal";
import { WEEKDAYS, clock, dayMonth, dayOf, weekdayNo } from "@/lib/format";
import { ACADEMY, Empty, type Academy } from "@/components/Register";
import { placeName } from "@/components/Weeks";

export const metadata: Metadata = { title: "კალენდარი" };
type S = { id: string; title: string; starts_at: string; duration_min: number; location: string; course_id: string; courses: { title: string } };
type Row = { day: string; key: string; mine?: boolean; s?: S; a?: Academy };

export default async function Calendar({ searchParams }: { searchParams: Promise<{ only?: string }> }) {
  const { only } = await searchParams;
  const { supabase, user } = await getMe();
  const since = new Date(Date.now() - 3 * 3600e3).toISOString(), today = dayOf(new Date().toISOString());
  const [{ data: sess }, { data: enr }, { data: ac }] = await Promise.all([
    supabase.from("course_sessions").select("id, title, starts_at, duration_min, location, course_id, courses!inner(title)").gte("starts_at", since).order("starts_at").limit(100).returns<S[]>(),
    user ? supabase.from("enrollments").select("course_id").eq("user_id", user.id) : Promise.resolve({ data: [] as { course_id: string }[] }),
    supabase.from("erp_course").select(ACADEMY).gte("next_start", today).eq("shown", true).order("next_start").limit(100).returns<Academy[]>(),
  ]);
  const mine = new Set(enr?.map((e) => e.course_id));
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lms.emofa.ge";
  const all = ([
    ...(sess ?? []).map((s) => ({ day: dayOf(s.starts_at), key: s.id, s, mine: mine.has(s.course_id) })),
    ...(ac ?? []).map((a) => ({ day: a.next_start!, key: `a${a.erp_id}`, a })),
  ] as Row[]).sort((x, y) => x.day.localeCompare(y.day) || Number(!!y.s) - Number(!!x.s) || (x.s?.starts_at ?? "").localeCompare(y.s?.starts_at ?? ""));
  const tab = only === "mine" && user ? "mine" : only === "academy" ? "academy" : "";
  const rows = all.filter((r) => (tab === "mine" ? r.mine : tab === "academy" ? r.a : true));
  // grouped by month: a long list is read by its headings
  const months = new Map<string, Row[]>();
  rows.forEach((r) => { const m = new Date(`${r.day}T12:00:00Z`).toLocaleDateString("ka-GE", { month: "long", year: "numeric", timeZone: "UTC" }); months.set(m, [...(months.get(m) ?? []), r]); });
  const tabs: [string, string, number][] = [["", "ყველა", all.length], ...(user ? [["mine", "ჩემი შეხვედრები", all.filter((r) => r.mine).length] as [string, string, number]] : []), ["academy", "აკადემიის ტრენინგები", (ac ?? []).length]];
  return (
    <>
    <section className="band" style={{ paddingBottom: 0 }}>
      <div className="wrap">
        <h1 style={{ margin: 0 }}>კალენდარი</h1>
        <nav className="tabs" aria-label="რა ჩანს" style={{ marginBottom: 0, borderBottom: 0 }}>
          {tabs.map(([k, label, n]) => <Link key={k} href={k ? `/calendar?only=${k}` : "/calendar"} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined}>{label} <span className="num small">{n}</span></Link>)}
        </nav>
      </div>
    </section>
    <section className="band sheet">
        <div className="wrap">
          {[...months].map(([m, list]) => (
            <section key={m} className="sec">
              <header><h2>{m}</h2></header>
              <div>
                {list.map((r) => (
                  <div key={r.key} className={`evt ${r.mine ? "mine" : ""}`}>
                    <div className="date"><b>{Number(r.day.slice(8))}</b><span className="small">{dayMonth(r.day).split(" ")[1]}, <span className="muted">{WEEKDAYS[weekdayNo(r.day)]}</span></span></div>
                    {r.s ? (
                      <>
                        <div className="grow">
                          <div className="row" style={{ gap: "2px 10px" }}><b>{r.s.title}</b>{r.mine && <span className="tag">ჩემი ტრენინგი</span>}</div>
                          <div className="small muted"><Link href={`/courses/${r.s.course_id}`}>{r.s.courses.title}</Link></div>
                          <div className="small muted"><span className="num">{clock(r.s.starts_at)}</span>, {r.s.duration_min} წუთი, {placeName(r.s.location)}</div>
                        </div>
                        <div className="row" style={{ gap: 6 }}>
                          <a className="btn ghost sm" href={gcalUrl({ ...r.s, course_title: r.s.courses.title }, `${site}/courses/${r.s.course_id}`)} target="_blank" rel="noreferrer" aria-label={`${r.s.title}: Google კალენდარში დამატება`}>Google</a>
                          <a className="btn ghost sm" href={`/sessions/${r.s.id}/ics`} aria-label={`${r.s.title}: ფაილად ჩამოტვირთვა`}>.ics</a>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="grow">
                          <Link href={`/catalog/${r.a!.erp_id}`} style={{ textDecoration: "none" }}><b>{r.a!.title}</b></Link>
                          <div className="small muted">აკადემიის ტრენინგის დაწყება{Number(r.a!.hours) > 0 && `, ${r.a!.hours} საათი`}</div>
                        </div>
                        {r.a!.register_url ? <a className="btn sm" href={r.a!.register_url}>რეგისტრაცია</a> : <Link className="btn ghost sm" href={`/catalog/${r.a!.erp_id}`}>ნახვა</Link>}
                      </>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
          {!rows.length && <Empty title={tab === "mine" ? "შეხვედრა არ გაქვთ დაგეგმილი" : "კალენდარი ჯერ ცარიელია"}><p>როცა ტრენერი შეხვედრას დანიშნავს, აქ გამოჩნდება.</p></Empty>}
        </div>
    </section>
    </>
  );
}
