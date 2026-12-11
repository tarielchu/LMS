import Link from "next/link";
import { getMe } from "@/lib/supabase/server";

type Stats = {
  users: number; learners: number; trainers: number; admins: number; new_users_7d: number;
  courses: number; published: number; lessons: number; enrollments: number; completions: number;
  certificates: number; avg_quiz: number | null;
  activity: { day: string; lessons: number; signups: number }[];
  top_courses: { id: string; title: string; enrolled: number; completed: number }[];
};

export default async function AdminHome() {
  const { supabase } = await getMe();
  const { data, error } = await supabase.rpc("admin_stats");
  const s = data as Stats | null;
  if (error || !s) return <div className="notice bad">სტატისტიკა ვერ ჩაიტვირთა: {error?.message}</div>;
  const max = Math.max(1, ...s.activity.map((a) => a.lessons));
  const rate = s.enrollments ? Math.round((100 * s.completions) / s.enrollments) : 0;
  return (
    <div style={{ display: "grid", gap: 24 }}>
      <div className="stats">
        <div className="stat hi"><b>{s.users}</b><span>მომხმარებელი · +{s.new_users_7d} ამ კვირაში</span></div>
        <div className="stat"><b>{s.published}/{s.courses}</b><span>გამოქვეყნებული კურსი</span></div>
        <div className="stat"><b>{s.enrollments}</b><span>ჩარიცხვა</span></div>
        <div className="stat"><b>{rate}%</b><span>დასრულების მაჩვენებელი</span></div>
        <div className="stat"><b>{s.certificates}</b><span>გაცემული სერტიფიკატი</span></div>
        <div className="stat"><b>{s.avg_quiz ?? "—"}{s.avg_quiz != null && "%"}</b><span>ქვიზის საშუალო ქულა</span></div>
      </div>
      <div className="two">
        <div className="pane">
          <h2>აქტივობა, ბოლო 14 დღე</h2>
          <p className="small muted">გავლილი გაკვეთილები დღეების მიხედვით</p>
          <div className="bars" role="img" aria-label="გავლილი გაკვეთილები დღეების მიხედვით">
            {s.activity.map((a) => (
              <div key={a.day} title={`${a.day}: ${a.lessons} გაკვეთილი, ${a.signups} რეგისტრაცია`}>
                <small>{a.lessons || ""}</small>
                <i style={{ height: `${(100 * a.lessons) / max}%` }} />
                <small>{new Date(a.day).getDate()}</small>
              </div>
            ))}
          </div>
        </div>
        <div className="pane">
          <h2>მომხმარებლები</h2>
          {([["მსმენელი", s.learners, "learner"], ["ტრენერი", s.trainers, "trainer"], ["ადმინისტრატორი", s.admins, "admin"]] as const).map(([l, n, r]) => (
            <div key={r} style={{ margin: "12px 0" }}>
              <div className="row" style={{ justifyContent: "space-between" }}><span className={`role ${r}`}>{l}</span><b>{n}</b></div>
              <div className="pb" style={{ marginTop: 6 }}><i style={{ width: `${(100 * n) / Math.max(1, s.users)}%` }} /></div>
            </div>
          ))}
          <Link href="/admin/users" className="btn ghost sm" style={{ marginTop: 8 }}>მომხმარებლების მართვა</Link>
        </div>
      </div>
      <div className="pane">
        <h2>პოპულარული კურსები</h2>
        <div className="scroll">
          <table>
            <thead><tr><th>კურსი</th><th>ჩარიცხული</th><th>დაასრულა</th></tr></thead>
            <tbody>
              {s.top_courses.map((c) => (
                <tr key={c.id}><td><Link href={`/courses/${c.id}`}>{c.title}</Link></td><td>{c.enrolled}</td><td>{c.completed}</td></tr>
              ))}
              {!s.top_courses.length && <tr><td colSpan={3} className="muted">კურსები ჯერ არ არის.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
