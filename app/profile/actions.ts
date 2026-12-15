"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

export async function saveMyName(fd: FormData) {
  const { supabase, user } = await getMe();
  if (!user) redirect("/login?next=/profile");
  const name = String(fd.get("full_name") ?? "").trim().replace(/\s+/g, " ").slice(0, 150);
  if (name.length < 2) redirect(`/profile?error=${encodeURIComponent("ჩაწერეთ სახელი და გვარი")}`);
  const { error } = await supabase.from("profiles").update({ full_name: name }).eq("id", user.id);
  revalidatePath("/", "layout");
  redirect(error ? `/profile?error=${encodeURIComponent("ვერ შეინახა. სცადეთ თავიდან.")}` : `/profile?info=${encodeURIComponent("სახელი შენახულია")}`);
}
