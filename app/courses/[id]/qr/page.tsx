import QRCode from "qrcode";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PrintButton from "@/components/PrintButton";

export default async function CourseQr({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from("courses").select("title").eq("id", id).single();
  if (!c) notFound();
  const url = `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://emofa-lms.netlify.app"}/courses/${id}/join`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#141f3dff", light: "#ffffffff" } });
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 640, textAlign: "center" }}>
        <p className="muted">დაასკანერეთ და ჩაირიცხეთ კურსზე</p>
        <h1>{c.title}</h1>
        <div style={{ background: "#fff", borderRadius: 20, padding: 20, margin: "20px auto", maxWidth: 420 }} dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="small muted" style={{ wordBreak: "break-all" }}>{url}</p>
        <div className="no-print"><PrintButton /></div>
      </div>
    </section>
  );
}
