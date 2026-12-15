import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { fmtDate, level, XP_PER_LEVEL } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import Icon, { type IconName } from "@/components/Icon";
import { Path, Ring } from "@/components/Bars";
import { signOut } from "../login/actions";
import { saveMyName } from "./actions";

type Enr = { course_id: string; completed_at: string | null; courses: { title: string; source: string; lessons: { id: string }[] } };

export default async function Profile({ searchParams }: { searchParams: Promise<{ info?: string; error?: string }> }) {
  const { info, error } = await searchParams;
  const { supabase, profile } = await getMe();
  if (!profile) return null;
  const [{ data: enr }, { data: certs }, { data: prog }, { data: xp }] = await Promise.all([
    supabase.from("enrollments").select("course_id, completed_at, courses!inner(title, source, lessons(id))").eq("user_id", profile.id).returns<Enr[]>(),
    supabase.from("certificates").select("code, course_id, issued_at").eq("user_id", profile.id),
    supabase.from("lesson_progress").select("lesson_id, score_pct").eq("user_id", profile.id),
    supabase.from("xp_events").select("amount, reason, created_at").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(8),
  ]);
  const doneIds = new Set(prog?.map((p) => p.lesson_id));
  const finished = enr?.filter((e) => e.completed_at) ?? [];
  const active = enr?.filter((e) => !e.completed_at) ?? [];
  const certOf = new Map(certs?.map((c) => [c.course_id, c.code]));
  const into = profile.xp % XP_PER_LEVEL;
  const perfect = prog?.some((p) => p.score_pct === 100);
  const badges: [string, string, boolean, IconName][] = [
    ["პირველი ნაბიჯი", "პირველი გაკვეთილი", (prog?.length ?? 0) > 0, "play"],
    ["ფინიშერი", "პირველი კურსი დასრულდა", finished.length > 0, "cert"],
    ["ქვიზის ოსტატი", "ქვიზი 100%-ით", !!perfect, "target"],
    ["კვირის სერია", "7 დღე ზედიზედ", profile.streak_days >= 7, "flame"],
    ["მკვლევარი", "3 კურსზე ჩარიცხვა", (enr?.length ?? 0) >= 3, "compass"],
    ["ექსპერტი", "5 დასრულებული კურსი", finished.length >= 5, "star"],
  ];

  return (
    <>
      <section className="band hero">
        <Ring />
        <div className="wrap hello">
          <div className="row" style={{ gap: 20, flexWrap: "nowrap" }}>
            <div className="av" style={{ width: 76, height: 76, fontSize: 30 }}>{(profile.full_name || "?").slice(0, 1)}</div>
            <div>
              <h1 style={{ margin: 0 }}>{profile.full_name || "მომხმარებელი"}</h1>
              <p style={{ overflowWrap: "anywhere" }}>{({ learner: "მსმენელი", trainer: "ტრენერი", admin: "ადმინისტრატორი" } as Record<string, string>)[profile.role]} · {profile.email}</p>
              <div style={{ maxWidth: 380, marginTop: 12 }}>
                <div className="pb"><i style={{ width: `${(100 * into) / XP_PER_LEVEL}%` }} /></div>
                <span className="small">დონე {level(profile.xp)}, შემდეგამდე {XP_PER_LEVEL - into} XP</span>
              </div>
            </div>
          </div>
          <div className="glass">
            <div><b>{profile.xp}</b><span>XP</span></div>
            <div><b>{profile.streak_days}</b><span>დღე ზედიზედ</span></div>
            <div><b>{certs?.length ?? 0}</b><span>სერტიფიკატი</span></div>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap two">
          <div className="stack">
            <div className="pane">
              <h2>მიმდინარე კურსები</h2>
              {active.length ? (
                <div className="list">
                  {active.map((e) => {
                    const n = e.courses.lessons.length, d = e.courses.lessons.filter((l) => doneIds.has(l.id)).length;
                    return (
                      <Link key={e.course_id} href={`/courses/${e.course_id}`}>
                        <span className="grow">
                          <b>{e.courses.title}</b>
                          <span style={{ display: "block", margin: "8px 0 4px" }}><Path total={n} done={d} /></span>
                          <span className="small muted">გავლილია {d} / {n}</span>
                        </span>
                        <Icon n="right" />
                      </Link>
                    );
                  })}
                </div>
              ) : <p className="muted">აქტიური კურსი არ გაქვთ. აირჩიეთ <Link href="/catalog">კატალოგში</Link>.</p>}
            </div>
            <div className="pane">
              <h2>დასრულებული</h2>
              {finished.length ? (
                <div className="list">
                  {finished.map((e) => {
                    const code = certOf.get(e.course_id);
                    return (
                      <div key={e.course_id} style={{ flexWrap: "wrap" }}>
                        <span className="dot d"><Icon n="check" size={17} /></span>
                        <span className="grow" style={{ flexBasis: 200 }}>
                          <Link href={`/courses/${e.course_id}`} style={{ textDecoration: "none" }}><b>{e.courses.title}</b></Link>
                          <span className="small muted" style={{ display: "block" }}>{fmtDate(e.completed_at)}{e.courses.source === "erp" && " · აკადემიის ტრენინგი"}</span>
                        </span>
                        {code ? <Link className="btn ghost sm" href={`/verify/${code}`}><Icon n="cert" size={17} />სერტიფიკატი</Link> : e.courses.source === "erp" && <span className="small muted">სერტიფიკატს აკადემია გასცემს</span>}
                      </div>
                    );
                  })}
                </div>
              ) : <p className="muted">დასრულებული კურსი ჯერ არ გაქვთ.</p>}
            </div>
            <div className="pane">
              <h2>მიღწევები</h2>
              <div className="badges">
                {badges.map(([name, hint, on, icon]) => (
                  <div key={name} className={`badge ${on ? "" : "off"}`}>
                    <div className="medal"><Icon n={on ? icon : "lock"} size={26} /></div>
                    {name}<small>{hint}</small>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="stack">
            <form className="pane" action={saveMyName}>
              <h2>ჩემი მონაცემები</h2>
              {info && <div className="notice ok">{info}</div>}
              {error && <div className="notice bad">{error}</div>}
              <label htmlFor="me_name">სახელი და გვარი</label>
              <input id="me_name" name="full_name" defaultValue={profile.full_name} required minLength={2} maxLength={150} autoComplete="name" />
              <p className="small muted" style={{ margin: "6px 0 14px" }}>ასე დაიბეჭდება სერტიფიკატზე. უკვე გაცემულ სერტიფიკატზე სახელს მხოლოდ ადმინისტრატორი ასწორებს.</p>
              <SubmitButton>შენახვა</SubmitButton>
            </form>
            <div className="pane">
              <h2>ბოლო ქულები</h2>
              {!xp?.length && <p className="muted small">პირველ ქულებს პირველ გაკვეთილზე მიიღებთ.</p>}
              {xp?.map((x, i) => (
                <div key={i} className="row small between" style={{ padding: "6px 0", flexWrap: "nowrap" }}>
                  <span>{x.reason}</span><b className="num">+{x.amount}</b>
                </div>
              ))}
            </div>
            <form action={signOut}><button className="ghost"><Icon n="out" size={18} />გასვლა</button></form>
          </div>
        </div>
      </section>
    </>
  );
}
