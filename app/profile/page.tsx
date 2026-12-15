import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { GAME, fmtDate, level, XP_PER_LEVEL } from "@/lib/format";
import { finished } from "@/lib/record";
import SubmitButton from "@/components/SubmitButton";
import Icon, { type IconName } from "@/components/Icon";
import { LookPanel } from "@/components/Look";
import { Squares, sumHours } from "@/components/Hours";
import { signOut } from "../login/actions";
import { saveMyName } from "./actions";

export const metadata: Metadata = { title: "ჩემი პროფილი" };
type Enr = { course_id: string; courses: { title: string; lessons: { id: string }[] } };

export default async function Profile({ searchParams }: { searchParams: Promise<{ info?: string; error?: string }> }) {
  const { info, error } = await searchParams;
  const { supabase, profile } = await getMe();
  if (!profile) return null;
  const [{ data: enr }, { items: done, confirmed }, { data: prog }, { data: xp }] = await Promise.all([
    supabase.from("enrollments").select("course_id, courses!inner(title, lessons(id))").eq("user_id", profile.id).is("completed_at", null).returns<Enr[]>(),
    finished(supabase, profile.id),
    supabase.from("lesson_progress").select("lesson_id, score_pct").eq("user_id", profile.id),
    GAME ? supabase.from("xp_events").select("amount, reason, created_at").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: null }),
  ]);
  const doneIds = new Set(prog?.map((p) => p.lesson_id)), active = enr ?? [];
  const role = ({ learner: "მსმენელი", trainer: "ტრენერი", admin: "ადმინისტრატორი" } as Record<string, string>)[profile.role];

  return (
    <>
      <section className="band page-top">
        <div className="wrap">
          <p className="muted" style={{ margin: 0 }}>{role}</p>
          <h1 style={{ margin: "4px 0 0" }}>{profile.full_name || "მომხმარებელი"}</h1>
          <dl className="facts">
            <div><dt>ელფოსტა</dt><dd style={{ overflowWrap: "anywhere" }}>{profile.email}</dd></div>
            <div><dt>დადასტურებული საათები</dt><dd style={{ color: "var(--acc)" }}>{sumHours(confirmed)} საათი</dd></div>
            <div><dt>სერტიფიკატები</dt><dd>{confirmed.length}</dd></div>
            {GAME && <div><dt>დონე {level(profile.xp)}</dt><dd>{profile.xp} XP, შემდეგამდე {XP_PER_LEVEL - (profile.xp % XP_PER_LEVEL)}</dd></div>}
            {GAME && <div><dt>ზედიზედ</dt><dd>{profile.streak_days} დღე</dd></div>}
          </dl>
        </div>
      </section>
      <section className="band sheet">
        <div className="wrap two rev">
          <div className="stack">
            <div className="pane">
              <div className="sec-head" style={{ marginBottom: 10 }}><h2>დასრულებული ტრენინგები</h2>{confirmed.length > 0 && <Link className="more" href="/record">ამონაწერი, PDF</Link>}</div>
              {done.length ? (
                <div className="list">
                  {done.map((e) => (
                    <div key={e.id} style={{ flexWrap: "wrap" }}>
                      <span className="grow" style={{ flexBasis: 220 }}>
                        <Link href={`/courses/${e.id}`} style={{ textDecoration: "none" }}><b>{e.title}</b></Link>
                        <span className="small muted" style={{ display: "block" }}>{fmtDate(e.date)}{e.hours > 0 && `, ${e.hours} საათი`}{e.source === "erp" && ", აკადემიის ტრენინგი"}</span>
                      </span>
                      {e.code ? <Link href={`/verify/${e.code}`} aria-label={`სერტიფიკატი ${e.code}`}><b className="mono">{e.code}</b></Link> : e.source === "erp" && <span className="small muted">სერტიფიკატს აკადემია გასცემს</span>}
                    </div>
                  ))}
                </div>
              ) : <p className="muted">დასრულებული ტრენინგი ჯერ არ გაქვთ.</p>}
            </div>
            <div className="pane">
              <div className="sec-head" style={{ marginBottom: 10 }}><h2>მიმდინარე ტრენინგები</h2><Link className="more" href="/">ჩემი ჩანაწერი</Link></div>
              {active.length ? (
                <div className="list">
                  {active.map((e) => {
                    const n = e.courses.lessons.length, d = e.courses.lessons.filter((l) => doneIds.has(l.id)).length;
                    return (
                      <Link key={e.course_id} href={`/courses/${e.course_id}`}>
                        <span className="grow"><b>{e.courses.title}</b></span>
                        {n > 0 ? <span className="row"><Squares total={n} done={d} /><span className="mono">{d}/{n}</span></span> : <span className="small muted">მზადდება</span>}
                      </Link>
                    );
                  })}
                </div>
              ) : <p className="muted">მიმდინარე ტრენინგი არ გაქვთ. <Link href="/catalog">კატალოგის გახსნა</Link></p>}
            </div>
            {GAME && <Badges n={prog?.length ?? 0} perfect={!!prog?.some((p) => p.score_pct === 100)} finished={done.length} all={done.length + active.length} streak={profile.streak_days} />}
          </div>
          <aside className="stack">
            <form className="pane" action={saveMyName}>
              <h2>ჩემი მონაცემები</h2>
              {info && <div className="notice ok">{info}</div>}
              {error && <div className="notice bad">{error}</div>}
              <label htmlFor="me_name">სახელი და გვარი</label>
              <input id="me_name" name="full_name" defaultValue={profile.full_name} required minLength={2} maxLength={150} autoComplete="name" />
              <p className="small muted" style={{ margin: "8px 0 16px" }}>ასე დაიბეჭდება სერტიფიკატზე. უკვე გაცემულ სერტიფიკატზე სახელს მხოლოდ ადმინისტრატორი ასწორებს.</p>
              <SubmitButton>შენახვა</SubmitButton>
            </form>
            <div className="pane">
              <h2>გარეგნობა</h2>
              <p className="small muted" style={{ margin: "0 0 16px" }}>არჩევანი თქვენს ანგარიშს ახსოვს და სხვა მოწყობილობაზეც გაგყვებათ.</p>
              <LookPanel />
            </div>
            {GAME && (
              <div className="pane">
                <h2>ბოლო ქულები</h2>
                {!xp?.length && <p className="muted small">პირველ ქულებს პირველ გაკვეთილზე მიიღებთ.</p>}
                {xp?.map((x, i) => <div key={i} className="row small between" style={{ padding: "6px 0", flexWrap: "nowrap" }}><span>{x.reason}</span><b className="num">+{x.amount}</b></div>)}
              </div>
            )}
            <form action={signOut}><button className="ghost"><Icon n="out" size={18} />გასვლა</button></form>
          </aside>
        </div>
      </section>
    </>
  );
}

function Badges({ n, perfect, finished, all, streak }: { n: number; perfect: boolean; finished: number; all: number; streak: number }) {
  const list: [string, string, boolean, IconName][] = [
    ["პირველი ნაბიჯი", "პირველი გაკვეთილი", n > 0, "play"],
    ["ფინიშერი", "პირველი კურსი დასრულდა", finished > 0, "cert"],
    ["ქვიზის ოსტატი", "ქვიზი 100%-ით", perfect, "target"],
    ["კვირის სერია", "7 დღე ზედიზედ", streak >= 7, "flame"],
    ["მკვლევარი", "3 კურსზე ჩარიცხვა", all >= 3, "compass"],
    ["ექსპერტი", "5 დასრულებული კურსი", finished >= 5, "star"],
  ];
  return (
    <div className="pane">
      <h2>მიღწევები</h2>
      <div className="badges">
        {list.map(([name, hint, on, icon]) => <div key={name} className={`badge ${on ? "" : "off"}`}><div className="medal"><Icon n={on ? icon : "lock"} size={26} /></div>{name}<small>{hint}</small></div>)}
      </div>
    </div>
  );
}
