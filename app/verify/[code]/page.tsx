import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import PrintButton from "@/components/PrintButton";

// Public certificate check: anyone with the code (or the QR) can confirm it is genuine.
export default async function Verify({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("lms_verify_certificate", { p_code: code });
  const c = data?.[0] as { full_name: string; course_title: string; hours: number; issued_at: string } | undefined;
  const url = `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://emofa-lms.netlify.app"}/verify/${code.toUpperCase()}`;
  const qr = c ? await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#141f3dff", light: "#ffffff00" } }) : "";
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 900 }}>
        {c ? (
          <>
            <div className="row no-print" style={{ justifyContent: "space-between", marginBottom: 16 }}>
              <span className="notice ok" style={{ margin: 0 }}>✓ სერტიფიკატი ნამდვილია</span>
              <div className="row">
                <a className="btn" target="_blank" rel="noreferrer" href={`https://www.linkedin.com/profile/add?${new URLSearchParams({
                  startTask: "CERTIFICATION_NAME", name: c.course_title, organizationName: "ფინანსთა სამინისტროს აკადემია",
                  issueYear: c.issued_at.slice(0, 4), issueMonth: String(Number(c.issued_at.slice(5, 7))), certUrl: url, certId: code.toUpperCase(),
                })}`}>LinkedIn-ზე დამატება</a>
                <PrintButton />
              </div>
            </div>
            <article className="cert">
              <div className="cert-in">
                <div className="cert-top">
                  <svg width="44" height="44" viewBox="0 0 34 34" aria-hidden>
                    <rect width="34" height="34" rx="9" fill="#0c69b7" />
                    <path d="M8 12h18M8 17h12M8 22h16" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
                    <circle cx="26" cy="22" r="4" fill="#3d87c6" />
                  </svg>
                  <div>
                    <b>ფინანსთა სამინისტროს აკადემია</b>
                    <div className="small">Emofa LMS · ონლაინ სწავლება</div>
                  </div>
                </div>
                <h1 style={{ letterSpacing: 2 }}>სერტიფიკატი</h1>
                <p>ადასტურებს, რომ</p>
                <div className="cert-name">{c.full_name || "მსმენელი"}</div>
                <p>წარმატებით დაასრულა ონლაინ კურსი</p>
                <h2>{c.course_title}</h2>
                <p>{c.hours} აკადემიური საათი</p>
                <div className="cert-foot">
                  <div>
                    <div className="small">გაცემის თარიღი</div>
                    <b>{fmtDate(c.issued_at)}</b>
                  </div>
                  <div className="cert-qr" dangerouslySetInnerHTML={{ __html: qr }} aria-label="QR კოდი ვერიფიკაციისთვის" />
                  <div>
                    <div className="small">ვერიფიკაციის კოდი</div>
                    <b>{code.toUpperCase()}</b>
                  </div>
                </div>
              </div>
            </article>
            <p className="small muted no-print" style={{ marginTop: 12 }}>QR კოდის დასკანერებით ნებისმიერს შეუძლია გადაამოწმოს სერტიფიკატი ამ გვერდზე.</p>
          </>
        ) : (
          <div className="notice bad">სერტიფიკატი კოდით {code} ვერ მოიძებნა.</div>
        )}
      </div>
    </section>
  );
}
