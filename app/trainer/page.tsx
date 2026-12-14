import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import { createCourse, saveTrainerProfile } from "./actions";

type Inbox = { comment_id: string; course_id: string; course_title: string; full_name: string; body: string; created_at: string };

export default async function Trainer({ searchParams }: { searchParams: Promise<{ info?: string }> }) {
  const { info } = await searchParams;
  const { supabase, profile } = await getMe();
  if (!profile || profile.role === "learner") redirect("/");
  const [{ data: courses }, { data: cats }, { data: inbox }, { data: me }] = await Promise.all([
    supabase.from("courses").select("id, title, published, source, erp_code, lessons(id), enrollments(user_id, completed_at)").eq("trainer_id", profile.id).order("created_at", { ascending: false }),
    supabase.from("categories").select("id, name").order("id"),
    supabase.rpc("lms_trainer_inbox"),
    supabase.from("profiles").select("headline, bio").eq("id", profile.id).single(),
  ]);
  const q = (inbox ?? []) as Inbox[];
  const learners = new Set(courses?.flatMap((c) => c.enrollments.map((e) => e.user_id))).size;
  return (
    <section className="band">
      <div className="wrap">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h1 style={{ margin: 0 }}>ტრენერის სივრცე</h1>
          <Link className="btn ghost" href={`/trainers/${profile.id}`}>ჩემი საჯარო პროფილი</Link>
        </div>
        {info && <div className="notice ok">{info}</div>}
        <div className="stats" style={{ margin: "18px 0 24px" }}>
          <div className="stat hi"><b>{q.length}</b><span>პასუხგაუცემელი კითხვა</span></div>
          <div className="stat"><b>{courses?.length ?? 0}</b><span>კურსი</span></div>
          <div className="stat"><b>{learners}</b><span>მსმენელი</span></div>
        </div>
        <div className="two">
          <div style={{ display: "grid", gap: 24, alignContent: "start" }}>
            <div className="pane">
              <h2>🔔 ყურადღება სჭირდება</h2>
              {q.length ? q.map((c) => (
                <Link key={c.comment_id} href={`/courses/${c.course_id}#discussion`} style={{ display: "block", textDecoration: "none", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
                  <div className="row small" style={{ justifyContent: "space-between" }}><b>{c.full_name || "მსმენელი"}</b><span className="muted">{c.course_title} · {fmtDate(c.created_at)}</span></div>
                  <div style={{ marginTop: 4 }}>{c.body.length > 160 ? c.body.slice(0, 160) + "…" : c.body}</div>
                </Link>
              )) : <p className="muted small">ყველა კითხვას პასუხი აქვს. 👏</p>}
            </div>
            <div className="pane">
              <h2>ჩემი კურსები</h2>
              <div className="scroll">
                <table>
                  <thead><tr><th>კურსი</th><th>გაკვ.</th><th>მსმენელი</th><th>დაასრულა</th><th>სტატუსი</th></tr></thead>
                  <tbody>
                    {courses?.map((c) => (
                      <tr key={c.id}>
                        <td><Link href={`/trainer/courses/${c.id}`}><b>{c.title}</b></Link>{c.source === "erp" && <div className="small muted">აკადემიის ტრენინგი{c.erp_code && ` · ${c.erp_code}`}</div>}</td>
                        <td>{c.lessons.length}</td>
                        <td>{c.enrollments.length}</td>
                        <td>{c.enrollments.filter((e) => e.completed_at).length}</td>
                        <td><span className="tag">{c.published ? "გამოქვეყნებული" : "მონახაზი"}</span></td>
                      </tr>
                    ))}
                    {!courses?.length && <tr><td colSpan={5} className="muted">ჯერ კურსი არ გაქვს. შექმენი პირველი მარჯვნივ.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div style={{ display: "grid", gap: 24, alignContent: "start" }}>
            <form className="pane" action={createCourse}>
              <h2>+ ახალი კურსი</h2>
              <label htmlFor="title">სათაური</label>
              <input id="title" name="title" required />
              <label htmlFor="category_id">კატეგორია</label>
              <select id="category_id" name="category_id">
                {cats?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <label htmlFor="description">აღწერა</label>
              <textarea id="description" name="description" rows={3} />
              <div className="row">
                <div style={{ flex: 1 }}>
                  <label htmlFor="level">დონე</label>
                  <select id="level" name="level"><option>დამწყები</option><option>საშუალო</option><option>მოწინავე</option></select>
                </div>
                <div style={{ flex: 1 }}>
                  <label htmlFor="hours">საათები</label>
                  <input id="hours" name="hours" type="number" min={1} defaultValue={4} />
                </div>
                <div style={{ width: 90 }}>
                  <label htmlFor="cover_color">ფერი</label>
                  <input id="cover_color" name="cover_color" type="color" defaultValue="#0c69b7" style={{ padding: 4 }} />
                </div>
              </div>
              <label htmlFor="template">შაბლონი</label>
              <select id="template" name="template" defaultValue="">
                <option value="">ცარიელი კურსი</option>
                <option value="standard">სტანდარტული: შესავალი, 2 ვიდეო, საკითხავი, ქვიზი</option>
                <option value="measured">ეფექტიანობის გაზომვით: საწყისი ტესტი, ვიდეო, საკითხავი, საბოლოო ტესტი</option>
              </select>
              <SubmitButton className="acc" style={{ marginTop: 16 }}>შექმნა</SubmitButton>
            </form>
            <form className="pane" action={saveTrainerProfile}>
              <h2>ჩემი პროფილი</h2>
              <p className="small muted">ჩანს შენს საჯარო გვერდზე და კურსებზე.</p>
              <label htmlFor="tp_name">სახელი და გვარი</label><input id="tp_name" name="full_name" defaultValue={profile.full_name} />
              <label htmlFor="tp_head">სპეციალიზაცია</label><input id="tp_head" name="headline" defaultValue={me?.headline ?? ""} placeholder="მაგ.: საჯარო ფინანსების ექსპერტი, 10 წლის გამოცდილება" />
              <label htmlFor="tp_bio">ბიოგრაფია</label><textarea id="tp_bio" name="bio" rows={5} defaultValue={me?.bio ?? ""} />
              <SubmitButton style={{ marginTop: 12 }}>შენახვა</SubmitButton>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
