import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ERP_COOKIE, erpReady, safePath } from "@/lib/erp";

// Second step: the ERP sent the person back with a one-time code. The function erp-signin turns it into a sign-in here.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const [verifier, next = ""] = (request.cookies.get(ERP_COOKIE)?.value ?? "").split(".");
  const end = (path: string) => {
    const res = NextResponse.redirect(`${origin}${path}`);
    res.headers.set("cache-control", "no-store");
    res.cookies.set(ERP_COOKIE, "", { path: "/auth/erp", maxAge: 0 });
    return res;
  };
  const fail = (text: string) => end(`/login?error=${encodeURIComponent(text)}`);
  const code = searchParams.get("code") ?? "";
  if (!erpReady() || !code || !verifier) return fail("ERP-ით შესვლა შეწყდა. სცადეთ თავიდან.");
  let token = "";
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/erp-signin`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000), body: JSON.stringify({ code, verifier }),
      headers: {
        "content-type": "application/json", apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, "x-lms-key": process.env.ERP_FEED_KEY!,
        ...(process.env.ERP_FEED_APIKEY && { "x-erp-apikey": process.env.ERP_FEED_APIKEY }),
      },
    });
    if (r.status === 401) return fail("კოდს ვადა გაუვიდა. სცადეთ თავიდან.");
    if (!r.ok) { console.error("erp-signin:", r.status, (await r.text()).slice(0, 200)); return fail("ERP-ით შესვლა ახლა ვერ ხერხდება. სცადეთ ცოტა ხანში."); }
    token = (await r.json()).token_hash;
  } catch (e) {
    console.error("erp-signin:", e);
    return fail("ERP-ით შესვლა ახლა ვერ ხერხდება. სცადეთ ცოტა ხანში.");
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: "magiclink" });
  if (error) { console.error("erp-signin:", error.message); return fail("შესვლა ვერ მოხერხდა. სცადეთ თავიდან."); }
  return end(safePath(decodeURIComponent(next)));
}
