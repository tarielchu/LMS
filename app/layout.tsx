import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { level } from "@/lib/format";
import Nav from "@/components/Nav";
import ThemePicker, { themeInit } from "@/components/ThemePicker";
import PwaRegister from "@/components/PwaRegister";
import { signOut } from "./login/actions";
import "./globals.css";

export const metadata: Metadata = {
  title: "Emofa LMS",
  description: "ონლაინ სწავლების პლატფორმა",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Emofa LMS", statusBarStyle: "black-translucent" },
};

export const viewport = { themeColor: "#141f3d", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getMe();
  const isTrainer = profile?.role === "trainer" || profile?.role === "admin";
  const links: [string, string][] = [["/", "კატალოგი"]];
  if (profile) links.push(["/plan", "ჩემი გეგმა"]);
  links.push(["/calendar", "კალენდარი"], ["/library", "ბიბლიოთეკა"]);
  links.push(["/leaderboard", "ლიდერბორდი"]);
  if (isTrainer) links.push(["/trainer", "ტრენერი"]);
  if (profile?.role === "admin") links.push(["/admin", "ადმინი"]);
  return (
    <html lang="ka" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Georgian:wght@400;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <header className="top">
          <div className="wrap">
            <Link href="/" className="logo">
              <svg width="32" height="32" viewBox="0 0 34 34" aria-hidden>
                <rect width="34" height="34" rx="9" fill="var(--blue)" />
                <path d="M8 12h18M8 17h12M8 22h16" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
                <circle cx="26" cy="22" r="4" fill="var(--acc)" />
              </svg>
              Emofa LMS
            </Link>
            <Nav links={links} />
            <div className="row" style={{ marginInlineStart: "auto" }}>
              <ThemePicker />
              {profile ? (
                <>
                  <span className="xp">დონე {level(profile.xp)} · {profile.xp} XP</span>
                  <details className="hd-menu">
                    <summary className="av" title={profile.full_name} aria-label="ანგარიში">
                      {(profile.full_name || "?").slice(0, 1)}
                    </summary>
                    <div className="pop">
                      <div style={{ padding: "4px 12px 8px" }}>
                        <b>{profile.full_name || "მომხმარებელი"}</b>
                        <div className="small muted">{profile.email}</div>
                      </div>
                      <hr />
                      <Link href="/profile">ჩემი პროფილი</Link>
                      <Link href="/plan">ჩემი გეგმა</Link>
                      {isTrainer && <Link href="/trainer">ტრენერის სივრცე</Link>}
                      {profile.role === "admin" && <Link href="/admin">ადმინისტრირება</Link>}
                      <hr />
                      <form action={signOut}><button className="item">გასვლა</button></form>
                    </div>
                  </details>
                </>
              ) : (
                <Link href="/login" className="btn acc">შესვლა</Link>
              )}
            </div>
          </div>
        </header>
        <main>{children}</main>
        <PwaRegister user={profile?.id ?? null} />
        <footer>
          <div className="wrap row" style={{ justifyContent: "space-between" }}>
            <span>© {new Date().getFullYear()} Emofa LMS · ფინანსთა სამინისტროს აკადემია</span>
            <span className="row"><Link href="/">კატალოგი</Link><Link href="/leaderboard">ლიდერბორდი</Link></span>
          </div>
        </footer>
      </body>
    </html>
  );
}
