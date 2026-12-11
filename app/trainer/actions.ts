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
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/trainer/courses/${courseId}`);
}

export async function uploadMaterials(courseId: string, fd: FormData) {
  const { supabase, profile } = await trainer();
  for (const f of fd.getAll("files")) {
    if (!(f instanceof File) || !f.size) continue;
    const path = `${courseId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await supabase.storage.from("materials").upload(path, f, { contentType: f.type });
    if (error) throw new Error(error.message);
    await supabase.from("materials").insert({ course_id: courseId, name: f.name, storage_path: path, size_bytes: f.size, uploaded_by: profile!.id });
  }
  revalidatePath(`/trainer/courses/${courseId}`);
}
