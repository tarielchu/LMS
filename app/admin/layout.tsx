import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import AdminTabs from "./AdminTabs";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getMe();
  if (profile?.role !== "admin") redirect("/");
  return (
    <section className="band">
      <div className="wrap">
        <h1 style={{ margin: 0 }}>ადმინისტრირება</h1>
        <AdminTabs />
        {children}
      </div>
    </section>
  );
}
