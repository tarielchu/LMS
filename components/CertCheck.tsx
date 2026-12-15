import QRCode from "qrcode";
import { redirect } from "next/navigation";
import Tally from "./Hours";

async function open(fd: FormData) {
  "use server";
  const code = String(fd.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 40);
  redirect(code ? `/verify/${code}` : "/verify?empty=1");
}

// the number of a certificate opens its record; beside it, what such a record looks like
export default async function CertCheck({ title: Title = "h2", empty = false }: { title?: "h1" | "h2"; empty?: boolean }) {
  const qr = await QRCode.toString(`${process.env.NEXT_PUBLIC_SITE_URL ?? "https://lms.emofa.ge"}/verify`, { type: "svg", margin: 0, color: { dark: "#1a1614ff", light: "#ffffff00" } });
  return (
    <section className="band dark" id="check">
      <div className="wrap cert-check">
        <div>
          <Title className="title" style={{ marginBottom: 16 }}>სერტიფიკატის ნამდვილობის შემოწმება</Title>
          <p className="muted" style={{ margin: "0 0 28px", maxWidth: "34em" }}>სერტიფიკატზე დაბეჭდილი QR კოდი ან ნომერი ხსნის რეესტრის ჩანაწერს: ვის სახელზეა გაცემული, რომელი ტრენინგია და რამდენი საათი.</p>
          <form action={open}>
            <input name="code" aria-label="სერტიფიკატის ნომერი" placeholder="EMF-0A1B2C3D" required autoComplete="off" autoCapitalize="characters" />
            <button className="big ghost">შემოწმება</button>
          </form>
          {empty && <p role="alert" style={{ fontWeight: 700, margin: "16px 0 0" }}>შეიყვანეთ სერტიფიკატის ნომერი.</p>}
        </div>
        <div className="specimen">
          <span dangerouslySetInnerHTML={{ __html: qr }} />
          <div>
            <span className="tiny">ჩანაწერის ნიმუში</span>
            <b className="mono" style={{ display: "block", fontSize: 22, lineHeight: 1.3, margin: "2px 0 10px" }}>EMF-0A1B2C3D</b>
            <span style={{ display: "block", fontWeight: 600 }}>სახელი და გვარი</span>
            <span className="small" style={{ display: "block", marginBottom: 14 }}>ტრენინგის დასახელება</span>
            <span className="row" style={{ gap: 14, color: "#00573d" }}><Tally n={8} size="m" /><b><span className="mono">8</span> სთ</b><span style={{ fontWeight: 600 }}>დადასტურებულია</span></span>
          </div>
        </div>
      </div>
    </section>
  );
}
