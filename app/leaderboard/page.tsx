import { getMe } from "@/lib/supabase/server";

export default async function Leaderboard() {
  const { supabase, user } = await getMe();
  type Row = { id: string; full_name: string; xp: number };
  const rows = user ? ((await supabase.rpc("lms_leaderboard")).data as Row[] | null) : null;
  const max = rows?.[0]?.xp || 1;
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 820 }}>
        <h1>ლიდერბორდი</h1>
        {!user && <p className="muted">ლიდერბორდის სანახავად შედი სისტემაში.</p>}
        <div style={{ display: "grid", gap: 8 }}>
          {rows?.map((r, i) => (
            <div key={r.id} className="pane row" style={{ padding: "10px 14px", borderColor: r.id === user?.id ? "var(--acc)" : undefined }}>
              <b style={{ width: 28, textAlign: "center", color: i < 3 ? "var(--acc)" : undefined }}>{i + 1}</b>
              <div style={{ flex: 1 }}>
                <b>{r.full_name || "მსმენელი"}</b>
                <div className="pb" style={{ marginTop: 6 }}><i style={{ width: `${(100 * r.xp) / max}%` }} /></div>
              </div>
              <b>{r.xp} XP</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
