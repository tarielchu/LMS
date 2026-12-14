import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ERP_COOKIE, erpReady, erpSite, safePath } from "@/lib/erp";

// Sign-in with the ERP account, first step: a secret stays in this browser, its print goes to the ERP
export async function GET(request: NextRequest) {
  const { searchParams, origin, protocol } = request.nextUrl;
  if (!erpReady()) return NextResponse.redirect(`${origin}/login`);
  const verifier = randomBytes(32).toString("base64url");
  const to = `${erpSite()}/lms-signin?c=${createHash("sha256").update(verifier).digest("base64url")}`;
  const res = NextResponse.redirect(to);
  res.headers.set("cache-control", "no-store");
  res.cookies.set(ERP_COOKIE, `${verifier}.${encodeURIComponent(safePath(searchParams.get("next")))}`, {
    httpOnly: true, sameSite: "lax", secure: protocol === "https:", path: "/auth/erp", maxAge: 900,
  });
  return res;
}
