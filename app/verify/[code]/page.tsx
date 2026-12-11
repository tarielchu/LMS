import { createClient } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";

// Public certificate check: anyone with the code can confirm it is genuine.
export default async function Verify({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("lms_verify_certificate", { p_code: code });
  const c = data?.[0] as { full_name: string; course_title: string; hours: number; issued_at: string } | undefined;
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 760 }}>
        {c ? (
          <div className="pane" style={{ textAlign: "center", border: "3px double var(--navy)", padding: "clamp(20px,5vw,48px)" }}>
            <h1>სერტიფიკატი</h1>
            <p>ადასტურებს, რომ</p>
            <div style={{ fontSize: 34, fontWeight: 800, color: "var(--acc)" }}>{c.full_name}</div>
            <p>წარმატებით დაასრულა ონლაინ კურსი</p>
            <h2>{c.course_title}</h2>
            <p className="muted">{c.hours} აკადემიური საათი · {fmtDate(c.issued_at)}</p>
            <p className="small muted">ვერიფიკაციის კოდი: <b>{code.toUpperCase()}</b></p>
          </div>
        ) : (
          <div className="notice bad">სერტიფიკატი კოდით {code} ვერ მოიძებნა.</div>
        )}
      </div>
    </section>
  );
}
