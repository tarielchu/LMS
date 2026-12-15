import Link from "next/link";
import QRCode from "qrcode";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { tbilisi } from "@/lib/cal";
import AutoRefresh from "@/components/AutoRefresh";
import Icon from "@/components/Icon";
import { toggleAttendance } from "../../../../actions";

// Shown on the classroom screen: QR + code for check-in, live attendance list.
export default async function SessionScreen({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  const { supabase } = await getMe();
  const [{ data: s }, { data: code }, { data: learners }, { data: att }] = await Promise.all([
    supabase.from("course_sessions").select("id, title, starts_at, location, courses(title)").eq("id", sid).single<{ id: string; title: string; starts_at: string; location: string; courses: { title: string } }>(),
    supabase.rpc("session_code", { p_session: sid }),
    supabase.from("enrollments").select("user_id, profiles(full_name, email)").eq("course_id", id).returns<{ user_id: string; profiles: { full_name: string; email: string } | null }[]>(),
    supabase.from("session_attendance").select("user_id").eq("session_id", sid),
  ]);
  if (!s || !code) notFound();
  const url = `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://emofa-lms.netlify.app"}/sessions/${sid}/checkin?code=${code}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#141f3dff", light: "#ffffffff" } });
  const here = new Set(att?.map((a) => a.user_id));
  return (
    <section className="band">
      <div className="wrap">
        <Link href={`/trainer/courses/${id}?tab=sessions`} className="back"><Icon n="left" size={18} />შეხვედრები</Link>
        <div className="two" style={{ marginTop: 12 }}>
          <div className="pane" style={{ textAlign: "center" }}>
            <p className="muted" style={{ margin: 0 }}>{s.courses.title} · {tbilisi(s.starts_at)}</p>
            <h1>{s.title}</h1>
            <p>დაასკანერეთ და დაადასტურეთ დასწრება</p>
            <div style={{ background: "#fff", borderRadius: 16, padding: 16, maxWidth: 360, margin: "0 auto" }} dangerouslySetInnerHTML={{ __html: svg }} />
            <p className="code" style={{ fontSize: 44, letterSpacing: 8, margin: "12px 0 0" }}>{code as string}</p>
            <p className="small muted">ან გახსენით {url.split("?")[0].replace(/^https?:\/\//, "")} და შეიყვანეთ კოდი</p>
          </div>
          <div className="pane">
            <h2>დასწრება: {here.size} / {learners?.length ?? 0}</h2>
            <AutoRefresh seconds={5} />
            <p className="small muted">სია თავისით განახლდება. ხელით მონიშვნაც შეგიძლიათ.</p>
            {learners?.map((l) => (
              <form key={l.user_id} action={toggleAttendance.bind(null, id, sid, l.user_id, !here.has(l.user_id))} className="row between" style={{ padding: "8px 0", borderTop: "1px solid var(--line2)" }}>
                <span>{l.profiles?.full_name || l.profiles?.email || "—"}</span>
                <button className={`sm ${here.has(l.user_id) ? "" : "ghost"}`}>{here.has(l.user_id) ? <><Icon n="check" size={17} />ესწრება</> : "მონიშვნა"}</button>
              </form>
            ))}
            {!learners?.length && <p className="muted small">ჯერ არავინაა ჩარიცხული. QR-ით დასწრება ავტომატურად ჩარიცხავს.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
