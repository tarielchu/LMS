"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safePath } from "@/lib/erp";
import { LINK_KINDS } from "./kinds";

// The button of /auth/confirm: the letter's one-time token signs the person in, in whatever browser the letter was opened.
export async function confirmLink(formData: FormData) {
  const type = String(formData.get("type") ?? "");
  const kind = LINK_KINDS[type];
  if (!kind) redirect("/login");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: String(formData.get("token_hash") ?? ""), type: kind.otp });
  if (error) {
    console.error("confirm:", type, error.message);
    redirect(`/login?${new URLSearchParams({ ...(type === "recovery" && { mode: "forgot" }), error: kind.expired })}`);
  }
  redirect(kind.then ?? safePath(formData.get("next")));
}
