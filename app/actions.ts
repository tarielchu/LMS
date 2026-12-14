"use server";

import { revalidatePath } from "next/cache";
import { getMe } from "@/lib/supabase/server";

export async function answerDaily(questionId: string, choice: number) {
  const { supabase } = await getMe();
  const { data, error } = await supabase.rpc("answer_daily", { p_question: questionId, p_choice: choice });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return data as { correct: boolean; correct_index: number; xp: number };
}
