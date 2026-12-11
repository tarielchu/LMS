"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export default function Nav({ links }: { links: [string, string][] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
    // close any open header popover after navigation
    document.querySelectorAll("details.hd-menu[open]").forEach((d) => d.removeAttribute("open"));
  }, [path]);
  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <button type="button" className="icon-btn burger" aria-label="მენიუ" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      <nav className={`main ${open ? "open" : ""}`}>
        {links.map(([href, label]) => (
          <Link key={href} href={href} className={on(href) ? "on" : ""} aria-current={on(href) ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
    </>
  );
}
