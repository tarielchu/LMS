import { erpSignin } from "./core.ts";

// the caller is known by the key in x-lms-key, so the function is deployed without the JWT check (verify_jwt = false)
Deno.serve((req: Request) => erpSignin(req, {
  url: Deno.env.get("SUPABASE_URL")!,
  service: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  erp: "https://emofa.ge",
}));
