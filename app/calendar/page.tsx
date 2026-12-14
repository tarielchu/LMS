import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { gcalUrl, tbilisi } from "@/lib/cal";

type S = { id: string; title: string; starts_at: string; duration_min: number; location: string; course_id: string; courses: { title: string } };

export default async function Calendar() {
  const { supabase, user } = await getMe();
  const since = new Date(Date.now() - 3 * 3600e3).toISOString();
  const [{ data: sess }, { data: enr }] = await Promise.all([
    supabase.from("course_sessions").select("id, title, starts_at, duration_min, location, course_id, courses!inner(title)").gte("starts_at", since).order("starts_at").limit(100).returns<S[]>(),
    user ? supabase.from("enrollments").select("course_id").eq("user_id", user.id) : Promise.resolve({ data: [] as { course_id: string }[] }),
  ]);
  const mine = new Set(enr?.map((e) => e.course_id));
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://emofa-lms.netlify.app";
  const list = (sess ?? []).sort((a, b) => Number(mine.has(b.course_id)) - Number(mine.has(a.course_id)) || a.starts_at.localeCompare(b.starts_at));
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 860 }}>
        <h1>კალენდარი</h1>
        <p className="muted">ლექციები და შეხვედრები. დაამატე შენს Google კალენდარში ან ტელეფონის კალენდარში შეხსენებით.</p>
        <div className="pane">
          {list.map((s) => {
            const d = new Date(s.starts_at);
            return (
              <div key={s.id} className="evt">
                <div className="date"><b>{d.toLocaleDateString("ka-GE", { day: "numeric", timeZone: "Asia/Tbilisi" })}</b><span className="small">{d.toLocaleDateString("ka-GE", { month: "short", timeZone: "Asia/Tbilisi" })}</span></div>
                <div style={{ flex: 1 }}>
                  <b>{s.title}</b>{mine.has(s.course_id) && <span className="tag" style={{ marginInlineStart: 6 }}>ჩემი კურსი</span>}
                  <div className="small muted"><Link href={`/courses/${s.course_id}`}>{s.courses.title}</Link> · {tbilisi(s.starts_at)} · {s.duration_min} წთ{s.location && ` · ${s.location}`}</div>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <a className="btn ghost sm" href={gcalUrl({ ...s, course_title: s.courses.title }, `${site}/courses/${s.course_id}`)} target="_blank" rel="noreferrer">Google</a>
                  <a className="btn ghost sm" href={`/sessions/${s.id}/ics`}>.ics</a>
                </div>
              </div>
            );
          })}
          {!list.length && <p className="muted">დაგეგმილი შეხვედრა ჯერ არ არის.</p>}
        </div>
      </div>
    </section>
  );
}
