import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { createCourse } from "./actions";

export default async function Trainer() {
  const { supabase, profile } = await getMe();
  if (!profile || profile.role === "learner") redirect("/");
  const [{ data: courses }, { data: cats }] = await Promise.all([
    supabase.from("courses").select("id, title, published, lessons(id), enrollments(user_id)").eq("trainer_id", profile.id).order("created_at", { ascending: false }),
    supabase.from("categories").select("id, name").order("id"),
  ]);
  return (
    <section className="band">
      <div className="wrap">
        <h1>ტრენერის სივრცე</h1>
        <div className="two">
          <div className="pane">
            <h2>ჩემი კურსები</h2>
            <div className="scroll">
              <table>
                <thead><tr><th>კურსი</th><th>გაკვეთილი</th><th>მსმენელი</th><th>სტატუსი</th></tr></thead>
                <tbody>
                  {courses?.map((c) => (
                    <tr key={c.id}>
                      <td><Link href={`/trainer/courses/${c.id}`}>{c.title}</Link></td>
                      <td>{c.lessons.length}</td>
                      <td>{c.enrollments.length}</td>
                      <td><span className="tag">{c.published ? "გამოქვეყნებული" : "მონახაზი"}</span></td>
                    </tr>
                  ))}
                  {!courses?.length && <tr><td colSpan={4} className="muted">ჯერ კურსი არ გაქვს.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <form className="pane" action={createCourse}>
            <h2>ახალი კურსი</h2>
            <label htmlFor="title">სათაური</label>
            <input id="title" name="title" required />
            <label htmlFor="category_id">კატეგორია</label>
            <select id="category_id" name="category_id">
              {cats?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label htmlFor="description">აღწერა</label>
            <textarea id="description" name="description" rows={4} />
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
            <SubmitButton className="acc" style={{ marginTop: 16 }}>შექმნა</SubmitButton>
          </form>
        </div>
      </div>
    </section>
  );
}
