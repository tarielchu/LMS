import type { SupabaseClient } from "@supabase/supabase-js";
import { fmtDate } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import Stars, { StarRow } from "@/components/Stars";
import { deleteComment, postComment, saveReview } from "./actions";

type Review = { full_name: string; rating: number; trainer_rating: number | null; comment: string; created_at: string };
type Cmt = { id: string; parent_id: string | null; user_id: string; full_name: string; role: string; body: string; created_at: string; is_private?: boolean };

export default async function Community({ supabase, courseId, userId, canTalk, isStaff }: {
  supabase: SupabaseClient; courseId: string; userId: string | null; canTalk: boolean; isStaff: boolean;
}) {
  const [{ data: reviews }, { data: mine }, { data: comments }, { data: news }] = await Promise.all([
    supabase.rpc("lms_course_reviews", { p_course: courseId }),
    userId ? supabase.from("course_reviews").select("rating, trainer_rating, comment").eq("course_id", courseId).eq("user_id", userId).maybeSingle()
      : Promise.resolve({ data: null }),
    canTalk ? supabase.rpc("lms_course_comments", { p_course: courseId }) : Promise.resolve({ data: [] }),
    canTalk ? supabase.from("announcements").select("id, title, body, created_at").eq("course_id", courseId).order("created_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: [] }),
  ]);
  const rv = (reviews ?? []) as Review[];
  const avg = rv.length ? rv.reduce((a, r) => a + r.rating, 0) / rv.length : 0;
  const trs = rv.filter((r) => r.trainer_rating);
  const tavg = trs.length ? trs.reduce((a, r) => a + (r.trainer_rating ?? 0), 0) / trs.length : 0;
  const cm = (comments ?? []) as Cmt[];
  const roots = cm.filter((c) => !c.parent_id);
  const kids = (id: string) => cm.filter((c) => c.parent_id === id);

  const one = (c: Cmt) => (
    <div className="cmt" key={c.id}>
      <span className="av" aria-hidden>{(c.full_name || "?").slice(0, 1)}</span>
      <div className="bubble">
        <div className="row small" style={{ justifyContent: "space-between" }}>
          <span><b>{c.full_name || "მსმენელი"}</b>{c.role !== "learner" && <span className="role-badge">ტრენერი</span>}{!c.parent_id && c.is_private && <span className="role-badge" style={{ color: "var(--mute)" }}>🔒 პირადი კითხვა ტრენერს</span>}</span>
          <span className="muted">{fmtDate(c.created_at)}</span>
        </div>
        <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{c.body}</p>
        {(c.user_id === userId || isStaff) && (
          <form action={deleteComment.bind(null, courseId, c.id)} style={{ marginTop: 4 }}>
            <SubmitButton className="linkbtn" style={{ color: "var(--mute)" }} confirm="წავშალო კომენტარი?">წაშლა</SubmitButton>
          </form>
        )}
        {!c.parent_id && (
          <div className="replies">
            {kids(c.id).map(one)}
            <details>
              <summary className="small" style={{ cursor: "pointer", color: "var(--blue)", fontWeight: 600 }}>პასუხი</summary>
              <form action={postComment.bind(null, courseId)} style={{ marginTop: 8 }}>
                <input type="hidden" name="parent" value={c.id} />
                <textarea name="body" rows={2} required aria-label="პასუხი" />
                <SubmitButton className="sm" style={{ marginTop: 6 }}>გაგზავნა</SubmitButton>
              </form>
            </details>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div id="discussion" style={{ display: "grid", gap: 24, marginTop: 24 }}>
      {news && news.length > 0 && (
        <div className="pane" style={{ borderInlineStart: "4px solid var(--blue)" }}>
          <h2>📣 განცხადებები</h2>
          {news.map((n) => (
            <div key={n.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
              <div className="row" style={{ justifyContent: "space-between" }}><b>{n.title}</b><span className="small muted">{fmtDate(n.created_at)}</span></div>
              {n.body && <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{n.body}</p>}
            </div>
          ))}
        </div>
      )}
      <div className="two">
        {canTalk ? (
          <div className="pane">
            <h2>💬 კითხვები და დისკუსია</h2>
            <p className="small muted">დასვი კითხვა ტრენერს ან განიხილე კურსი სხვა მსმენელებთან.</p>
            <form action={postComment.bind(null, courseId)} style={{ marginBottom: 18 }}>
              <textarea name="body" rows={3} required placeholder="დაწერე კითხვა ან კომენტარი…" aria-label="კომენტარი" />
              <div className="row" style={{ marginTop: 8, justifyContent: "space-between" }}>
                {!isStaff ? <label className="row small" style={{ margin: 0, fontWeight: 500 }}><input type="checkbox" name="private" style={{ width: 18, minHeight: 18 }} /> პირადი კითხვა (ხედავს მხოლოდ ტრენერი)</label> : <span />}
                <SubmitButton>გამოქვეყნება</SubmitButton>
              </div>
            </form>
            <div className="thread">
              {roots.length ? roots.slice().reverse().map(one) : <p className="muted small">ჯერ კითხვა არავის დაუსვამს. იყავი პირველი!</p>}
            </div>
          </div>
        ) : <div />}
        <div className="pane">
          <h2>⭐ შეფასებები</h2>
          {rv.length > 0 ? (
            <div className="row" style={{ gap: 24, marginBottom: 12 }}>
              <div><b style={{ fontSize: 34 }}>{avg.toFixed(1)}</b> <StarRow value={avg} /><div className="small muted">კურსი · {rv.length} შეფასება</div></div>
              {trs.length > 0 && <div><b style={{ fontSize: 34 }}>{tavg.toFixed(1)}</b> <StarRow value={tavg} /><div className="small muted">ტრენერი</div></div>}
            </div>
          ) : <p className="small muted">ჯერ შეფასება არ არის.</p>}
          {canTalk && !isStaff && (
            <details open={!mine} style={{ margin: "8px 0 16px" }}>
              <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--blue)" }}>{mine ? "შენი შეფასების შეცვლა" : "შეაფასე კურსი"}</summary>
              <form action={saveReview.bind(null, courseId)}>
                <Stars name="rating" label="კურსი" defaultValue={mine?.rating ?? 0} required />
                <Stars name="trainer_rating" label="ტრენერი" defaultValue={mine?.trainer_rating ?? 0} />
                <textarea name="comment" rows={2} defaultValue={mine?.comment ?? ""} placeholder="რა მოგეწონა, რა გავაუმჯობესოთ? (არასავალდებულო)" aria-label="კომენტარი" />
                <SubmitButton className="acc" style={{ marginTop: 8 }}>შენახვა</SubmitButton>
              </form>
            </details>
          )}
          <div style={{ display: "grid", gap: 10 }}>
            {rv.filter((r) => r.comment).slice(0, 8).map((r, i) => (
              <div key={i} style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                <div className="row small" style={{ justifyContent: "space-between" }}><b>{r.full_name || "მსმენელი"}</b><StarRow value={r.rating} size={14} /></div>
                <p style={{ margin: "4px 0 0" }}>{r.comment}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
