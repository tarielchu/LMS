"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

const safeNext = (n: FormDataEntryValue | null) => {
  const s = String(n ?? "/");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
};

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
  });
  if (error) redirect(`/login?error=${encodeURIComponent("ელ. ფოსტა ან პაროლი არასწორია")}`);
  redirect(safeNext(formData.get("next")));
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin") ?? "";
  const { error } = await supabase.auth.signUp({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
    options: {
      data: { full_name: String(formData.get("full_name")).trim() },
      emailRedirectTo: `${origin}/auth/callback`,
    },
  });
  if (error) redirect(`/login?mode=register&error=${encodeURIComponent(error.message)}`);
  redirect(`/login?info=${encodeURIComponent("დაადასტურე ელ. ფოსტა: გამოგიგზავნეთ ბმული.")}`);
}

export async function signInWithGoogle(formData: FormData) {
  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext(formData.get("next")))}` },
  });
  if (error || !data.url) redirect(`/login?error=${encodeURIComponent("Google-ით შესვლა ვერ მოხერხდა")}`);
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function requestReset(formData: FormData) {
  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin") ?? "";
  await supabase.auth.resetPasswordForEmail(String(formData.get("email")).trim(), {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  // same answer whether or not the address exists
  redirect(`/login?info=${encodeURIComponent("თუ ეს ელ. ფოსტა რეგისტრირებულია, პაროლის აღდგენის ბმული გამოგიგზავნეთ.")}`);
}

export async function updatePassword(formData: FormData) {
  const supabase = await createClient();
  const password = String(formData.get("password"));
  if (password.length < 8) redirect(`/reset-password?error=${encodeURIComponent("პაროლი მინიმუმ 8 სიმბოლო უნდა იყოს")}`);
  if (password !== String(formData.get("password2"))) redirect(`/reset-password?error=${encodeURIComponent("პაროლები არ ემთხვევა")}`);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect(`/reset-password?error=${encodeURIComponent(error.message)}`);
  redirect("/profile");
}
