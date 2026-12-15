import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { syllabusLessons } from "@/lib/syllabus";
import { fmtDate } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import Icon from "@/components/Icon";
import { createCourse, saveTrainerProfile } from "./actions";

type Inbox = { comment_id: string; course_id: string; course_title: string; full_name: string; body: string; created_at: string };

export default async function Trainer({ searchParams }: { searchParams: Promise<{ info?: string; from?: string }> }) {
  const { info, from = "" } = await searchParams;
  const { supabase, profile } = await getMe();
  if (!profile || profile.role === "learner") redirect("/");
  const [{ data: courses }, { data: cats }, { data: inbox }, { data: me }] = await Promise.all([
    supabase.from("courses").select("id, title, published, source, erp_code, lessons(id), enrollments(user_id, completed_at)").eq("trainer_id", profile.id).order("created_at", { ascending: false }),
    supabase.from("categories").select("id, name").order("id"),
    supabase.rpc("lms_trainer_inbox"),
    supabase.from("profiles").select("headline, bio").eq("id", profile.id).single(),
  ]);
  // "make the online version" on a training's page of the catalogue: the form below is filled from it
  const { data: src } = /^\d{1,18}$/.test(from)
    ? await supabase.from("erp_course").select("erp_id, title, hours, syllabus").eq("erp_id", from).maybeSingle<{ erp_id: number; title: string; hours: number; syllabus: { goal?: string; audience?: string; outcomes?: string; topics?: string }[] }>()
    : { data: null };
  const plan = syllabusLessons(src?.syllabus);
  const about = src?.syllabus.map((s) => [s.goal, s.audience && `ვისთვის არის: ${s.audience}`, s.outcomes && `რას ისწავლით:\n${s.outcomes}`, s.topics && `საკითხები:\n${s.topics}`].filter(Boolean).join("\n\n")).filter(Boolean).join("\n\n") ?? "";
  const q = (inbox ?? []) as Inbox[];
  const learners = new Set(courses?.flatMap((c) => c.enrollments.map((e) => e.user_id))).size;
  return (
    <section className="band">
      <div className="wrap">
        <div className="row between">
          <h1 style={{ margin: 0 }}>ტრენერის სივრცე</h1>
          <div className="row">
            <Link className="btn ghost" href={`/trainers/${profile.id}`}>საჯარო პროფილი</Link>
            <a className="btn" href="#new"><Icon n="book" size={18} />ახალი კურსი</a>
          </div>
        </div>
        {info && <div className="notice ok">{info}</div>}
        <div className="stats" style={{ margin: "18px 0 24px" }}>
          <div className="stat hi"><b>{q.length}</b><span>პასუხგაუცემელი კითხვა</span></div>
          <div className="stat"><b>{courses?.length ?? 0}</b><span>კურსი</span></div>
          <div className="stat"><b>{learners}</b><span>მსმენელი</span></div>
        </div>
        <div className="two">
          <div className="stack">
            <div className="pane">
              <h2>კითხვები, რომლებსაც პასუხი ელოდება</h2>
              {q.length ? (
                <div className="list">
                  {q.map((c) => (
                    <Link key={c.comment_id} href={`/courses/${c.course_id}#discussion`} style={{ alignItems: "flex-start" }}>
                      <Icon n="chat" />
                      <span className="grow">
                        <b>{c.body.length > 160 ? c.body.slice(0, 160) + "…" : c.body}</b>
                        <span className="small muted" style={{ display: "block" }}>{c.full_name || "მსმენელი"} · {c.course_title} · {fmtDate(c.created_at)}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              ) : <p className="muted">ყველა კითხვას პასუხი აქვს.</p>}
            </div>
            <div className="pane">
              <h2>ჩემი კურსები</h2>
              {courses?.length ? (
                <div className="scroll">
                  <table>
                    <thead><tr><th>კურსი</th><th>გაკვეთილი</th><th>მსმენელი</th><th>დაასრულა</th><th>მდგომარეობა</th></tr></thead>
                    <tbody>
                      {courses.map((c) => (
                        <tr key={c.id}>
                          <td><Link href={`/trainer/courses/${c.id}`}><b>{c.title}</b></Link>{c.source === "erp" && <div className="small muted">აკადემიის ტრენინგი{c.erp_code && ` · ${c.erp_code}`}</div>}</td>
                          <td className="num">{c.lessons.length}</td>
                          <td className="num">{c.enrollments.length}</td>
                          <td className="num">{c.enrollments.filter((e) => e.completed_at).length}</td>
                          <td><span className={`tag ${c.published ? "ok" : "gray"}`}>{c.published ? "გამოქვეყნებული" : "მონახაზი"}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="muted">კურსი ჯერ არ გაქვთ. შექმენით პირველი ამ გვერდიდან.</p>}
            </div>
          </div>
          <div className="stack">
            <form className="pane" id="new" key={src?.erp_id ?? 0} action={createCourse}>
              <h2>ახალი კურსი</h2>
              {src && <><input type="hidden" name="catalog_id" value={src.erp_id} /><div className="notice">შეივსო აკადემიის კატალოგიდან: <b>{src.title}</b>. შექმნამდე შეცვალეთ, რაც საჭიროა.</div></>}
              <label htmlFor="title">სათაური</label>
              <input id="title" name="title" required defaultValue={src?.title} />
              <label htmlFor="category_id">კატეგორია</label>
              <select id="category_id" name="category_id">
                {cats?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <label htmlFor="description">აღწერა</label>
              <textarea id="description" name="description" rows={src ? 10 : 3} defaultValue={about} />
              <div className="row">
                <div style={{ flex: 1 }}>
                  <label htmlFor="level">დონე</label>
                  <select id="level" name="level"><option>დამწყები</option><option>საშუალო</option><option>მოწინავე</option></select>
                </div>
                <div style={{ flex: 1 }}>
                  <label htmlFor="hours">საათები</label>
                  <input id="hours" name="hours" type="number" min={1} defaultValue={src?.hours || 4} />
                </div>
                <div style={{ width: 90 }}>
                  <label htmlFor="cover_color">ფერი</label>
                  <input id="cover_color" name="cover_color" type="color" defaultValue="#0c69b7" style={{ padding: 4 }} />
                </div>
              </div>
              <label htmlFor="template">შაბლონი</label>
              <select id="template" name="template" defaultValue={plan.length ? "syllabus" : ""}>
                {plan.length > 0 && <option value="syllabus">აკადემიის პროგრამით: {plan.length} გაკვეთილი თემების მიხედვით და შემაჯამებელი ქვიზი</option>}
                <option value="">ცარიელი კურსი</option>
                <option value="standard">სტანდარტული: შესავალი, 2 ვიდეო, საკითხავი, ქვიზი</option>
                <option value="measured">ეფექტიანობის გაზომვით: საწყისი ტესტი, ვიდეო, საკითხავი, საბოლოო ტესტი</option>
              </select>
              <SubmitButton style={{ marginTop: 16 }}>კურსის შექმნა</SubmitButton>
            </form>
            <form className="pane" action={saveTrainerProfile}>
              <h2>ჩემი პროფილი</h2>
              <p className="small muted" style={{ margin: 0 }}>ჩანს თქვენს საჯარო გვერდზე და კურსებზე.</p>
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
