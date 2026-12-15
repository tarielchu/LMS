"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { syllabusLessons, type Syllabus } from "@/lib/syllabus";

const courseUrl = (courseId: string, q: Record<string, string>) => `/trainer/courses/${courseId}?${new URLSearchParams(q)}`;
const FAILED = "ვერ შეინახა. სცადეთ თავიდან.";

async function nextPosition(supabase: Awaited<ReturnType<typeof getMe>>["supabase"], table: "lessons" | "quiz_questions", column: string, id: string) {
  const { data } = await supabase.from(table).select("position").eq(column, id).order("position", { ascending: false }).limit(1);
  return (data?.[0]?.position ?? 0) + 1;
}

// One answer per line; the number of the right one counts the lines as typed.
function readQuestion(fd: FormData): { row: { prompt: string; options: string[]; correct_index: number; topic: string | null } } | { error: string } {
  const prompt = String(fd.get("prompt") ?? "").trim();
  const options = String(fd.get("options") ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
  const correct = Number(fd.get("correct"));
  if (!prompt) return { error: "კითხვა ცარიელია" };
  if (options.length < 2) return { error: "ჩაწერეთ მინიმუმ ორი პასუხი, თითო ხაზზე" };
  if (!Number.isInteger(correct) || correct < 1 || correct > options.length) return { error: `სწორი პასუხის ნომერი უნდა იყოს 1-დან ${options.length}-მდე` };
  return { row: { prompt, options, correct_index: correct - 1, topic: String(fd.get("topic") ?? "").trim() || null } };
}

async function trainer() {
  const me = await getMe();
  if (!me.profile || !["trainer", "admin"].includes(me.profile.role)) redirect("/");
  return me;
}

export async function createCourse(fd: FormData) {
  const { supabase, profile } = await trainer();
  const { data, error } = await supabase
    .from("courses")
    .insert({
      title: String(fd.get("title")).trim(),
      description: String(fd.get("description") ?? ""),
      category_id: Number(fd.get("category_id")) || null,
      level: String(fd.get("level") ?? "დამწყები"),
      hours: Number(fd.get("hours")) || 1,
      cover_color: String(fd.get("cover_color") ?? "#0c69b7"),
      trainer_id: profile!.id,
      catalog_id: Number(fd.get("catalog_id")) || null,   // made from a training of the academy's catalogue
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const tpl = String(fd.get("template") ?? "");
  const T: Record<string, [string, string, string | null][]> = {
    standard: [["შესავალი", "reading", null], ["ვიდეო 1", "video", null], ["ვიდეო 2", "video", null], ["საკითხავი მასალა", "reading", null], ["შემაჯამებელი ქვიზი", "quiz", null]],
    measured: [["საწყისი ტესტი", "quiz", "pre"], ["ვიდეო გაკვეთილი", "video", null], ["საკითხავი მასალა", "reading", null], ["საბოლოო ტესტი", "quiz", "post"]],
  };
  // the academy's programme: its topics as lessons (read here, not taken from the form), and a quiz at the end
  const from = Number(fd.get("catalog_id"));
  if (tpl === "syllabus" && from) {
    const { data: src } = await supabase.from("erp_course").select("syllabus").eq("erp_id", from).maybeSingle<{ syllabus: Syllabus }>();
    const plan = syllabusLessons(src?.syllabus);
    if (plan.length) {
      await supabase.from("lessons").insert([...plan.map((l) => ({ title: l.title, body: l.body, kind: "reading", duration_min: 15 })), { title: "შემაჯამებელი ქვიზი", body: "", kind: "quiz", duration_min: 10 }]
        .map((l, i) => ({ ...l, course_id: data.id, position: i + 1 })));
    }
  }
  if (T[tpl]) {
    await supabase.from("lessons").insert(T[tpl].map(([title, kind, role], i) => ({
      course_id: data.id, position: i + 1, title, kind, quiz_role: role, duration_min: kind === "quiz" ? 10 : 15,
    })));
  }
  redirect(`/trainer/courses/${data.id}`);
}

export async function togglePublish(courseId: string, published: boolean) {
  const { supabase } = await trainer();
  if (published) {
    const { count } = await supabase.from("lessons").select("id", { count: "exact", head: true }).eq("course_id", courseId);
    if (!count) redirect(courseUrl(courseId, { error: "გამოქვეყნებამდე დაამატეთ ერთი გაკვეთილი მაინც." }));
  }
  const { error } = await supabase.from("courses").update({ published }).eq("id", courseId);
  revalidatePath(`/trainer/courses/${courseId}`);
  if (error) redirect(courseUrl(courseId, { error: FAILED }));
}

export async function addLesson(courseId: string, fd: FormData) {
  const { supabase } = await trainer();
  const kind = String(fd.get("kind"));
  const exam = kind === "exam" ? String(fd.get("exam_session_id") ?? "") || null : null;
  if (kind === "exam" && !exam) redirect(courseUrl(courseId, { error: "გამოცდის გაკვეთილისთვის აირჩიეთ ტესტირების სესია." }));
  const { error } = await supabase.from("lessons").insert({
    course_id: courseId,
    position: await nextPosition(supabase, "lessons", "course_id", courseId),
    title: String(fd.get("title")).trim(),
    kind,
    body: String(fd.get("body") ?? ""),
    video_url: kind === "video" ? String(fd.get("video_url") ?? "").trim() || null : null,
    duration_min: Number(fd.get("duration_min")) || 5,
    pass_pct: Number(fd.get("pass_pct")) || 70,
    exam_session_id: exam,
    quiz_role: kind === "quiz" && ["pre", "post"].includes(String(fd.get("quiz_role"))) ? String(fd.get("quiz_role")) : null,
  });
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(courseUrl(courseId, error ? { error: FAILED } : { info: "გაკვეთილი დაემატა" }));
}

export async function deleteLesson(courseId: string, lessonId: string) {
  const { supabase } = await trainer();
  await supabase.from("lessons").delete().eq("id", lessonId);
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function addQuestion(courseId: string, lessonId: string, fd: FormData) {
  const { supabase } = await trainer();
  const q = readQuestion(fd);
  if ("error" in q) redirect(courseUrl(courseId, { error: q.error, open: lessonId }));
  const { error } = await supabase.from("quiz_questions").insert({
    lesson_id: lessonId, position: await nextPosition(supabase, "quiz_questions", "lesson_id", lessonId), ...q.row,
  });
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(courseUrl(courseId, { open: lessonId, ...(error && { error: FAILED }) }));
}

export async function updateQuestion(courseId: string, lessonId: string, questionId: string, fd: FormData) {
  const { supabase } = await trainer();
  const q = readQuestion(fd);
  if ("error" in q) redirect(courseUrl(courseId, { error: q.error, open: lessonId }));
  const { error } = await supabase.from("quiz_questions").update(q.row).eq("id", questionId);
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(courseUrl(courseId, { open: lessonId, ...(error ? { error: FAILED } : { info: "კითხვა შენახულია" }) }));
}

export async function registerMaterial(courseId: string, m: { name: string; path: string; size: number }) {
  const { supabase, profile } = await trainer();
  const { error } = await supabase.from("materials").insert({ course_id: courseId, name: m.name, storage_path: m.path, size_bytes: m.size, uploaded_by: profile!.id });
  revalidatePath(`/trainer/courses/${courseId}`);
  return error ? { error: error.message } : { ok: true };
}

export async function deleteMaterial(courseId: string, materialId: string) {
  const { supabase } = await trainer();
  const { data } = await supabase.from("materials").select("storage_path").eq("id", materialId).single();
  await supabase.from("materials").delete().eq("id", materialId);
  if (data) await supabase.storage.from("materials").remove([data.storage_path]);
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function updateLesson(courseId: string, lessonId: string, fd: FormData) {
  const { supabase } = await trainer();
  const upd: Record<string, unknown> = {
    title: String(fd.get("title")).trim(),
    body: String(fd.get("body") ?? ""),
    duration_min: Number(fd.get("duration_min")) || 5,
    pass_pct: Number(fd.get("pass_pct")) || 70,
    is_preview: fd.get("is_preview") === "on",
  };
  if (fd.has("video_url")) upd.video_url = String(fd.get("video_url") ?? "").trim() || null;
  if (fd.has("exam_session_id")) upd.exam_session_id = String(fd.get("exam_session_id") ?? "") || null;
  if (fd.has("quiz_role")) upd.quiz_role = ["pre", "post"].includes(String(fd.get("quiz_role"))) ? String(fd.get("quiz_role")) : null;
  const { error } = await supabase.from("lessons").update(upd).eq("id", lessonId);
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(courseUrl(courseId, error ? { error: FAILED } : { info: "გაკვეთილი შენახულია" }));
}

export async function setLessonVideo(courseId: string, lessonId: string, path: string) {
  const { supabase } = await trainer();
  const { error } = await supabase.from("lessons").update({ video_url: `storage:${path}` }).eq("id", lessonId);
  revalidatePath(`/trainer/courses/${courseId}`);
  return error ? { error: error.message } : { ok: true };
}

export async function moveLesson(courseId: string, lessonId: string, dir: number) {
  const { supabase } = await trainer();
  await supabase.rpc("move_lesson", { p_lesson: lessonId, p_dir: dir });
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function deleteQuestion(courseId: string, questionId: string) {
  const { supabase } = await trainer();
  await supabase.from("quiz_questions").delete().eq("id", questionId);
  revalidatePath(`/trainer/courses/${courseId}`);
}

// Rows pasted from Excel/Sheets (tab-separated) or CSV/semicolons:
// question | topic | correct answer number | answer 1 | answer 2 | ...
export async function importQuestions(courseId: string, lessonId: string, fd: FormData) {
  const { supabase } = await trainer();
  const lines = String(fd.get("rows") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let pos = (await nextPosition(supabase, "quiz_questions", "lesson_id", lessonId)) - 1;
  const rows: { lesson_id: string; position: number; prompt: string; topic: string | null; options: string[]; correct_index: number }[] = [];
  const bad: number[] = [];
  lines.forEach((line, i) => {
    const sep = line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",";
    const cells = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const [prompt, topic, correctRaw, ...opts] = cells;
    const options = opts.filter(Boolean);
    const correct = Number(correctRaw);
    if (!prompt || options.length < 2 || !(correct >= 1 && correct <= options.length)) { if (i > 0 || !isNaN(correct)) bad.push(i + 1); return; }
    rows.push({ lesson_id: lessonId, position: ++pos, prompt, topic: topic || null, options, correct_index: correct - 1 });
  });
  if (rows.length) {
    const { error } = await supabase.from("quiz_questions").insert(rows);
    if (error) redirect(courseUrl(courseId, { error: FAILED, open: lessonId }));
  }
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(courseUrl(courseId, { open: lessonId, [rows.length ? "info" : "error"]: `დაემატა ${rows.length} კითხვა` + (bad.length ? `. გამოტოვებული სტრიქონები: ${bad.join(", ")}` : "") }));
}

export async function postAnnouncement(courseId: string, fd: FormData) {
  const { supabase, profile } = await trainer();
  const { error } = await supabase.from("announcements").insert({
    course_id: courseId, author_id: profile!.id,
    title: String(fd.get("title") ?? "").trim(), body: String(fd.get("body") ?? "").trim(),
  });
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(`/trainer/courses/${courseId}?${error ? `error=${encodeURIComponent(error.message)}` : `info=${encodeURIComponent("განცხადება გამოქვეყნდა")}`}`);
}

export async function deleteAnnouncement(courseId: string, id: string) {
  const { supabase } = await trainer();
  await supabase.from("announcements").delete().eq("id", id);
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function updateCourse(courseId: string, fd: FormData) {
  const { supabase } = await trainer();
  const { error } = await supabase.from("courses").update({
    title: String(fd.get("title")).trim(),
    description: String(fd.get("description") ?? ""),
    category_id: Number(fd.get("category_id")) || null,
    level: String(fd.get("level") ?? "დამწყები"),
    hours: Number(fd.get("hours")) || 1,
    cover_color: String(fd.get("cover_color") ?? "#0c69b7"),
  }).eq("id", courseId);
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(courseUrl(courseId, { tab: "settings", ...(error ? { error: FAILED } : { info: "პარამეტრები შენახულია" }) }));
}

export async function saveTrainerProfile(fd: FormData) {
  const { supabase, profile } = await trainer();
  await supabase.from("profiles").update({
    full_name: String(fd.get("full_name") ?? "").trim() || profile!.full_name,
    headline: String(fd.get("headline") ?? "").trim().slice(0, 200),
    bio: String(fd.get("bio") ?? "").trim().slice(0, 4000),
  }).eq("id", profile!.id);
  revalidatePath("/trainer");
  redirect("/trainer?info=" + encodeURIComponent("პროფილი შენახულია"));
}

export async function addSession(courseId: string, fd: FormData) {
  const { supabase } = await trainer();
  const local = String(fd.get("starts_at") ?? "");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) redirect(courseUrl(courseId, { tab: "sessions", error: "მიუთითეთ თარიღი და დრო" }));
  const { error } = await supabase.from("course_sessions").insert({
    course_id: courseId, title: String(fd.get("title") ?? "").trim(),
    starts_at: new Date(`${local}:00+04:00`).toISOString(), // form time is Tbilisi time
    duration_min: Number(fd.get("duration_min")) || 90, location: String(fd.get("location") ?? "").trim(),
  });
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(`/trainer/courses/${courseId}?tab=sessions${error ? `&error=${encodeURIComponent(error.message)}` : ""}`);
}

export async function deleteSession(courseId: string, sid: string) {
  const { supabase } = await trainer();
  await supabase.from("course_sessions").delete().eq("id", sid);
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function toggleAttendance(courseId: string, sid: string, userId: string, present: boolean) {
  const { supabase } = await trainer();
  if (present) await supabase.from("session_attendance").upsert({ session_id: sid, user_id: userId });
  else await supabase.from("session_attendance").delete().eq("session_id", sid).eq("user_id", userId);
  revalidatePath(`/trainer/courses/${courseId}/sessions/${sid}`);
}
