import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { KIND_LABEL, fmtSize } from "@/lib/format";
import { addLesson, addQuestion, deleteLesson, togglePublish, uploadMaterials } from "../../actions";

export default async function EditCourse({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await getMe();
  const { data: course } = await supabase
    .from("courses")
    .select("id, title, published, trainer_id, lessons(id, position, title, kind, quiz_questions(id)), materials(id, name, size_bytes)")
    .eq("id", id)
    .order("position", { referencedTable: "lessons" })
    .single();
  if (!course || (course.trainer_id !== profile?.id && profile?.role !== "admin")) notFound();

  const { data: learners } = await supabase
    .from("enrollments")
    .select("user_id, completed_at, profiles(full_name, email)")
    .eq("course_id", id)
    .returns<{ user_id: string; completed_at: string | null; profiles: { full_name: string; email: string } }[]>();
  const lessonIds = course.lessons.map((l) => l.id);
  const { data: prog } = lessonIds.length
    ? await supabase.from("lesson_progress").select("user_id").in("lesson_id", lessonIds)
    : { data: [] as { user_id: string }[] };
  const doneBy = new Map<string, number>();
  prog?.forEach((p) => doneBy.set(p.user_id, (doneBy.get(p.user_id) ?? 0) + 1));

  return (
    <section className="band">
      <div className="wrap">
        <Link href="/trainer" className="small muted">← ჩემი კურსები</Link>
        <div className="row" style={{ justifyContent: "space-between", marginTop: 10 }}>
          <h1 style={{ margin: 0 }}>{course.title}</h1>
          <form action={togglePublish.bind(null, id, !course.published)}>
            <SubmitButton className={course.published ? "ghost" : "acc"}>{course.published ? "გამოქვეყნების გაუქმება" : "გამოქვეყნება"}</SubmitButton>
          </form>
        </div>
        <div className="two" style={{ marginTop: 20 }}>
          <div style={{ display: "grid", gap: 24 }}>
            <div className="pane">
              <h2>გაკვეთილები</h2>
              {course.lessons.map((l, i) => (
                <div key={l.id} style={{ borderTop: "1px solid var(--line)", padding: "12px 0" }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <span><b>{i + 1}. {l.title}</b> <span className="small muted">{KIND_LABEL[l.kind]}{l.kind === "quiz" && ` · ${l.quiz_questions.length} კითხვა`}</span></span>
                    <form action={deleteLesson.bind(null, id, l.id)}><SubmitButton className="sm danger" confirm="წავშალო გაკვეთილი?">წაშლა</SubmitButton></form>
                  </div>
                  {l.kind === "quiz" && (
                    <details style={{ marginTop: 8 }}>
                      <summary>კითხვის დამატება</summary>
                      <form action={addQuestion.bind(null, id, l.id)}>
                        <label>კითხვა</label><input name="prompt" required />
                        <label>პასუხები (თითო ხაზზე)</label><textarea name="options" rows={3} required />
                        <label>სწორი პასუხის ნომერი</label><input name="correct" type="number" min={1} defaultValue={1} />
                        <SubmitButton style={{ marginTop: 10 }}>დამატება</SubmitButton>
                      </form>
                    </details>
                  )}
                </div>
              ))}
              <details style={{ marginTop: 12 }} open={!course.lessons.length}>
                <summary><b>ახალი გაკვეთილი</b></summary>
                <form action={addLesson.bind(null, id)}>
                  <label>სათაური</label><input name="title" required />
                  <label>ტიპი</label>
                  <select name="kind"><option value="video">ვიდეო</option><option value="reading">საკითხავი</option><option value="quiz">ქვიზი</option><option value="exam">გამოცდა (ტესტირების პლატფორმა)</option></select>
                  <label>ვიდეოს ბმული (YouTube, Vimeo ან ფაილი)</label><input name="video_url" type="url" />
                  <label>ტექსტი</label><textarea name="body" rows={4} />
                  <div className="row">
                    <div style={{ flex: 1 }}><label>ხანგრძლივობა (წთ)</label><input name="duration_min" type="number" defaultValue={10} /></div>
                    <div style={{ flex: 1 }}><label>გამსვლელი %</label><input name="pass_pct" type="number" defaultValue={70} /></div>
                  </div>
                  <label>გამოცდის სესიის ID (მხოლოდ გამოცდისთვის)</label><input name="exam_session_id" />
                  <SubmitButton className="acc" style={{ marginTop: 12 }}>დამატება</SubmitButton>
                </form>
              </details>
            </div>
            <div className="pane">
              <div className="row" style={{ justifyContent: "space-between" }}><h2 style={{ margin: 0 }}>მსმენელები</h2><a className="btn ghost sm" href={`/trainer/courses/${id}/export`} download>⬇ Excel</a></div>
              <div className="scroll">
                <table>
                  <thead><tr><th>მსმენელი</th><th>პროგრესი</th><th>სტატუსი</th></tr></thead>
                  <tbody>
                    {learners?.map((r) => {
                      const pct = Math.round((100 * (doneBy.get(r.user_id) ?? 0)) / (lessonIds.length || 1));
                      return (
                        <tr key={r.user_id}>
                          <td>{r.profiles.full_name}<div className="small muted">{r.profiles.email}</div></td>
                          <td><div className="pb" style={{ width: 120, display: "inline-block" }}><i style={{ width: `${pct}%` }} /></div> {pct}%</td>
                          <td>{r.completed_at ? "დასრულებული" : "მიმდინარე"}</td>
                        </tr>
                      );
                    })}
                    {!learners?.length && <tr><td colSpan={3} className="muted">ჯერ არავინ ჩარიცხულა.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className="pane">
            <h2>მასალები</h2>
            {course.materials.map((m) => (
              <div key={m.id} className="row small" style={{ justifyContent: "space-between", padding: "6px 0" }}>
                <span>{m.name}</span><span className="muted">{fmtSize(m.size_bytes)}</span>
              </div>
            ))}
            <form action={uploadMaterials.bind(null, id)}>
              <label htmlFor="files">ფაილების ატვირთვა (PDF, PPTX, DOCX, XLSX)</label>
              <input id="files" name="files" type="file" multiple />
              <SubmitButton style={{ marginTop: 12 }}>ატვირთვა</SubmitButton>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
