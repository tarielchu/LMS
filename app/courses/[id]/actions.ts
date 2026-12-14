"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

export async function enroll(courseId: string) {
  const { supabase, user } = await getMe();
  if (!user) redirect(`/login?next=/courses/${courseId}`);
  const { error } = await supabase.from("enrollments").insert({ user_id: user.id, course_id: courseId });
  if (error && error.code !== "23505") throw new Error(error.message);
  revalidatePath(`/courses/${courseId}`);
}

export async function completeLesson(lessonId: string) {
  const { supabase } = await getMe();
  const { data, error } = await supabase.rpc("complete_lesson", { p_lesson: lessonId });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return data as { passed: boolean; xp: number; certificate?: string | null };
}

export async function submitQuiz(lessonId: string, answers: number[]) {
  const { supabase } = await getMe();
  const { data, error } = await supabase.rpc("submit_quiz", { p_lesson: lessonId, p_answers: answers });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return data as { passed: boolean; xp: number; score_pct: number; correct?: number[]; certificate?: string | null };
}

// Registers the learner on the testing platform (same database) and returns their login code.
export async function startExam(lessonId: string) {
  const { supabase } = await getMe();
  const { data, error } = await supabase.rpc("start_exam", { p_lesson: lessonId });
  if (error || !data) return { error: "გამოცდის კოდი ვერ შეიქმნა. სცადე მოგვიანებით." };
  return { code: data as string };
}

export async function postComment(courseId: string, fd: FormData) {
  const { supabase, user } = await getMe();
  if (!user) redirect(`/login?next=/courses/${courseId}`);
  const body = String(fd.get("body") ?? "").trim();
  if (body) {
    const row: Record<string, unknown> = { course_id: courseId, user_id: user.id, body, parent_id: (fd.get("parent") as string) || null };
    if (fd.get("private") === "on") row.is_private = true;
    const { error } = await supabase.from("course_comments").insert(row);
    if (error && row.is_private) { delete row.is_private; await supabase.from("course_comments").insert(row); }
  }
  revalidatePath(`/courses/${courseId}`);
}

export async function deleteComment(courseId: string, commentId: string) {
  const { supabase } = await getMe();
  await supabase.from("course_comments").delete().eq("id", commentId);
  revalidatePath(`/courses/${courseId}`);
}

export async function saveReview(courseId: string, fd: FormData) {
  const { supabase, user } = await getMe();
  if (!user) redirect(`/login?next=/courses/${courseId}`);
  const rating = Number(fd.get("rating"));
  const tr = Number(fd.get("trainer_rating"));
  if (rating >= 1 && rating <= 5) {
    await supabase.from("course_reviews").upsert({
      course_id: courseId, user_id: user.id, rating, trainer_rating: tr >= 1 && tr <= 5 ? tr : null,
      comment: String(fd.get("comment") ?? "").trim().slice(0, 2000),
    });
  }
  revalidatePath(`/courses/${courseId}`);
}

export async function saveNote(lessonId: string, body: string) {
  const { supabase, user } = await getMe();
  if (!user) return { error: "შედი სისტემაში" };
  const { error } = await supabase.from("lesson_notes").upsert({ user_id: user.id, lesson_id: lessonId, body: body.slice(0, 20000), updated_at: new Date().toISOString() });
  return error ? { error: error.message } : { ok: true };
}
