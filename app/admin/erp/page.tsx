import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import SubmitButton from "@/components/SubmitButton";
import { erpReady, type ErpResult } from "@/lib/erp";
import { tbilisi } from "@/lib/cal";
import { syncFromErp } from "../actions";

type C = {
  id: string; title: string; erp_code: string | null; published: boolean; erp_closed_at: string | null;
  lessons: { id: string }[]; course_sessions: { starts_at: string }[];
  erp_person: { id: number; role: "trainer" | "learner"; full_name: string; email: string; user_id: string | null; position: number }[];
};

export default async function AdminErp({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { error, ok } = await searchParams;
  const { supabase } = await getMe();
  const [{ data: courses, error: failed }, { data: log }] = await Promise.all([
    supabase.from("courses").select("id, title, erp_code, published, erp_closed_at, lessons(id), course_sessions(starts_at), erp_person(id, role, full_name, email, user_id, position)")
      .eq("source", "erp").order("erp_closed_at", { nullsFirst: true }).order("created_at", { ascending: false }).returns<C[]>(),
    supabase.from("erp_sync_log").select("at, result").order("id", { ascending: false }).limit(1).maybeSingle<{ at: string; result: ErpResult }>(),
  ]);
  const ready = erpReady();
  const days = (c: C) => {
    const d = c.course_sessions.map((s) => s.starts_at).sort();
    const f = (x: string) => new Date(x).toLocaleDateString("ka-GE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Tbilisi" });
    return d.length ? (f(d[0]) === f(d[d.length - 1]) ? f(d[0]) : `${f(d[0])} – ${f(d[d.length - 1])}`) : "—";
  };
  return (
    <div style={{ display: "grid", gap: 24 }}>
      <div className="pane">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>კავშირი აკადემიის ERP-თან</h2>
          <form action={syncFromErp}><SubmitButton className="acc" disabled={!ready}>განახლება</SubmitButton></form>
        </div>
        <p className="small muted">
          მოდის მხოლოდ ERP-ში კოორდინატორის მონიშნული ტრენინგები: კურსის სახელი, კოდი, საათები და სილაბუსი, შეხვედრების დრო და
          ოთახი, ტრენერებისა და მონაწილეების სახელი და ელფოსტა. უკან, ERP-ში, არაფერი იწერება.
        </p>
        {!ready && <div className="notice">ERP-ის მისამართი და გასაღები საიტის პარამეტრებში ჯერ არ არის ჩაწერილი.</div>}
        {error && <div className="notice bad">{error}</div>}
        {ok && <div className="notice ok">სია განახლდა.</div>}
        <p className="small" style={{ marginBottom: 0 }}>
          {log ? <>ბოლო განახლება: <b>{tbilisi(log.at)}</b> · {log.result.trainings} ტრენინგი · {log.result.people} მონაწილე, აქედან {log.result.waiting} ჯერ არ დარეგისტრირებულა</>
            : "ჯერ არ განახლებულა."}
        </p>
      </div>
      <div className="pane">
        <h2>ტრენინგები ERP-დან <span className="muted small">({courses?.length ?? 0})</span></h2>
        {failed && <div className="notice bad">სია ვერ ჩაიტვირთა: {failed.message}</div>}
        <div className="scroll">
          <table>
            <thead><tr><th>ტრენინგი</th><th>შეხვედრები</th><th>ტრენერი</th><th>მონაწილეები</th><th>გაკვ.</th><th>სტატუსი</th></tr></thead>
            <tbody>
              {courses?.map((c) => {
                const people = c.erp_person.slice().sort((a, b) => a.position - b.position);
                const trainers = people.filter((p) => p.role === "trainer"), learners = people.filter((p) => p.role === "learner");
                const waiting = learners.filter((p) => !p.user_id);
                return (
                  <tr key={c.id}>
                    <td><Link href={`/trainer/courses/${c.id}`}><b>{c.title}</b></Link>{c.erp_code && <div className="small muted">{c.erp_code}</div>}</td>
                    <td>{days(c)}</td>
                    <td>{trainers.length ? trainers.map((t) => <div key={t.id}>{t.full_name}{!t.user_id && <span className="small muted"> · ჯერ არ დარეგისტრირებულა</span>}</div>) : "—"}</td>
                    <td>
                      {c.erp_closed_at ? "—" : waiting.length ? (
                        <details>
                          <summary>{learners.length - waiting.length}/{learners.length} ჩარიცხულია</summary>
                          <div className="small muted" style={{ marginTop: 6 }}>ჯერ არ დარეგისტრირებულა:</div>
                          {waiting.map((p) => <div key={p.id} className="small">{p.full_name} · {p.email}</div>)}
                        </details>
                      ) : `${learners.length}/${learners.length} ჩარიცხულია`}
                    </td>
                    <td>{c.lessons.length}</td>
                    <td><span className="tag">{c.erp_closed_at ? "ERP-ში მოხსნილია" : c.published ? "გამოქვეყნებული" : "მონახაზი"}</span></td>
                  </tr>
                );
              })}
              {courses?.length === 0 && <tr><td colSpan={6} className="muted">ERP-დან ტრენინგი ჯერ არ შემოსულა.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="small muted">მონაწილე თავად ირიცხება, როცა LMS-ში იმავე ელფოსტით დარეგისტრირდება და მას დაადასტურებს. სერტიფიკატს ამ ტრენინგებზე ERP გასცემს.</p>
      </div>
    </div>
  );
}
