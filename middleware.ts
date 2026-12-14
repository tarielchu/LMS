import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LINK_KINDS, linkTarget } from "@/app/auth/confirm/kinds";

// The site's first address. Once NEXT_PUBLIC_SITE_URL names another one, people are sent there: a confirmation or
// password link works only on the address it was asked from, and printed QR codes still carry this one.
const OLD_HOST = "emofa-lms.netlify.app";

function newAddress(request: NextRequest) {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site || request.headers.get("host") !== OLD_HOST) return null;
  const to = new URL(site);
  if (to.host === OLD_HOST) return null;
  to.pathname = request.nextUrl.pathname;
  to.search = request.nextUrl.search;
  return to;
}

// Refreshes the Supabase session cookie on every request and guards private pages.
export async function middleware(request: NextRequest) {
  const moved = newAddress(request);
  if (moved) return NextResponse.redirect(moved); // temporary (307): can be undone
  // a letter asked by the testing site: Supabase opens its link and takes the person back there, as before (app/auth/confirm)
  if (request.nextUrl.pathname === "/auth/confirm") {
    const q = request.nextUrl.searchParams, type = q.get("type") ?? "", token = q.get("token_hash") ?? "";
    const { elsewhere } = linkTarget(q.get("to") ?? "", request.headers.get("host") ?? "");
    if (elsewhere && LINK_KINDS[type] && token) {
      const verify = new URL(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/verify`);
      verify.search = new URLSearchParams({ token, type, redirect_to: elsewhere }).toString();
      return NextResponse.redirect(verify);
    }
  }
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data: { user } } = await supabase.auth.getUser();
  const p = request.nextUrl.pathname;
  const isPrivate = p.startsWith("/profile") || p === "/trainer" || p.startsWith("/trainer/") || p.startsWith("/admin");
  if (!user && isPrivate) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", p + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|offline.html|.*\\.(?:svg|png|jpg|webp)$).*)"],
};
