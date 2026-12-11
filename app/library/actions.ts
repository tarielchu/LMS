"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

async function staff() {
  const me = await getMe();
  if (!me.profile || !["trainer", "admin"].includes(me.profile.role)) redirect("/library");
  return me;
}

export async function addLink(fd: FormData) {
  const { supabase } = await staff();
  const url = String(fd.get("url") ?? "").trim();
  const { error } = await supabase.from("library_items").insert({
    title: String(fd.get("title") ?? "").trim(), description: String(fd.get("description") ?? "").trim(),
    category: String(fd.get("category") ?? "").trim() || "სხვა", url: /^https?:\/\//.test(url) ? url : null,
  });
  revalidatePath("/library");
  redirect(error ? `/library?error=${encodeURIComponent(error.message)}` : "/library");
}

export async function addFile(meta: { title: string; category: string; description: string }, f: { name: string; path: string; size: number }) {
  const { supabase } = await staff();
  const { error } = await supabase.from("library_items").insert({
    title: meta.title || f.name, description: meta.description, category: meta.category || "სხვა", storage_path: f.path, size_bytes: f.size,
  });
  revalidatePath("/library");
  return error ? { error: error.message } : { ok: true };
}

export async function removeItem(id: string) {
  const { supabase } = await staff();
  const { data } = await supabase.from("library_items").select("storage_path").eq("id", id).single();
  await supabase.from("library_items").delete().eq("id", id);
  if (data?.storage_path) await supabase.storage.from("library").remove([data.storage_path]);
  revalidatePath("/library");
}
