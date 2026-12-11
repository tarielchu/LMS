"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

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
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const tpl = String(fd.get("template") ?? "");
  const T: Record<string, [string, string, string | null][]> = {
    standard: [["შესავალი", "reading", null], ["ვიდეო 1", "video", null], ["ვიდეო 2", "video", null], ["საკითხავი მასალა", "reading", null], ["შემაჯამებელი ქვიზი", "quiz", null]],
    measured: [["საწყისი ტესტი", "quiz", "pre"], ["ვიდეო გაკვეთილი", "video", null], ["საკითხავი მასალა", "reading", null], ["საბოლოო ტესტი", "quiz", "post"]],
  };
  if (T[tpl]) {
    await supabase.from("lessons").insert(T[tpl].map(([title, kind, role], i) => ({
      course_id: data.id, position: i + 1, title, kind, quiz_role: role, duration_min: kind === "quiz" ? 10 : 15,
    })));
  }
  redirect(`/trainer/courses/${data.id}`);
}

export async function togglePublish(courseId: string, published: boolean) {
  const { supabase } = await trainer();
  await supabase.from("courses").update({ published }).eq("id", courseId);
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function addLesson(courseId: string, fd: FormData) {
  const { supabase } = await trainer();
  const { count } = await supabase.from("lessons").select("id", { count: "exact", head: true }).eq("course_id", courseId);
  const { error } = await supabase.from("lessons").insert({
    course_id: courseId,
    position: (count ?? 0) + 1,
    title: String(fd.get("title")).trim(),
    kind: String(fd.get("kind")),
    body: String(fd.get("body") ?? ""),
    video_url: String(fd.get("video_url") ?? "") || null,
    duration_min: Number(fd.get("duration_min")) || 5,
    pass_pct: Number(fd.get("pass_pct")) || 70,
    exam_session_id: String(fd.get("exam_session_id") ?? "") || null,
    quiz_role: ["pre", "post"].includes(String(fd.get("quiz_role"))) ? String(fd.get("quiz_role")) : null,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function deleteLesson(courseId: string, lessonId: string) {
  const { supabase } = await trainer();
  await supabase.from("lessons").delete().eq("id", lessonId);
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function addQuestion(courseId: string, lessonId: string, fd: FormData) {
  const { supabase } = await trainer();
  const options = String(fd.get("options")).split("\n").map((s) => s.trim()).filter(Boolean);
  const { count } = await supabase.from("quiz_questions").select("id", { count: "exact", head: true }).eq("lesson_id", lessonId);
  const { error } = await supabase.from("quiz_questions").insert({
    lesson_id: lessonId,
    position: (count ?? 0) + 1,
    prompt: String(fd.get("prompt")).trim(),
    options,
    correct_index: Math.min(Math.max(Number(fd.get("correct")) - 1, 0), options.length - 1),
    topic: String(fd.get("topic") ?? "").trim() || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/trainer/courses/${courseId}`);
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
  if (fd.has("quiz_role")) upd.quiz_role = ["pre", "post"].includes(String(fd.get("quiz_role"))) ? String(fd.get("quiz_role")) : null;
  const { error } = await supabase.from("lessons").update(upd).eq("id", lessonId);
  if (error) throw new Error(error.message);
  revalidatePath(`/trainer/courses/${courseId}`);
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
  const { count } = await supabase.from("quiz_questions").select("id", { count: "exact", head: true }).eq("lesson_id", lessonId);
  let pos = count ?? 0;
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
    if (error) redirect(`/trainer/courses/${courseId}?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath(`/trainer/courses/${courseId}`);
  redirect(`/trainer/courses/${courseId}?info=${encodeURIComponent(`დაემატა ${rows.length} კითხვა` + (bad.length ? `. გამოტოვებული სტრიქონები: ${bad.join(", ")}` : ""))}`);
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
  if (error) throw new Error(error.message);
  revalidatePath(`/trainer/courses/${courseId}`);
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
