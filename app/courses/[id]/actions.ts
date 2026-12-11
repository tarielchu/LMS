"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

export async function enroll(courseId: string) {
  const { supabase, user } = await getMe();
  if (!user) redirect(`/login?next=/courses/${courseId}`);
  await supabase.from("enrollments").insert({ user_id: user.id, course_id: courseId });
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
