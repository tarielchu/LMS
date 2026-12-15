import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import SubmitButton from "@/components/SubmitButton";
import { erpReady, type ErpResult } from "@/lib/erp";
import { tbilisi } from "@/lib/cal";
import { fmtDay } from "@/lib/format";
import { hideErpCourse, syncFromErp } from "../actions";

type C = {
  id: string; title: string; erp_code: string | null; published: boolean; erp_closed_at: string | null;
  lessons: { id: string }[]; course_sessions: { starts_at: string }[];
  erp_person: { id: number; role: "trainer" | "learner"; full_name: string; email: string; user_id: string | null; position: number }[];
};

type K = { erp_id: number; code: string; title: string; direction: string; hours: number; register_url: string | null; next_start: string | null; hidden: boolean | null; shown: boolean; courses: { id: string }[] };

export default async function AdminErp({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; list?: string }> }) {
  const { error, ok, list } = await searchParams;
  const off = list === "off";
  const { supabase } = await getMe();
  const [{ data: courses, error: failed }, { data: log }, { data: catalog, error: catFailed }] = await Promise.all([
    supabase.from("courses").select("id, title, erp_code, published, erp_closed_at, lessons(id), course_sessions(starts_at), erp_person(id, role, full_name, email, user_id, position)")
      .eq("source", "erp").order("erp_closed_at", { nullsFirst: true }).order("created_at", { ascending: false }).returns<C[]>(),
    supabase.from("erp_sync_log").select("at, result").order("id", { ascending: false }).limit(1).maybeSingle<{ at: string; result: ErpResult }>(),
    supabase.from("erp_course").select("erp_id, code, title, direction, hours, register_url, next_start, hidden, shown, courses(id)").is("gone_at", null).order("direction").order("title").returns<K[]>(),
  ]);
  const ready = erpReady(), rows = catalog?.filter((c) => c.shown !== off) ?? [], seen = catalog?.filter((c) => c.shown).length ?? 0;
  const days = (c: C) => {
    const d = c.course_sessions.map((s) => s.starts_at).sort();
    const f = (x: string) => new Date(x).toLocaleDateString("ka-GE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Tbilisi" });
    return d.length ? (f(d[0]) === f(d[d.length - 1]) ? f(d[0]) : `${f(d[0])} – ${f(d[d.length - 1])}`) : "—";
  };
  return (
    <div className="stack">
      <div className="pane">
        <div className="row between">
          <h2 style={{ margin: 0 }}>კავშირი აკადემიის ERP-თან</h2>
          <form action={syncFromErp}><SubmitButton disabled={!ready}>განახლება</SubmitButton></form>
        </div>
        <p className="small muted">
          ERP-დან ოთხი სია მოდის. პირველი არის კურსების კატალოგი: სახელი, საათები, სილაბუსი და დაწყების თარიღები. მეორე არის
          აკადემიის ტრენერები: მისამართის მხოლოდ ანაბეჭდი, თვითონ ელფოსტა არა. ვინც იმ ელფოსტით შემოვა, ტრენერის როლს თავისით
          მიიღებს. მესამე არის კოორდინატორის მონიშნული ტრენინგები: შეხვედრების დრო და ოთახი, ტრენერებისა და მონაწილეების სახელი
          და ელფოსტა. მეოთხე არის ERP-ის მოქმედი ანგარიშების ნომრები: ვისი ანგარიშიც ERP-ში დაიხურა, აქედანაც გამოდის, მისი კურსები
          და შედეგები კი რჩება. უკან, ERP-ში, არაფერი იწერება. სიები თავისითაც ახლდება, საათში ერთხელ.
        </p>
        {!ready && <div className="notice">ERP-ის მისამართი და გასაღები საიტის პარამეტრებში ჯერ არ არის ჩაწერილი.</div>}
        {error && <div className="notice bad">{error}</div>}
        {ok && <div className="notice ok">სია განახლდა.</div>}
        <p className="small" style={{ marginBottom: 0 }}>
          {log ? <>ბოლო განახლება: <b>{tbilisi(log.at)}</b> · {log.result.trainings} ტრენინგი · {log.result.people} მონაწილე, აქედან {log.result.waiting} ჯერ არ დარეგისტრირებულა
            {log.result.trainers != null && <> · ტრენერების ელფოსტა: {log.result.trainers}{log.result.new_trainers ? <>, ახლა გახდა ტრენერი: {log.result.new_trainers}</> : null}</>}
            {log.result.shut ? <> · ERP-ში დაიხურა და აქედან გამოვიდა: {log.result.shut}</> : null}</>
            : "ჯერ არ განახლებულა."}
        </p>
      </div>
      <div className="pane">
        <div className="row between" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>კურსების კატალოგი</h2>
          <Link className="more" href="/catalog?tab=academy">როგორ ჩანს კატალოგში</Link>
        </div>
        {catFailed && <div className="notice bad">კატალოგი ვერ ჩაიტვირთა: {catFailed.message}</div>}
        <p className="small muted">აქ მოდის ERP-ში აქტიური კურსები. კატალოგში თავისით ჩანს კურსი, რომელსაც სილაბუსი, თარიღი ან ღია რეგისტრაცია აქვს. ნებისმიერი კურსის დამალვა ან გამოჩენა აქედანაც შეიძლება: განახლება ამ არჩევანს არ ცვლის.</p>
        <nav className="tabs" aria-label="კატალოგის სია">
          <Link href="/admin/erp" className={off ? "" : "on"} aria-current={off ? undefined : "page"}>ჩანს <span className="num small">{seen}</span></Link>
          <Link href="/admin/erp?list=off" className={off ? "on" : ""} aria-current={off ? "page" : undefined}>არ ჩანს <span className="num small">{(catalog?.length ?? 0) - seen}</span></Link>
        </nav>
        <div className="scroll" style={{ maxHeight: 520, overflowY: "auto" }}>
          <table>
            <thead><tr><th>კურსი</th><th>მიმართულება</th><th>საათი</th><th>დაწყება</th><th>რეგისტრაცია</th><th><span className="sr">მოქმედება</span></th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.erp_id}>
                  <td><Link href={`/catalog/${c.erp_id}`}><b>{c.title}</b></Link>{c.hidden && <span className="tag warn" style={{ marginInlineStart: 8 }}>დამალულია ხელით</span>}{c.hidden === false && <span className="tag" style={{ marginInlineStart: 8 }}>ნაჩვენებია ხელით</span>}{(c.code || c.courses.length > 0) && <div className="small muted">{[c.code, c.courses.length > 0 && "აქვს ონლაინ ვერსია"].filter(Boolean).join(" · ")}</div>}</td>
                  <td className="small">{c.direction || "—"}</td>
                  <td className="num">{c.hours || "—"}</td>
                  <td className="small">{c.next_start ? fmtDay(c.next_start) : "—"}</td>
                  <td>{c.register_url ? <span className="tag ok">ღიაა</span> : "—"}</td>
                  <td>
                    <form action={hideErpCourse}>
                      <input type="hidden" name="id" value={c.erp_id} /><input type="hidden" name="hidden" value={off ? "0" : "1"} />{off && <input type="hidden" name="list" value="off" />}
                      <SubmitButton className="sm ghost" aria-label={`${c.title}: ${off ? "გამოჩენა" : "დამალვა"}`}>{off ? "გამოჩენა" : "დამალვა"}</SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="muted">{catalog?.length ? "ასეთი კურსი არ არის." : "კატალოგი ჯერ არ შემოსულა."}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className="pane">
        <h2>მონიშნული ტრენინგები <span className="muted small">({courses?.length ?? 0})</span></h2>
        {failed && <div className="notice bad">სია ვერ ჩაიტვირთა: {failed.message}</div>}
        <div className="scroll">
          <table>
            <thead><tr><th>ტრენინგი</th><th>შეხვედრები</th><th>ტრენერი</th><th>მონაწილეები</th><th>გაკვეთილი</th><th>მდგომარეობა</th></tr></thead>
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
                          <summary className="sum">{learners.length - waiting.length}/{learners.length} ჩარიცხულია</summary>
                          <div className="small muted" style={{ marginTop: 6 }}>ჯერ არ დარეგისტრირებულა:</div>
                          {waiting.map((p) => <div key={p.id} className="small">{p.full_name} · {p.email}</div>)}
                        </details>
                      ) : `${learners.length}/${learners.length} ჩარიცხულია`}
                    </td>
                    <td>{c.lessons.length}</td>
                    <td><span className={`tag ${c.erp_closed_at ? "warn" : c.published ? "ok" : "gray"}`}>{c.erp_closed_at ? "ERP-ში მოხსნილია" : c.published ? "გამოქვეყნებული" : "მონახაზი"}</span></td>
                  </tr>
                );
              })}
              {courses?.length === 0 && <tr><td colSpan={6} className="muted">ERP-დან ტრენინგი ჯერ არ შემოსულა.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="small muted">მონაწილე თავად ირიცხება, როცა LMS-ში იმავე ელფოსტით დარეგისტრირდება და მას დაადასტურებს. აკადემიის თანამშრომელს რეგისტრაცია არ სჭირდება: ERP ანგარიშით შედის. სერტიფიკატს ამ ტრენინგებზე ERP გასცემს.</p>
      </div>
    </div>
  );
}
