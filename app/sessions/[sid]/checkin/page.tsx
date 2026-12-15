import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import SubmitButton from "@/components/SubmitButton";
import Icon from "@/components/Icon";

async function checkin(sid: string, fd: FormData) {
  "use server";
  const { supabase } = await getMe();
  const { data } = await supabase.rpc("session_checkin", { p_session: sid, p_code: String(fd.get("code") ?? "") });
  const r = data as { ok: boolean; course_id?: string; reason?: string } | null;
  redirect(r?.ok ? `/sessions/${sid}/checkin?ok=1&c=${r.course_id}` : `/sessions/${sid}/checkin?bad=${r?.reason === "list" ? "list" : "1"}`);
}

// Classroom QR target: confirms attendance (and enrolls) with the code shown by the trainer.
export default async function Checkin({ params, searchParams }: { params: Promise<{ sid: string }>; searchParams: Promise<{ code?: string; ok?: string; bad?: string; c?: string }> }) {
  const { sid } = await params;
  const { code = "", ok, bad, c } = await searchParams;
  const { user } = await getMe();
  if (!user) redirect(`/login?mode=register&next=${encodeURIComponent(`/sessions/${sid}/checkin?code=${code}`)}`);
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 460 }}>
        <div className="pane" style={{ textAlign: "center" }}>
          <h1>დასწრების დადასტურება</h1>
          {ok ? (
            <>
              <span className="dot d" style={{ width: 64, height: 64, margin: "4px auto 14px" }}><Icon n="check" size={34} /></span>
              <p>დასწრება დაფიქსირდა.</p>
              {c && <Link className="btn" href={`/courses/${c}`}>კურსის გვერდი</Link>}
            </>
          ) : (
            <form action={checkin.bind(null, sid)}>
              {bad && <div className="notice bad">{bad === "list" ? "ამ ტრენინგის სიაში თქვენი ელფოსტა არ არის. შედით იმ ელფოსტით, რომელიც აკადემიას მიეცით, ან მიმართეთ კოორდინატორს." : "კოდი არასწორია. გადაამოწმეთ ტრენერთან."}</div>}
              <label htmlFor="code">კოდი (ჩანს ეკრანზე)</label>
              <input id="code" name="code" defaultValue={code} required style={{ textAlign: "center", fontSize: 24, letterSpacing: 4, textTransform: "uppercase" }} />
              <SubmitButton className="wide" style={{ marginTop: 14 }}>დადასტურება</SubmitButton>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
