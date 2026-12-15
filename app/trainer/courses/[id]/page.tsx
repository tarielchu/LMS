import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { KIND_LABEL, fmtDate, fmtDay, fmtSize } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import Uploader from "@/components/Uploader";
import Icon, { KIND_ICON } from "@/components/Icon";
import {
  addLesson, addQuestion, deleteAnnouncement, deleteLesson, deleteMaterial, deleteQuestion, importQuestions,
  moveLesson, postAnnouncement, registerMaterial, setLessonVideo, togglePublish, updateCourse, updateLesson, updateQuestion, addSession, deleteSession,
} from "../../actions";
import { tbilisi } from "@/lib/cal";

type L = {
  id: string; position: number; title: string; kind: string; body: string; video_url: string | null;
  duration_min: number; pass_pct: number; quiz_role: string | null; is_preview: boolean;
  exam_session_id: string | null;
  quiz_questions: { id: string; position: number; prompt: string; topic: string | null; options: string[] }[];
};
type Exam = { id: string; name: string; test_name: string; starts_at: string; closes_at: string | null };

export default async function EditCourse({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ info?: string; error?: string; tab?: string; open?: string }>;
}) {
  const { id } = await params;
  const { info, error, tab = "content", open = "" } = await searchParams;
  const { supabase, profile } = await getMe();
  const { data: row } = await supabase
    .from("courses")
    .select("id, title, description, category_id, level, hours, cover_color, published, trainer_id, source, erp_code, erp_closed_at, lessons(id, position, title, kind, duration_min, pass_pct, quiz_role, is_preview, quiz_questions(id, position, prompt, topic, options)), materials(id, name, size_bytes)")
    .eq("id", id)
    .order("position", { referencedTable: "lessons" })
    .single<{ id: string; title: string; description: string; category_id: number | null; level: string; hours: number; cover_color: string; published: boolean; trainer_id: string; source: string; erp_code: string | null; erp_closed_at: string | null; lessons: Omit<L, "body" | "video_url" | "exam_session_id">[]; materials: { id: string; name: string; size_bytes: number }[] }>();
  if (!row || (row.trainer_id !== profile?.id && profile?.role !== "admin")) notFound();
  const { data: contents, error: contentsError } = await supabase.rpc("lms_course_contents", { p_course: id })
    .returns<{ lesson_id: string; body: string; video_url: string | null; exam_session_id: string | null }[]>();
  // never show empty fields for text that failed to load: saving the form would erase it
  if (contentsError || !Array.isArray(contents)) throw new Error(contentsError?.message ?? "lesson contents did not load");
  const contentOf = new Map(contents.map((c) => [c.lesson_id, c]));
  const course = {
    ...row,
    lessons: row.lessons.map((l): L => ({ ...l, body: contentOf.get(l.id)?.body ?? "", video_url: contentOf.get(l.id)?.video_url ?? null, exam_session_id: contentOf.get(l.id)?.exam_session_id ?? null })),
  };

  const lessonIds = course.lessons.map((l) => l.id);
  const [{ data: learners }, { data: prog }, { data: cats }, { data: news }, { data: qstats }, { data: eff }, { data: sessions, error: sessionsError }, { data: examList }, { data: keys }] = await Promise.all([
    supabase.from("enrollments").select("user_id, enrolled_at, completed_at, profiles(full_name, email)").eq("course_id", id)
      .returns<{ user_id: string; enrolled_at: string; completed_at: string | null; profiles: { full_name: string; email: string } | null }[]>(),
    lessonIds.length ? supabase.from("lesson_progress").select("user_id, completed_at").in("lesson_id", lessonIds)
      : Promise.resolve({ data: [] as { user_id: string; completed_at: string }[] }),
    supabase.from("categories").select("id, name").order("id"),
    supabase.from("announcements").select("id, title, created_at").eq("course_id", id).order("created_at", { ascending: false }),
    supabase.rpc("lms_question_stats", { p_course: id }),
    supabase.rpc("lms_effectiveness", { p_course: id }),
    supabase.from("course_sessions").select("id, title, starts_at, duration_min, location, erp_day_id, session_attendance(user_id)").eq("course_id", id).order("starts_at")
      .returns<{ id: string; title: string; starts_at: string; duration_min: number; location: string; erp_day_id: number | null; session_attendance: { user_id: string }[] }[]>(),
    supabase.rpc("lms_exam_sessions"),
    supabase.rpc("lms_quiz_keys", { p_course: id }),
  ]);
  const exams = (examList ?? []) as Exam[];
  const keyOf = new Map(((keys ?? []) as { question_id: string; correct_index: number }[]).map((k) => [k.question_id, k.correct_index]));
  const examLabel = (e: Exam) => `${e.name} · ${e.test_name} · ${fmtDate(e.starts_at)}${e.closes_at && new Date(e.closes_at) < new Date() ? " (დახურულია)" : ""}`;
  const doneBy = new Map<string, number>();
  const lastBy = new Map<string, string>();
  prog?.forEach((p) => {
    doneBy.set(p.user_id, (doneBy.get(p.user_id) ?? 0) + 1);
    if (!lastBy.has(p.user_id) || p.completed_at > lastBy.get(p.user_id)!) lastBy.set(p.user_id, p.completed_at);
  });
  const pctOf = (u: string) => Math.round((100 * (doneBy.get(u) ?? 0)) / (lessonIds.length || 1));
  const avgPct = learners?.length ? learners.reduce((a, l) => a + pctOf(l.user_id), 0) / learners.length : 0;
  const twoWeeks = Date.now() - 14 * 864e5;
  const isBehind = (u: string, completed: string | null, enrolled: string) =>
    !completed && (pctOf(u) < avgPct - 25 || new Date(lastBy.get(u) ?? enrolled).getTime() < twoWeeks);
  const behindCount = learners?.filter((l) => isBehind(l.user_id, l.completed_at, l.enrolled_at)).length ?? 0;
  const stats = ((qstats ?? []) as { question_id: string; lesson_title: string; prompt: string; topic: string | null; attempts: number; wrong: number }[]).filter((q) => q.attempts > 0);
  const effRows = ((eff ?? []) as { user_id: string; full_name: string; pre_pct: number | null; post_pct: number | null }[]).filter((r) => r.pre_pct != null || r.post_pct != null);
  const both = effRows.filter((r) => r.pre_pct != null && r.post_pct != null);
  const avgGain = both.length ? Math.round(both.reduce((a, r) => a + (r.post_pct! - r.pre_pct!), 0) / both.length) : null;
  const tabs: [string, string][] = [["content", "შინაარსი"], ["learners", `მსმენელები (${learners?.length ?? 0})`], ["sessions", "შეხვედრები"], ["analytics", "ანალიტიკა"], ["settings", "პარამეტრები"]];

  return (
    <section className="band">
      <div className="wrap">
        <Link href="/trainer" className="back"><Icon n="left" size={18} />ჩემი კურსები</Link>
        <div className="row between" style={{ marginTop: 10 }}>
          <h1 style={{ margin: 0 }}>{course.title}</h1>
          <div className="row">
            <Link className="btn ghost" href={`/courses/${id}`}>მსმენელის ხედი</Link>
            {!course.erp_closed_at && <form action={togglePublish.bind(null, id, !course.published)}>
              <SubmitButton className={course.published ? "ghost" : undefined}>{course.published ? "გამოქვეყნების გაუქმება" : "გამოქვეყნება"}</SubmitButton>
            </form>}
          </div>
        </div>
        <p className="small muted" style={{ margin: "8px 0 0" }}>{course.source === "erp"
          ? `აკადემიის ტრენინგი${course.erp_code ? ` ${course.erp_code}` : ""} · ${course.erp_closed_at ? "ERP-ში მოხსნილია და მსმენელებისთვის დახურულია" : course.published ? "გამოქვეყნებულია, ხედავენ მხოლოდ ამ ტრენინგის მონაწილეები" : "მონახაზი: გაკვეთილები მონაწილეებს ჯერ არ ეხსნებათ"}`
          : course.published ? "კურსი გამოქვეყნებულია კატალოგში." : "მონახაზი: კურსს მხოლოდ თქვენ ხედავთ."}</p>
        {course.source === "erp" && !course.erp_closed_at && <p className="small muted">სახელი, აღწერა, საათები, შეხვედრები და მონაწილეების სია ERP-დან მოდის. რასაც აქ თავად შეცვლით (სახელი, აღწერა, საათები), განახლება აღარ გადააწერს. სერტიფიკატს ERP გასცემს.</p>}
        {info && <div className="notice ok">{info}</div>}
        {error && <div className="notice bad">{error}</div>}
        <nav className="tabs" aria-label="კურსის მართვა">
          {tabs.map(([k, l]) => <Link key={k} href={`/trainer/courses/${id}?tab=${k}`} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined}>{l}</Link>)}
        </nav>

        {tab === "content" && (
          <div className="two">
            <div className="pane">
              <h2>გაკვეთილები</h2>
              {course.lessons.map((l, i) => (
                <div key={l.id} className="lesson-row">
                  <div className="row between">
                    <span className="row" style={{ gap: 12, flex: "1 1 260px", flexWrap: "nowrap" }}>
                      <span className="dot"><Icon n={KIND_ICON[l.kind] ?? "read"} size={17} /></span>
                      <span><b>{i + 1}. {l.title}</b>
                      <span className="small muted" style={{ display: "block" }}>
                        {KIND_LABEL[l.kind]}{l.kind === "quiz" && ` · ${l.quiz_questions.length} კითხვა`}
                        {l.quiz_role === "pre" && " · საწყისი ტესტი"}{l.quiz_role === "post" && " · საბოლოო ტესტი"}
                        {l.is_preview && " · უფასოდ სანახავი"}
                      </span></span>
                    </span>
                    <div className="row" style={{ gap: 6 }}>
                      <div className="mini">
                        <form action={moveLesson.bind(null, id, l.id, -1)}><button title="ზემოთ" aria-label="ზემოთ" disabled={i === 0}><Icon n="down" size={17} style={{ transform: "rotate(180deg)" }} /></button></form>
                        <form action={moveLesson.bind(null, id, l.id, 1)}><button title="ქვემოთ" aria-label="ქვემოთ" disabled={i === course.lessons.length - 1}><Icon n="down" size={17} /></button></form>
                      </div>
                      <form action={deleteLesson.bind(null, id, l.id)}><SubmitButton className="sm danger" confirm={`წავშალო „${l.title}“? წაიშლება მსმენელების პროგრესიც ამ გაკვეთილზე.`}>წაშლა</SubmitButton></form>
                    </div>
                  </div>
                  {l.kind === "exam" && <div className="small muted">{(() => { const e = exams.find((x) => x.id === l.exam_session_id); return e ? `სესია: ${examLabel(e)}` : "ტესტირების სესია არჩეული არ არის"; })()}</div>}
                  {l.kind === "video" && !l.video_url && <div style={{ marginTop: 6 }}><span className="tag warn">ვიდეო ჯერ არ არის დამატებული</span></div>}
                  <details style={{ marginTop: 6 }}>
                    <summary>რედაქტირება</summary>
                    <form action={updateLesson.bind(null, id, l.id)}>
                      <label>სათაური</label><input name="title" defaultValue={l.title} required />
                      {l.kind === "video" && (<><label>ვიდეოს ბმული (YouTube, Vimeo) ან ატვირთეთ ქვემოთ</label><input name="video_url" defaultValue={l.video_url?.startsWith("storage:") ? "" : l.video_url ?? ""} placeholder={l.video_url?.startsWith("storage:") ? "ატვირთული ვიდეო" : ""} /></>)}
                      {l.kind === "exam" && (<><label>ტესტირების სესია</label>
                        <select name="exam_session_id" defaultValue={l.exam_session_id ?? ""}>
                          <option value="">— აირჩიეთ —</option>
                          {exams.map((e) => <option key={e.id} value={e.id}>{examLabel(e)}</option>)}
                        </select></>)}
                      <label>{l.kind === "reading" ? "ტექსტი" : "აღწერა / შენიშვნა"}</label><textarea name="body" rows={l.kind === "reading" ? 8 : 3} defaultValue={l.body} />
                      <div className="row">
                        <div style={{ flex: 1 }}><label>ხანგრძლივობა (წთ)</label><input name="duration_min" type="number" defaultValue={l.duration_min} /></div>
                        {l.kind === "quiz" && <div style={{ flex: 1 }}><label>გამსვლელი %</label><input name="pass_pct" type="number" defaultValue={l.pass_pct} /></div>}
                        {l.kind === "quiz" && (
                          <div style={{ flex: 1 }}><label>ტესტის როლი</label>
                            <select name="quiz_role" defaultValue={l.quiz_role ?? ""}><option value="">ჩვეულებრივი ქვიზი</option><option value="pre">საწყისი ტესტი (კურსამდე)</option><option value="post">საბოლოო ტესტი</option></select>
                          </div>
                        )}
                      </div>
                      {(l.kind === "video" || l.kind === "reading") && <label className="row"><input type="checkbox" name="is_preview" defaultChecked={l.is_preview} /> უფასოდ სანახავი, ჩარიცხვამდეც</label>}
                      <SubmitButton className="sm" style={{ marginTop: 8 }}>შენახვა</SubmitButton>
                    </form>
                    {l.kind === "video" && (
                      <Uploader folder={`${id}/video`} accept="video/*" label={l.video_url?.startsWith("storage:") ? "ვიდეოს შეცვლა" : "ვიდეო ფაილის ატვირთვა"} onUploaded={async (f) => { "use server"; return setLessonVideo(id, l.id, f.path); }} />
                    )}
                  </details>
                  {l.kind === "quiz" && (
                    <details style={{ marginTop: 6 }} open={open === l.id}>
                      <summary>კითხვები ({l.quiz_questions.length})</summary>
                      <ol className="qlist">
                        {l.quiz_questions.slice().sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)).map((q) => (
                          <li key={q.id}>
                            <span className="row between">
                              <span>{q.prompt}{q.topic && <span className="tag" style={{ marginInlineStart: 6 }}>{q.topic}</span>}</span>
                              <form action={deleteQuestion.bind(null, id, q.id)}><SubmitButton className="linkbtn" style={{ color: "var(--bad)" }} confirm="წავშალო კითხვა?">წაშლა</SubmitButton></form>
                            </span>
                            <details>
                              <summary>პასუხები და შეცვლა</summary>
                              <form action={updateQuestion.bind(null, id, l.id, q.id)}>
                                <label>კითხვა</label><input name="prompt" required defaultValue={q.prompt} />
                                <label>პასუხები (თითო ხაზზე)</label><textarea name="options" rows={Math.max(3, q.options.length)} required defaultValue={q.options.join("\n")} />
                                <div className="row">
                                  <div style={{ flex: 1 }}><label>სწორი პასუხის ნომერი</label><input name="correct" type="number" min={1} required defaultValue={keyOf.has(q.id) ? keyOf.get(q.id)! + 1 : undefined} /></div>
                                  <div style={{ flex: 1 }}><label>თემა (არასავალდ.)</label><input name="topic" defaultValue={q.topic ?? ""} /></div>
                                </div>
                                <SubmitButton className="sm" style={{ margin: "8px 0 14px" }}>შენახვა</SubmitButton>
                              </form>
                            </details>
                          </li>
                        ))}
                      </ol>
                      <form action={addQuestion.bind(null, id, l.id)} className="pane" style={{ background: "var(--bg)" }}>
                        <b>ახალი კითხვა</b>
                        <label>კითხვა</label><input name="prompt" required />
                        <label>პასუხები (თითო ხაზზე)</label><textarea name="options" rows={3} required />
                        <div className="row">
                          <div style={{ flex: 1 }}><label>სწორი პასუხის ნომერი</label><input name="correct" type="number" min={1} defaultValue={1} /></div>
                          <div style={{ flex: 1 }}><label>თემა (არასავალდ.)</label><input name="topic" /></div>
                        </div>
                        <SubmitButton className="sm" style={{ marginTop: 10 }}>დამატება</SubmitButton>
                      </form>
                      <form action={importQuestions.bind(null, id, l.id)} style={{ marginTop: 12 }}>
                        <b>იმპორტი Excel-იდან</b>
                        <p className="small muted" style={{ margin: "4px 0" }}>
                          Excel-ში სვეტები ასე დაალაგეთ: <b>კითხვა | თემა | სწორის ნომერი | პასუხი 1 | პასუხი 2 | …</b>. მონიშნეთ სტრიქონები, დააკოპირეთ და ჩასვით აქ.
                        </p>
                        <textarea name="rows" rows={4} required placeholder={"რა არის ბიუჯეტი?\tსაფუძვლები\t2\tსესხი\tშემოსავლებისა და ხარჯების გეგმა\tგადასახადი"} />
                        <SubmitButton className="sm" style={{ marginTop: 6 }}>იმპორტი</SubmitButton>
                      </form>
                    </details>
                  )}
                </div>
              ))}
              <details style={{ marginTop: 12 }} open={!course.lessons.length} className="pane">
                <summary className="sum">ახალი გაკვეთილის დამატება</summary>
                <form action={addLesson.bind(null, id)}>
                  <label>სათაური</label><input name="title" required />
                  <label>ტიპი</label>
                  <select name="kind"><option value="video">ვიდეო</option><option value="reading">საკითხავი</option><option value="quiz">ქვიზი / ტესტი</option><option value="exam">გამოცდა (ტესტირების პლატფორმა)</option></select>
                  <label>ვიდეოს ბმული (YouTube/Vimeo). ფაილის ატვირთვა შეიძლება შექმნის შემდეგ.</label><input name="video_url" type="url" />
                  <label>ტექსტი</label><textarea name="body" rows={4} />
                  <div className="row">
                    <div style={{ flex: 1 }}><label>ხანგრძლივობა (წთ)</label><input name="duration_min" type="number" defaultValue={10} /></div>
                    <div style={{ flex: 1 }}><label>გამსვლელი % (ქვიზი)</label><input name="pass_pct" type="number" defaultValue={70} /></div>
                    <div style={{ flex: 1 }}><label>ტესტის როლი</label>
                      <select name="quiz_role"><option value="">ჩვეულებრივი</option><option value="pre">საწყისი ტესტი</option><option value="post">საბოლოო ტესტი</option></select>
                    </div>
                  </div>
                  <label>ტესტირების სესია (მხოლოდ გამოცდისთვის)</label>
                  <select name="exam_session_id" defaultValue="">
                    <option value="">— აირჩიეთ —</option>
                    {exams.map((e) => <option key={e.id} value={e.id}>{examLabel(e)}</option>)}
                  </select>
                  <SubmitButton style={{ marginTop: 12 }}>გაკვეთილის დამატება</SubmitButton>
                </form>
              </details>
            </div>
            <div className="stack">
              <div className="pane">
                <h2>მასალები</h2>
                {course.materials.map((m) => (
                  <div key={m.id} className="row small" style={{ flexWrap: "nowrap", padding: "8px 0", borderTop: "1px solid var(--line2)" }}>
                    <Icon n="file" size={18} /><span className="grow" style={{ overflowWrap: "anywhere" }}>{m.name} <span className="muted">{fmtSize(m.size_bytes)}</span></span>
                    <form action={deleteMaterial.bind(null, id, m.id)}><SubmitButton className="linkbtn" style={{ color: "var(--bad)" }} confirm={`წავშალო „${m.name}“?`}>წაშლა</SubmitButton></form>
                  </div>
                ))}
                <Uploader folder={id} multiple label="ფაილების ატვირთვა (PDF, PPTX, DOCX, XLSX…)" onUploaded={registerMaterial.bind(null, id)} />
              </div>
              <div className="pane">
                <h2>განცხადება მსმენელებს</h2>
                <form action={postAnnouncement.bind(null, id)}>
                  <label htmlFor="a_title">სათაური</label><input id="a_title" name="title" required maxLength={200} />
                  <label htmlFor="a_body">ტექსტი</label><textarea id="a_body" name="body" rows={3} />
                  <SubmitButton style={{ marginTop: 10 }}>გამოქვეყნება</SubmitButton>
                </form>
                {news?.map((n) => (
                  <div key={n.id} className="row small between" style={{ padding: "8px 0", borderTop: "1px solid var(--line2)", marginTop: 8 }}>
                    <span>{n.title} <span className="muted">· {fmtDate(n.created_at)}</span></span>
                    <form action={deleteAnnouncement.bind(null, id, n.id)}><SubmitButton className="linkbtn" style={{ color: "var(--bad)" }} confirm="წავშალო განცხადება?">წაშლა</SubmitButton></form>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "learners" && (
          <div className="pane">
            <div className="row between">
              <h2 style={{ margin: 0 }}>მსმენელები</h2>
              <a className="btn ghost sm" href={`/trainer/courses/${id}/export`} download><Icon n="save" size={17} />Excel</a>
            </div>
            <div className="stats" style={{ margin: "14px 0" }}>
              <div className="stat"><b>{learners?.length ?? 0}</b><span>ჩარიცხული</span></div>
              <div className="stat"><b>{learners?.filter((l) => l.completed_at).length ?? 0}</b><span>დაასრულა</span></div>
              <div className="stat"><b>{Math.round(avgPct)}%</b><span>საშუალო პროგრესი</span></div>
              <div className={`stat ${behindCount ? "alert" : ""}`}><b>{behindCount}</b><span>ჩამორჩება</span></div>
            </div>
            <div className="scroll">
              <table>
                <thead><tr><th>მსმენელი</th><th>პროგრესი</th><th>ბოლო აქტივობა</th><th>სტატუსი</th></tr></thead>
                <tbody>
                  {learners?.slice().sort((a, b) => pctOf(a.user_id) - pctOf(b.user_id)).map((r) => {
                    const pct = pctOf(r.user_id);
                    const behind = isBehind(r.user_id, r.completed_at, r.enrolled_at);
                    return (
                      <tr key={r.user_id} className={behind ? "behind" : ""}>
                        <td>{r.profiles?.full_name || "—"}<div className="small muted">{r.profiles?.email}</div></td>
                        <td><div className="pb" style={{ width: 120, display: "inline-block" }}><i style={{ width: `${pct}%` }} /></div> {pct}%</td>
                        <td className="small">{fmtDate(lastBy.get(r.user_id) ?? null)}</td>
                        <td>{r.completed_at ? <span className="tag ok">დასრულებული</span> : behind ? <span className="tag warn">ჩამორჩება</span> : <span className="tag gray">მიმდინარე</span>}</td>
                      </tr>
                    );
                  })}
                  {!learners?.length && <tr><td colSpan={4} className="muted">ჯერ არავინ ჩარიცხულა.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="small muted">„ჩამორჩება“ ნიშნავს, რომ მსმენელის პროგრესი საშუალოზე 25 პუნქტით დაბალია, ან 14 დღეა აქტივობა არ ჰქონია.</p>
          </div>
        )}

        {tab === "sessions" && (
          <div className="two">
            <div className="pane">
              <h2>შეხვედრები და ლექციები</h2>
              <p className="small muted">აუდიტორიაში ან ონლაინ. მსმენელები ხედავენ კალენდარში. დასწრება QR კოდით ფიქსირდება.</p>
              {sessions?.map((x) => (
                <div key={x.id} className="evt">
                  <div className="date"><b>{fmtDay(x.starts_at).split(" ")[0]}</b><span>{fmtDay(x.starts_at).split(" ")[1]}</span></div>
                  <div className="grow"><b>{x.title}</b><div className="small muted">{tbilisi(x.starts_at)} · {x.duration_min} წთ{x.location && ` · ${x.location}`} · დაესწრო {x.session_attendance.length}</div></div>
                  <Link className="btn sm" href={`/trainer/courses/${id}/sessions/${x.id}`}>QR და დასწრება</Link>
                  {x.erp_day_id ? <span className="tag">ERP</span> : <form action={deleteSession.bind(null, id, x.id)}><SubmitButton className="sm danger" confirm="წავშალო შეხვედრა?">წაშლა</SubmitButton></form>}
                </div>
              ))}
              {sessionsError ? <div className="notice bad">შეხვედრები ვერ ჩაიტვირთა: {sessionsError.message}</div> : !sessions?.length && <p className="muted small">შეხვედრა ჯერ არ არის დაგეგმილი.</p>}
            </div>
            <form className="pane" action={addSession.bind(null, id)}>
              <h2>ახალი შეხვედრა</h2>
              <label htmlFor="s_title">სათაური</label><input id="s_title" name="title" required placeholder="მაგ.: პრაქტიკული სემინარი" />
              <label htmlFor="s_at">თარიღი და დრო (თბილისის დრო)</label><input id="s_at" name="starts_at" type="datetime-local" required />
              <div className="row">
                <div style={{ flex: 1 }}><label htmlFor="s_dur">ხანგრძლივობა (წთ)</label><input id="s_dur" name="duration_min" type="number" defaultValue={90} /></div>
                <div style={{ flex: 2 }}><label htmlFor="s_loc">ადგილი ან ბმული</label><input id="s_loc" name="location" placeholder="აუდიტორია 3 ან Zoom ბმული" /></div>
              </div>
              <SubmitButton style={{ marginTop: 14 }}>შეხვედრის დამატება</SubmitButton>
            </form>
          </div>
        )}

        {tab === "analytics" && (
          <div className="two">
            <div className="pane">
              <h2>ყველაზე რთული კითხვები</h2>
              <p className="small muted">რომელ კითხვებზე ცდებიან მსმენელები ყველაზე ხშირად (ყველა მცდელობის მიხედვით).</p>
              <div className="scroll">
                <table>
                  <thead><tr><th>კითხვა</th><th>შეცდომა</th></tr></thead>
                  <tbody>
                    {stats.slice(0, 15).map((q) => {
                      const r = Math.round((100 * q.wrong) / q.attempts);
                      return (
                        <tr key={q.question_id}>
                          <td>{q.prompt}<div className="small muted">{q.lesson_title}{q.topic && ` · ${q.topic}`}</div></td>
                          <td style={{ minWidth: 130 }}><div className="pb" style={{ width: 70, display: "inline-block" }}><i style={{ width: `${r}%`, background: r > 50 ? "var(--bad)" : undefined }} /></div> {r}% <span className="small muted">({q.wrong}/{q.attempts})</span></td>
                        </tr>
                      );
                    })}
                    {!stats.length && <tr><td colSpan={2} className="muted">ქვიზი ჯერ არავის გაუვლია.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="pane">
              <h2>სწავლების ეფექტიანობა</h2>
              <p className="small muted">საწყისი ტესტის (კურსამდე) და საბოლოო ტესტის შედეგების შედარება. მონიშნეთ ქვიზი „საწყის“ ან „საბოლოო“ ტესტად გაკვეთილის რედაქტირებისას.</p>
              {avgGain != null && <div className="stat hi" style={{ margin: "10px 0" }}><b>{avgGain > 0 ? "+" : ""}{avgGain} პუნქტი</b><span>საშუალო ზრდა ({both.length} მსმენელი)</span></div>}
              <div className="scroll">
                <table>
                  <thead><tr><th>მსმენელი</th><th>საწყისი</th><th>საბოლოო</th><th>ზრდა</th></tr></thead>
                  <tbody>
                    {effRows.map((r) => {
                      const g = r.pre_pct != null && r.post_pct != null ? r.post_pct - r.pre_pct : null;
                      return (
                        <tr key={r.user_id}>
                          <td>{r.full_name}</td><td>{r.pre_pct ?? "—"}{r.pre_pct != null && "%"}</td><td>{r.post_pct ?? "—"}{r.post_pct != null && "%"}</td>
                          <td>{g == null ? "—" : <span className={`gain ${g >= 0 ? "up" : "down"}`}>{g > 0 ? "+" : ""}{g}</span>}</td>
                        </tr>
                      );
                    })}
                    {!effRows.length && <tr><td colSpan={4} className="muted">მონაცემები ჯერ არ არის.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "settings" && (
          <form className="pane" action={updateCourse.bind(null, id)} style={{ maxWidth: 720 }}>
            <h2>კურსის პარამეტრები</h2>
            <label htmlFor="title">სათაური</label><input id="title" name="title" defaultValue={course.title} required />
            <label htmlFor="category_id">კატეგორია</label>
            <select id="category_id" name="category_id" defaultValue={course.category_id ?? ""}>
              <option value="">— უკატეგორიო —</option>
              {cats?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label htmlFor="description">აღწერა</label><textarea id="description" name="description" rows={5} defaultValue={course.description} />
            <div className="row">
              <div style={{ flex: 1 }}><label htmlFor="level">დონე</label>
                <select id="level" name="level" defaultValue={course.level}><option>დამწყები</option><option>საშუალო</option><option>მოწინავე</option></select>
              </div>
              <div style={{ flex: 1 }}><label htmlFor="hours">საათები</label><input id="hours" name="hours" type="number" min={1} defaultValue={course.hours} /></div>
              <div style={{ width: 90 }}><label htmlFor="cover_color">ფერი</label><input id="cover_color" name="cover_color" type="color" defaultValue={course.cover_color} style={{ padding: 4 }} /></div>
            </div>
            <SubmitButton style={{ marginTop: 16 }}>შენახვა</SubmitButton>
            <h3 style={{ marginTop: 28 }}>ჩარიცხვის ბმული და QR</h3>
            <p className="small muted">აჩვენეთ აუდიტორიაში: მსმენელი დაასკანერებს და პირდაპირ კურსზე ჩაირიცხება.</p>
            <Link className="btn ghost" href={`/courses/${id}/qr`} target="_blank">QR კოდის გახსნა</Link>
          </form>
        )}
      </div>
    </section>
  );
}
