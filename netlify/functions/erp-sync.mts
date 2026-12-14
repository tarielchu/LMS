// Every hour: brings the ERP's marked trainings and its course catalogue into the LMS (the admin's button on /admin/erp does the same at once).
import { createClient } from "@supabase/supabase-js";
import { erpReady, syncErp } from "../../lib/erp";

export default async () => {
  if (!erpReady()) return; // not connected yet
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { result, error } = await syncErp((fn, args) => db.rpc(fn, args), true);
  if (error) throw new Error(error); // shown as failed in Netlify's log
  console.log("ERP:", JSON.stringify(result));
};

export const config = { schedule: "@hourly" };
