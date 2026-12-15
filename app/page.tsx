import { getMe } from "@/lib/supabase/server";
import Home from "./Home";
import Landing from "./Landing";

export default async function Page({ searchParams }: { searchParams: Promise<{ dir?: string; show?: string }> }) {
  const { dir = "", show = "" } = await searchParams;
  const { supabase, profile } = await getMe();
  return profile ? <Home db={supabase} me={profile} show={show} /> : <Landing db={supabase} dir={dir} />;
}
