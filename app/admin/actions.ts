"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { syncErp } from "@/lib/erp";
import { dbError } from "@/lib/format";

async function admin() {
  const me = await getMe();
  if (me.profile?.role !== "admin") redirect("/");
  return me;
}
const back = (path: string, err?: string | null) => {
  revalidatePath(path);
  redirect(err ? `${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(dbError(err))}` : path);
};

export async function syncFromErp() {
  const { supabase } = await admin();
  const { error } = await syncErp((fn, args) => supabase.rpc(fn, args));
  back(error ? "/admin/erp" : "/admin/erp?ok=1", error);
}

export async function hideErpCourse(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.rpc("admin_hide_erp_course", { p_id: Number(fd.get("id")), p_hidden: fd.get("hidden") === "1" });
  revalidatePath("/catalog");
  back(fd.get("list") === "off" ? "/admin/erp?list=off" : "/admin/erp", error?.message);
}

export async function setRole(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.rpc("admin_set_role", { p_user: String(fd.get("user")), p_role: String(fd.get("role")) });
  back(String(fd.get("back") || "/admin/users"), error?.message);
}

export async function setName(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.rpc("admin_set_name", { p_user: String(fd.get("user")), p_name: String(fd.get("full_name") ?? "") });
  back(String(fd.get("back") || "/admin/users"), error?.message);
}

export async function setPublished(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.from("courses").update({ published: fd.get("published") === "1" }).eq("id", String(fd.get("course")));
  back("/admin/courses", error?.message);
}

export async function setTrainer(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.from("courses").update({ trainer_id: String(fd.get("trainer")) }).eq("id", String(fd.get("course")));
  back("/admin/courses", error?.message);
}

export async function deleteCourse(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.from("courses").delete().eq("id", String(fd.get("course")));
  back("/admin/courses", error?.message);
}

export async function addCategory(fd: FormData) {
  const { supabase } = await admin();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) back("/admin/categories", "სახელი ცარიელია");
  const { error } = await supabase.from("categories").insert({ name });
  back("/admin/categories", error ? (error.code === "23505" ? "ასეთი კატეგორია უკვე არსებობს" : error.message) : null);
}

export async function renameCategory(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.from("categories").update({ name: String(fd.get("name")).trim() }).eq("id", Number(fd.get("id")));
  back("/admin/categories", error?.message);
}

export async function deleteCategory(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.from("categories").delete().eq("id", Number(fd.get("id")));
  back("/admin/categories", error ? (error.code === "23503" ? "ამ კატეგორიაში კურსებია. ჯერ კურსები გადაიტანეთ." : error.message) : null);
}

export async function createUser(fd: FormData) {
  const { supabase } = await admin();
  const { error } = await supabase.rpc("admin_create_user", {
    p_email: String(fd.get("email") ?? ""),
    p_password: String(fd.get("password") ?? ""),
    p_full_name: String(fd.get("full_name") ?? ""),
    p_role: String(fd.get("role") ?? "learner"),
  });
  revalidatePath("/admin/users");
  redirect(error ? `/admin/users?error=${encodeURIComponent(error.message)}` : `/admin/users?created=${encodeURIComponent(String(fd.get("email")))}`);
}
