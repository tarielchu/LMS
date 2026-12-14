import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

// „ჩემი გეგმა“ is the home page now; the installed app and old links still open this address
export default async function Plan() {
  const { profile } = await getMe();
  redirect(profile ? "/" : "/login?next=/");
}
