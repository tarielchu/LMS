import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import { finished } from "@/lib/record";
import Tally, { sumHours } from "@/components/Hours";
import PrintButton from "@/components/PrintButton";
import Icon from "@/components/Icon";
import { Empty } from "@/components/Register";

export const metadata: Metadata = { title: "ამონაწერი" };

// The extract of a person's record: every certificate with its number, so whoever receives the paper can check each row.
export default async function Extract() {
  const { supabase, profile } = await getMe();
  if (!profile) redirect("/login?next=/record");
  const { confirmed } = await finished(supabase, profile.id);
  const host = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://lms.emofa.ge").replace(/^https?:\/\//, "");
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 980 }}>
        <div className="row between no-print" style={{ marginBottom: 20 }}>
          <Link href="/" className="back"><Icon n="left" size={18} />ჩემი ჩანაწერი</Link>
          {confirmed.length > 0 && <PrintButton />}
        </div>
        {confirmed.length ? (
          <article className="pane" style={{ padding: "clamp(20px,4vw,56px)" }}>
            <div className="row" style={{ gap: 16, flexWrap: "nowrap", marginBottom: 28 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="emblem"><img src="/emblem.png" width={42} height={42} alt="" /></span>
              <div style={{ lineHeight: 1.3 }}><b>ფინანსთა სამინისტროს აკადემია</b><div className="small muted">Emofa LMS, ტრენინგების რეესტრი</div></div>
            </div>
            <p className="muted" style={{ margin: 0 }}>ამონაწერი რეესტრიდან, {fmtDate(new Date().toISOString())}</p>
            <h1 style={{ margin: "6px 0 28px" }}>{profile.full_name || "მსმენელი"}</h1>
            <div className="scroll">
              <table className="extract">
                <thead><tr><th>№</th><th>ტრენინგი</th><th>თარიღი</th><th>სერტიფიკატი</th><th style={{ textAlign: "end" }}>საათები</th></tr></thead>
                <tbody>
                  {confirmed.map((e, i) => (
                    <tr key={e.id}>
                      <td className="mono muted">{String(i + 1).padStart(2, "0")}</td>
                      <td><b>{e.title}</b></td>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDate(e.date)}</td>
                      <td><Link className="mono" href={`/verify/${e.code}`}>{e.code}</Link></td>
                      <td className="mono" style={{ textAlign: "end", fontWeight: 700 }}>{e.hours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="total">
              <Tally n={sumHours(confirmed)} size="m" tone="ok" />
              <b style={{ fontSize: 20 }}>სულ <span className="mono">{sumHours(confirmed)}</span> საათი</b>
            </div>
            <p className="small muted" style={{ margin: "28px 0 0" }}>თითოეული სერტიფიკატის ნამდვილობა მოწმდება მისი ნომრით: {host}/verify</p>
          </article>
        ) : <Empty title="დადასტურებული ტრენინგი ჯერ არ გაქვთ"><p>ამონაწერში ჩაიწერება ტრენინგი, რომელზეც სერტიფიკატი გაქვთ მიღებული.</p><Link className="btn" href="/">ჩემი ჩანაწერი</Link></Empty>}
      </div>
    </section>
  );
}
