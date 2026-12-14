import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { fmtDate, level, XP_PER_LEVEL } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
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
  const badges = [
    ["პირველი ნაბიჯი", "პირველი გაკვეთილი", (prog?.length ?? 0) > 0, "#0c69b7"],
    ["ფინიშერი", "პირველი კურსი დასრულდა", finished.length > 0, "#ff5a2e"],
    ["ქვიზის ოსტატი", "ქვიზი 100%-ით", !!perfect, "#6b4fd8"],
    ["კვირის სერია", "7 დღე ზედიზედ", profile.streak_days >= 7, "#0e8f7e"],
    ["მკვლევარი", "3 კურსზე ჩარიცხვა", (enr?.length ?? 0) >= 3, "#d9467a"],
    ["ექსპერტი", "5 დასრულებული კურსი", finished.length >= 5, "#0b1f44"],
  ] as const;

  return (
    <>
      <section className="band hero">
        <div className="wrap row" style={{ gap: 24 }}>
          <div className="av" style={{ width: 88, height: 88, fontSize: 34 }}>{(profile.full_name || "?").slice(0, 1)}</div>
          <div style={{ flex: 1 }}>
            <h1 style={{ margin: 0 }}>{profile.full_name}</h1>
            <div style={{ color: "#c9d6f2" }}>{({ learner: "მსმენელი", trainer: "ტრენერი", admin: "ადმინისტრატორი" } as Record<string, string>)[profile.role]} · {profile.email}</div>
            <div style={{ maxWidth: 420 }}>
              <div className="pb a" style={{ background: "#ffffff26", height: 12, margin: "8px 0 4px" }}><i style={{ width: `${(100 * into) / XP_PER_LEVEL}%` }} /></div>
              <span className="small" style={{ color: "#c9d6f2" }}>დონე {level(profile.xp)} · შემდეგ დონემდე {XP_PER_LEVEL - into} XP</span>
            </div>
          </div>
          <div className="row" style={{ gap: 28 }}>
            <div><b style={{ fontSize: 32 }}>{profile.xp}</b><div className="small">XP</div></div>
            <div><b style={{ fontSize: 32 }}>{profile.streak_days}</b><div className="small">დღის სერია</div></div>
            <div><b style={{ fontSize: 32 }}>{certs?.length ?? 0}</b><div className="small">სერტიფიკატი</div></div>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap two">
          <div style={{ display: "grid", gap: 24 }}>
            <div className="pane">
              <h2>გავლილი ტრენინგები</h2>
              <div className="scroll">
                <table>
                  <thead><tr><th>ტრენინგი</th><th>წყარო</th><th>დასრულდა</th><th>სერტიფიკატი</th></tr></thead>
                  <tbody>
                    {finished.map((e) => (
                      <tr key={e.course_id}>
                        <td><Link href={`/courses/${e.course_id}`}>{e.courses.title}</Link></td>
                        <td><span className="tag">{e.courses.source === "erp" ? "აკადემია" : "LMS"}</span></td>
                        <td>{fmtDate(e.completed_at)}</td>
                        <td>{certOf.get(e.course_id) ? <Link href={`/verify/${certOf.get(e.course_id)}`}>{certOf.get(e.course_id)}</Link> : e.courses.source === "erp" ? <span className="small muted">აკადემია გასცემს</span> : "—"}</td>
                      </tr>
                    ))}
                    {!finished.length && <tr><td colSpan={4} className="muted">ჯერ არცერთი ტრენინგი არ დასრულებულა.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="pane">
              <h2>მიმდინარე</h2>
              {active.map((e) => {
                const n = e.courses.lessons.length || 1;
                const pct = Math.round((100 * e.courses.lessons.filter((l) => doneIds.has(l.id)).length) / n);
                return (
                  <Link key={e.course_id} href={`/courses/${e.course_id}`} style={{ display: "block", textDecoration: "none", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
                    <b>{e.courses.title}</b>
                    <div className="pb a" style={{ margin: "8px 0 4px" }}><i style={{ width: `${pct}%` }} /></div>
                    <span className="small muted">{pct}%</span>
                  </Link>
                );
              })}
              {!active.length && <p className="muted">აქტიური კურსი არ გაქვს. <Link href="/">კატალოგი</Link></p>}
            </div>
          </div>
          <div style={{ display: "grid", gap: 24 }}>
            <div className="pane">
              <h2>მიღწევები</h2>
              <div className="badges">
                {badges.map(([name, hint, on, col]) => (
                  <div key={name} className={`badge ${on ? "" : "off"}`} title={hint}>
                    <svg width="56" height="64" viewBox="0 0 56 64" aria-hidden>
                      <path d="M16 0h10l-4 22H12zM30 0h10l4 22H34z" fill={col} opacity=".6" />
                      <circle cx="28" cy="38" r="22" fill={col} />
                      <path d="M28 28l3 6.5 7 .8-5.2 4.8 1.4 7-6.2-3.6-6.2 3.6 1.4-7-5.2-4.8 7-.8z" fill="#fff" />
                    </svg>
                    <div>{name}</div>
                    <div className="small muted" style={{ fontWeight: 400 }}>{hint}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="pane">
              <h2>ბოლო XP</h2>
              {!xp?.length && <p className="muted small">პირველი XP პირველ გაკვეთილზე დაგხვდება.</p>}
              {xp?.map((x, i) => (
                <div key={i} className="row small" style={{ justifyContent: "space-between", padding: "6px 0" }}>
                  <span>{x.reason}</span><b>+{x.amount}</b>
                </div>
              ))}
            </div>
            <form className="pane" action={saveMyName}>
              <h2>ჩემი მონაცემები</h2>
              {info && <div className="notice ok">{info}</div>}
              {error && <div className="notice bad">{error}</div>}
              <label htmlFor="me_name">სახელი და გვარი</label>
              <input id="me_name" name="full_name" defaultValue={profile.full_name} required minLength={2} maxLength={150} autoComplete="name" />
              <p className="small muted" style={{ margin: "6px 0 12px" }}>ასე დაიბეჭდება სერტიფიკატზე. უკვე გაცემულ სერტიფიკატზე სახელს მხოლოდ ადმინისტრატორი ასწორებს.</p>
              <SubmitButton>შენახვა</SubmitButton>
            </form>
            <form action={signOut}><button className="ghost">გასვლა</button></form>
          </div>
        </div>
      </section>
    </>
  );
}
