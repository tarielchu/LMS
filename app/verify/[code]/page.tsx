import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import PrintButton from "@/components/PrintButton";
import Tally from "@/components/Hours";
import Icon from "@/components/Icon";

export const metadata: Metadata = { title: "სერტიფიკატი" };

// Public certificate check: anyone with the code (or the QR) can confirm it is genuine.
export default async function Verify({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params, code = raw.toUpperCase();
  const supabase = await createClient();
  const { data } = await supabase.rpc("lms_verify_certificate", { p_code: code });
  const c = data?.[0] as { full_name: string; course_title: string; hours: number; issued_at: string } | undefined;
  const url = `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://emofa-lms.netlify.app"}/verify/${code}`;
  const qr = c ? await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#1a1614ff", light: "#ffffff00" } }) : "";
  if (!c) {
    return (
      <section className="band">
        <div className="wrap" style={{ maxWidth: 980 }}>
          <div className="empty">
            <p className="lead">ასეთი ნომერი რეესტრში არ მოიძებნა</p>
            <p>შეყვანილი ნომერია <b className="mono">{code.slice(0, 60)}</b>. გადაამოწმეთ ნომერი სერტიფიკატზე და სცადეთ თავიდან.</p>
            <Link className="btn" href="/verify">სხვა ნომრის შემოწმება</Link>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 980 }}>
        <div className="row no-print between" style={{ marginBottom: 20, gap: "14px 24px" }}>
          <span className="row" style={{ color: "var(--ok)", fontWeight: 700, fontSize: 19 }}><Icon n="check" size={24} />სერტიფიკატი ნამდვილია</span>
          <div className="row">
            <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://www.linkedin.com/profile/add?${new URLSearchParams({
              startTask: "CERTIFICATION_NAME", name: c.course_title, organizationName: "ფინანსთა სამინისტროს აკადემია",
              issueYear: c.issued_at.slice(0, 4), issueMonth: String(Number(c.issued_at.slice(5, 7))), certUrl: url, certId: code,
            })}`}>LinkedIn-ზე დამატება</a>
            <PrintButton />
          </div>
        </div>
        <article className="cert">
          <div className="cert-top">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="emblem" style={{ width: 62, height: 62 }}><img src="/emblem.png" width={52} height={52} alt="" /></span>
            <div><b style={{ fontSize: 19 }}>ფინანსთა სამინისტროს აკადემია</b><p className="soft">Emofa LMS, ტრენინგების რეესტრი</p></div>
            <p style={{ textAlign: "end" }}><span className="soft tiny" style={{ display: "block" }}>სერტიფიკატი</span><b className="mono" style={{ fontSize: 19 }}>{code}</b></p>
          </div>
          <div className="cert-main">
            <p className="soft">ადასტურებს, რომ</p>
            <p className="cert-name">{c.full_name || "მსმენელი"}</p>
            <p className="soft">სრულად გაიარა ონლაინ ტრენინგი</p>
            <h2>{c.course_title}</h2>
          </div>
          <div className="cert-foot">
            <dl>
              <div><dt>ხანგრძლივობა</dt><dd>{Number(c.hours)} საათი</dd><Tally n={Number(c.hours)} size="m" /></div>
              <div><dt>გაცემის თარიღი</dt><dd>{fmtDate(c.issued_at)}</dd></div>
            </dl>
            <div className="cert-qr" role="img" aria-label="QR კოდი სერტიფიკატის შესამოწმებლად" dangerouslySetInnerHTML={{ __html: qr }} />
          </div>
        </article>
        <p className="small muted no-print" style={{ marginTop: 14 }}>QR კოდი ან ნომერი ამავე გვერდს ხსნის, ამიტომ სერტიფიკატს ნებისმიერი შეამოწმებს.</p>
      </div>
    </section>
  );
}
