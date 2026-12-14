"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import Icon, { type IconName } from "./Icon";

export type NavItem = [href: string, label: string, icon: IconName];

// an online course belongs to the catalogue, whichever address it has
const isOn = (path: string, href: string) =>
  href === "/" ? path === "/" : path.startsWith(href) || (href === "/catalog" && (path.startsWith("/courses") || path.startsWith("/trainers")));

export default function Nav({ links }: { links: NavItem[] }) {
  const path = usePathname();
  useEffect(() => {
    // close any open header popover after navigation
    document.querySelectorAll("details.hd-menu[open]").forEach((d) => d.removeAttribute("open"));
  }, [path]);
  useEffect(() => {
    // …and after a click elsewhere or Escape
    const away = (e: MouseEvent) => document.querySelectorAll("details.hd-menu[open]").forEach((d) => { if (!d.contains(e.target as Node)) d.removeAttribute("open"); });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") document.querySelectorAll("details.hd-menu[open]").forEach((d) => d.removeAttribute("open")); };
    document.addEventListener("click", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", away); document.removeEventListener("keydown", esc); };
  }, []);
  return (
    <nav className="main" aria-label="მთავარი მენიუ">
      {links.map(([href, label]) => (
        <Link key={href} href={href} className={isOn(path, href) ? "on" : ""} aria-current={isOn(path, href) ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}

export function TabBar({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="მენიუ">
      {items.map(([href, label, icon]) => (
        <Link key={href} href={href} className={isOn(path, href) ? "on" : ""} aria-current={isOn(path, href) ? "page" : undefined}>
          <Icon n={icon} size={22} />{label}
        </Link>
      ))}
    </nav>
  );
}
