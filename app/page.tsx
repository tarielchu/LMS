import { getMe } from "@/lib/supabase/server";
import Home from "./Home";
import Landing from "./Landing";

export default async function Page() {
  const { supabase, profile } = await getMe();
  return profile ? <Home db={supabase} me={profile} /> : <Landing db={supabase} />;
}
