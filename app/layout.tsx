import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { GAME, level } from "@/lib/format";
import Nav, { TabBar, type NavItem } from "@/components/Nav";
import Icon from "@/components/Icon";
import LookMenu from "@/components/Look";
import { lookInit } from "@/lib/look";
import PwaRegister from "@/components/PwaRegister";
import { signOut } from "./login/actions";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Emofa LMS", template: "%s · Emofa LMS" },
  description: "ფინანსთა სამინისტროს აკადემიის ონლაინ სწავლების პლატფორმა",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Emofa LMS", statusBarStyle: "default" },
};

export const viewport = { themeColor: "#f3dccf", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getMe();
  const isTrainer = profile?.role === "trainer" || profile?.role === "admin";
  const links: NavItem[] = [
    ...(profile ? [["/", "ჩემი ჩანაწერი", "home"] as NavItem] : []),
    ["/catalog", "კატალოგი", "compass"],
    ["/calendar", "კალენდარი", "calendar"],
    ["/library", "ბიბლიოთეკა", "library"],
    ...(GAME ? [["/leaderboard", "რეიტინგი", "rank"] as NavItem] : []),
    ...(profile ? [] : [["/verify", "სერტიფიკატის შემოწმება", "cert"] as NavItem]),
    ...(isTrainer ? [["/trainer", "ტრენერი", "teach"] as NavItem] : []),
    ...(profile?.role === "admin" ? [["/admin", "ადმინი", "gear"] as NavItem] : []),
  ];
  const tabs: NavItem[] = [
    ["/", profile ? "ჩანაწერი" : "მთავარი", "home"],
    ["/catalog", "კატალოგი", "compass"],
    ["/calendar", "კალენდარი", "calendar"],
    ["/library", "ბიბლიოთეკა", "library"],
    profile ? ["/profile", "პროფილი", "user"] : ["/login", "შესვლა", "user"],
  ];
  return (
    <html lang="ka" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: lookInit }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Georgian:wdth,wght@62.5..100,100..900&family=Noto+Sans:wdth,wght@62.5..100,100..900&family=Noto+Sans+Mono:wght@400..700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <header className="top">
          <div className="wrap">
            <Link href="/" className="logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span><img src="/emblem.png" width={42} height={42} alt="" /></span>
              <span><b>Emofa LMS</b><small>ფინანსთა სამინისტროს აკადემია</small></span>
            </Link>
            <Nav links={links} />
            <div className="hd-side">
              <LookMenu me={profile?.id ?? null} saved={user?.user_metadata?.look ?? null} />
              {profile ? (
                <>
                  {GAME && <span className="small muted">დონე {level(profile.xp)} · {profile.xp} XP</span>}
                  <details className="hd-menu">
                    <summary className="av" title={profile.full_name} aria-label="ანგარიში">
                      {(profile.full_name || "?").slice(0, 1)}
                    </summary>
                    <div className="pop">
                      <div style={{ padding: "4px 12px 8px" }}>
                        <b>{profile.full_name || "მომხმარებელი"}</b>
                        <div className="small muted" style={{ overflowWrap: "anywhere" }}>{profile.email}</div>
                      </div>
                      <hr />
                      <Link href="/profile"><Icon n="user" />ჩემი პროფილი</Link>
                      <Link href="/record"><Icon n="file" />ამონაწერი</Link>
                      {GAME && <Link href="/leaderboard"><Icon n="rank" />რეიტინგი</Link>}
                      {isTrainer && <Link href="/trainer"><Icon n="teach" />ტრენერის სივრცე</Link>}
                      {profile.role === "admin" && <Link href="/admin"><Icon n="gear" />ადმინისტრირება</Link>}
                      <hr />
                      <form action={signOut}><button className="item"><Icon n="out" />გასვლა</button></form>
                    </div>
                  </details>
                </>
              ) : (
                <Link href="/login" className="btn ghost">შესვლა</Link>
              )}
            </div>
          </div>
        </header>
        <main>{children}</main>
        <PwaRegister user={profile?.id ?? null} />
        <footer>
          <div className="wrap">
            <span>© {new Date().getFullYear()} ფინანსთა სამინისტროს აკადემია</span>
            <nav aria-label="ქვედა მენიუ">
              <Link href="/catalog">კატალოგი</Link>
              <Link href="/verify">სერტიფიკატის შემოწმება</Link>
              <a href="https://emofa.ge">ERP</a>
            </nav>
          </div>
        </footer>
        <TabBar items={tabs} />
      </body>
    </html>
  );
}
