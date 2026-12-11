import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { level } from "@/lib/format";
import "./globals.css";

export const metadata: Metadata = {
  title: "Emofa LMS",
  description: "ონლაინ სწავლების პლატფორმა",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getMe();
  const isTrainer = profile?.role === "trainer" || profile?.role === "admin";
  return (
    <html lang="ka">
      <head>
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
                <rect width="34" height="34" rx="9" fill="#1565c0" />
                <path d="M8 12h18M8 17h12M8 22h16" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
                <circle cx="26" cy="22" r="4" fill="#ff5a2e" />
              </svg>
              Emofa LMS
            </Link>
            <nav>
              <Link href="/">კატალოგი</Link>
              {profile && <Link href="/profile">ჩემი პროფილი</Link>}
              {isTrainer && <Link href="/trainer">ტრენერის სივრცე</Link>}
              <Link href="/leaderboard">ლიდერბორდი</Link>
            </nav>
            {profile ? (
              <div className="row">
                <span className="xp">
                  დონე {level(profile.xp)} · {profile.xp} XP
                </span>
                <Link href="/profile" className="av" title={profile.full_name}>
                  {(profile.full_name || "?").slice(0, 1)}
                </Link>
              </div>
            ) : (
              <Link href="/login" className="btn acc">
                შესვლა / რეგისტრაცია
              </Link>
            )}
          </div>
        </header>
        <main>{children}</main>
        <footer>
          <div className="wrap">Emofa LMS</div>
        </footer>
      </body>
    </html>
  );
}
