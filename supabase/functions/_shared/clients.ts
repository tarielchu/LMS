import { createClient } from "npm:@supabase/supabase-js@2.120.0";

// LMS project, with the service role (bypasses RLS; server-side only)
export const lms = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

// The testing platform's own Supabase project
export const testing = () =>
  createClient(Deno.env.get("TESTING_SUPABASE_URL")!, Deno.env.get("TESTING_SERVICE_ROLE_KEY")!);

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
