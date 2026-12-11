import Link from "next/link";
import { getMe } from "@/lib/supabase/server";

type Row = { id: string; full_name: string; xp: number };

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "week" } = await searchParams;
  const { supabase, user, profile } = await getMe();
  const rows = user
    ? (((await supabase.rpc(t === "all" ? "lms_leaderboard" : "lms_leaderboard_week")).data ?? []) as Row[])
    : null;
  const max = Number(rows?.[0]?.xp) || 1;
  const myRank = rows ? rows.findIndex((r) => r.id === user?.id) : -1;
  const medal = ["🥇", "🥈", "🥉"];
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 820 }}>
        <h1>ლიდერბორდი</h1>
        {!user ? (
          <div className="empty"><p>ლიდერბორდის სანახავად შედი სისტემაში.</p><Link className="btn" href="/login?next=/leaderboard">შესვლა</Link></div>
        ) : (
          <>
            <nav className="tabs">
              <Link href="/leaderboard?t=week" className={t !== "all" ? "on" : ""}>ეს კვირა</Link>
              <Link href="/leaderboard?t=all" className={t === "all" ? "on" : ""}>ყველა დრო</Link>
            </nav>
            <div className="stats" style={{ marginBottom: 18 }}>
              <div className="stat hi"><b>{myRank >= 0 ? `#${myRank + 1}` : "—"}</b><span>შენი ადგილი</span></div>
              <div className="stat"><b>{profile?.streak_days ?? 0} 🔥</b><span>დღიანი სერია</span></div>
              <div className="stat"><b>{profile?.xp ?? 0}</b><span>სულ XP</span></div>
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {rows?.map((r, i) => (
                <div key={r.id} className="pane row" style={{ padding: "10px 14px", borderColor: r.id === user.id ? "var(--blue)" : undefined, borderWidth: r.id === user.id ? 2 : 1 }}>
                  <b style={{ width: 32, textAlign: "center", fontSize: i < 3 ? 22 : 16 }}>{medal[i] ?? i + 1}</b>
                  <div style={{ flex: 1 }}>
                    <b>{r.full_name || "მსმენელი"}</b>{r.id === user.id && <span className="role-badge">შენ</span>}
                    <div className="pb" style={{ marginTop: 6 }}><i style={{ width: `${(100 * Number(r.xp)) / max}%` }} /></div>
                  </div>
                  <b>{r.xp} XP</b>
                </div>
              ))}
              {!rows?.length && <div className="empty">{t === "all" ? "ჯერ არავის დაუგროვებია XP." : "ამ კვირაში ჯერ აქტივობა არ ყოფილა. დაიწყე და პირველი იქნები!"}</div>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
