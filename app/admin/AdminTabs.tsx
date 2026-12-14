"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS: [string, string][] = [
  ["/admin", "მიმოხილვა"],
  ["/admin/users", "მომხმარებლები"],
  ["/admin/courses", "კურსები"],
  ["/admin/categories", "კატეგორიები"],
  ["/admin/erp", "ERP"],
];

export default function AdminTabs() {
  const p = usePathname();
  return (
    <nav className="tabs" aria-label="ადმინისტრირება">
      {TABS.map(([href, label]) => {
        const on = href === "/admin" ? p === href : p.startsWith(href);
        return <Link key={href} href={href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{label}</Link>;
      })}
    </nav>
  );
}
