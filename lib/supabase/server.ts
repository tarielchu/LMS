import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { dayOf } from "@/lib/format";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // called from a Server Component: the middleware refreshes the session instead
          }
        },
      },
    },
  );
}

// asked by the layout and by the page: once for one request
export const getMe = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, xp, streak_days, last_active_on")
    .eq("id", user.id)
    .single();
  // the stored streak is counted again only at the next lesson: after a missed day it is already over
  const yesterday = dayOf(new Date(Date.now() - 864e5).toISOString());
  if (profile && (profile.last_active_on ?? "") < yesterday) profile.streak_days = 0;
  return { supabase, user, profile };
});
