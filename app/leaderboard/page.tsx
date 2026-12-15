import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { GAME } from "@/lib/format";
import { Empty } from "@/components/Register";

export const metadata: Metadata = { title: "რეიტინგი" };
type Row = { id: string; full_name: string; xp: number };

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  if (!GAME) redirect("/");
  const { t = "week" } = await searchParams;
  const { supabase, user, profile } = await getMe();
  const rows = user
    ? (((await supabase.rpc(t === "all" ? "lms_leaderboard" : "lms_leaderboard_week")).data ?? []) as Row[])
    : null;
  const max = Number(rows?.[0]?.xp) || 1;
  const myRank = rows ? rows.findIndex((r) => r.id === user?.id) : -1;
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 880 }}>
        <h1 style={{ margin: 0 }}>რეიტინგი</h1>
        {!user ? (
          <div style={{ marginTop: 20 }}><Empty title="რეიტინგს შესვლის შემდეგ ნახავთ"><Link className="btn" href="/login?next=/leaderboard">შესვლა</Link></Empty></div>
        ) : (
          <>
            <nav className="tabs" aria-label="პერიოდი">
              <Link href="/leaderboard" className={t !== "all" ? "on" : ""} aria-current={t !== "all" ? "page" : undefined}>ეს კვირა</Link>
              <Link href="/leaderboard?t=all" className={t === "all" ? "on" : ""} aria-current={t === "all" ? "page" : undefined}>ყველა დრო</Link>
            </nav>
            <div className="stats" style={{ marginBottom: 22 }}>
              <div className="stat hi"><b>{myRank >= 0 ? myRank + 1 : "—"}</b><span>თქვენი ადგილი</span></div>
              <div className="stat"><b>{profile?.streak_days ?? 0}</b><span>დღე ზედიზედ</span></div>
              <div className="stat"><b>{profile?.xp ?? 0}</b><span>სულ XP</span></div>
            </div>
            {rows?.length ? (
              <div className="pane list">
                {rows.map((r, i) => (
                  <div key={r.id} className={r.id === user.id ? "me" : ""}>
                    <span className={`rank r${i + 1}`}>{i + 1}</span>
                    <span className="grow">
                      <b>{r.full_name || "მსმენელი"}</b>{r.id === user.id && <span className="role-badge">თქვენ</span>}
                      <span className="pb" style={{ display: "block", marginTop: 6 }}><i style={{ width: `${(100 * Number(r.xp)) / max}%` }} /></span>
                    </span>
                    <b className="num" style={{ minWidth: 72, textAlign: "end" }}>{r.xp} XP</b>
                  </div>
                ))}
              </div>
            ) : <Empty title={t === "all" ? "ქულა ჯერ არავის დაუგროვებია" : "ამ კვირაში ჯერ არავის უსწავლია"}><Link className="btn" href="/">სწავლის დაწყება</Link></Empty>}
          </>
        )}
      </div>
    </section>
  );
}
