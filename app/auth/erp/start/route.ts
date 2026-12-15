import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ERP_COOKIE, erpReady, erpSite, safePath, testingSite } from "@/lib/erp";

// Sign-in with the ERP account, first step: a secret stays in this browser, its print goes to the ERP.
// ?site=testing&state=…: the testing site's button; the state is that tab's own secret and goes back to it unchanged.
export async function GET(request: NextRequest) {
  const { searchParams, origin, protocol } = request.nextUrl;
  const testing = searchParams.get("site") === "testing", state = searchParams.get("state") ?? "";
  if (testing && !/^[A-Za-z0-9_-]{16,64}$/.test(state)) return NextResponse.redirect(`${testingSite()}/#staff`);
  if (!erpReady()) return NextResponse.redirect(testing ? `${testingSite()}/#${new URLSearchParams({ erp_error: "off", state })}` : `${origin}/login`);
  const verifier = randomBytes(32).toString("base64url");
  const to = `${erpSite()}/lms-signin?c=${createHash("sha256").update(verifier).digest("base64url")}`;
  const res = NextResponse.redirect(to);
  res.headers.set("cache-control", "no-store");
  // verifier.l.<the LMS page to open> or verifier.t.<the testing tab's state>
  res.cookies.set(ERP_COOKIE, testing ? `${verifier}.t.${state}` : `${verifier}.l.${encodeURIComponent(safePath(searchParams.get("next")))}`, {
    httpOnly: true, sameSite: "lax", secure: protocol === "https:", path: "/auth/erp", maxAge: 900,
  });
  return res;
}
