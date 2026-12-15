import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ERP_COOKIE, erpReady, safePath, testingSite } from "@/lib/erp";

// Second step: the ERP sent the person back with a one-time code. The function erp-signin turns it into a sign-in here.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const [verifier = "", kind = "", ...rest] = (request.cookies.get(ERP_COOKIE)?.value ?? "").split(".");
  // for the testing site (kind t) the rest is its tab's state; a cookie of the older form, verifier.next, is for this site
  const testing = kind === "t", next = kind === "l" || testing ? rest.join(".") : [kind, ...rest].join(".");
  const go = (to: string) => {
    const res = NextResponse.redirect(to);
    res.headers.set("cache-control", "no-store");
    res.cookies.set(ERP_COOKIE, "", { path: "/auth/erp", maxAge: 0 });
    return res;
  };
  const end = (path: string) => go(`${origin}${path}`);
  // to the testing site after the # only, so that the token is not sent to any server or written in its logs
  const back = (p: Record<string, string>) => go(`${testingSite()}/#${new URLSearchParams({ ...p, state: next })}`);
  const fail = (text: string, reason = "stopped") => testing ? back({ erp_error: reason }) : end(`/login?error=${encodeURIComponent(text)}`);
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
    if (r.status === 401) return fail("კოდს ვადა გაუვიდა. სცადეთ თავიდან.", "expired");
    if (!r.ok) { console.error("erp-signin:", r.status, (await r.text()).slice(0, 200)); return fail("ERP-ით შესვლა ახლა ვერ ხერხდება. სცადეთ ცოტა ხანში.", "busy"); }
    token = (await r.json()).token_hash;
  } catch (e) {
    console.error("erp-signin:", e);
    return fail("ERP-ით შესვლა ახლა ვერ ხერხდება. სცადეთ ცოტა ხანში.", "busy");
  }
  // the testing site signs in by itself, in its own browser tab: the token is spent there, not here
  if (testing) return back({ erp: token });
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: "magiclink" });
  if (error) { console.error("erp-signin:", error.message); return fail("შესვლა ვერ მოხერხდა. სცადეთ თავიდან."); }
  return end(safePath(decodeURIComponent(next)));
}
