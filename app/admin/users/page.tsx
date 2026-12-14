import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import AutoSubmitSelect from "@/components/AutoSubmitSelect";
import { createUser, setName, setRole } from "../actions";
import SubmitButton from "@/components/SubmitButton";

const ROLES = [["learner", "მსმენელი"], ["trainer", "ტრენერი"], ["admin", "ადმინისტრატორი"]] as const;
const PAGE = 50;

type U = { id: string; full_name: string; email: string | null; role: string; xp: number; created_at: string; enrollments: { count: number }[] };

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; page?: string; error?: string; created?: string }> }) {
  const { q = "", role = "", page = "1", error, created } = await searchParams;
  const { supabase, profile } = await getMe();
  const p = Math.max(1, Number(page) || 1);
  let query = supabase
    .from("profiles")
    .select("id, full_name, email, role, xp, created_at, enrollments(count)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((p - 1) * PAGE, p * PAGE - 1);
  if (q) query = query.or(`full_name.ilike.%${q.replace(/[%,()]/g, "")}%,email.ilike.%${q.replace(/[%,()]/g, "")}%`);
  if (role) query = query.eq("role", role);
  const { data: users, count } = await query.returns<U[]>();
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const qs = (n: number) => `/admin/users?${new URLSearchParams({ q, role, page: String(n) })}`;
  const backUrl = qs(p);

  return (
    <div style={{ display: "grid", gap: 24 }}>
    <details className="pane" open={!!error && !users?.length ? true : undefined}>
      <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 18 }}>+ ახალი მომხმარებლის დამატება</summary>
      <form action={createUser} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: "0 14px", marginTop: 6 }}>
        <div><label htmlFor="nu_name">სახელი და გვარი</label><input id="nu_name" name="full_name" required /></div>
        <div><label htmlFor="nu_email">ელ. ფოსტა</label><input id="nu_email" name="email" type="email" required autoComplete="off" /></div>
        <div><label htmlFor="nu_pw">პაროლი (მინ. 8)</label><input id="nu_pw" name="password" type="text" minLength={8} required autoComplete="new-password" /></div>
        <div><label htmlFor="nu_role">როლი</label>
          <select id="nu_role" name="role" defaultValue="learner">{ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        <div style={{ alignSelf: "end", marginTop: 12 }}><SubmitButton className="acc">შექმნა</SubmitButton></div>
      </form>
      <p className="small muted" style={{ marginBottom: 0 }}>ანგარიში მაშინვე აქტიურია, ელფოსტის დადასტურება არ სჭირდება. პაროლი თავად გადაეცი მომხმარებელს.</p>
    </details>
    <div className="pane">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0 }}>მომხმარებლები <span className="muted small">({count ?? 0})</span></h2>
        <form className="row">
          <input name="q" defaultValue={q} placeholder="სახელი ან ელ. ფოსტა" aria-label="ძიება" style={{ width: 240 }} />
          <select name="role" defaultValue={role} aria-label="როლი" style={{ width: 170 }}>
            <option value="">ყველა როლი</option>
            {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button>ძიება</button>
        </form>
      </div>
      {error && <div className="notice bad">{error}</div>}
      {created && <div className="notice ok">ანგარიში შეიქმნა: {created}</div>}
      <div className="scroll" style={{ marginTop: 12 }}>
        <table>
          <thead><tr><th>სახელი</th><th>ელ. ფოსტა</th><th>როლი</th><th>XP</th><th>კურსი</th><th>რეგისტრაცია</th></tr></thead>
          <tbody>
            {users?.map((u) => (
              <tr key={u.id}>
                <td><b>{u.full_name || "—"}</b>{u.id === profile?.id && <span className="small muted"> (შენ)</span>}
                  <details className="small"><summary style={{ cursor: "pointer", color: "var(--blue)" }}>სახელის შესწორება</summary>
                    <form action={setName} style={{ minWidth: 220, marginTop: 6 }}>
                      <input type="hidden" name="user" value={u.id} />
                      <input type="hidden" name="back" value={backUrl} />
                      <input name="full_name" defaultValue={u.full_name} required minLength={2} aria-label="სახელი და გვარი" />
                      <span className="muted" style={{ display: "block", margin: "4px 0" }}>შეიცვლება უკვე გაცემულ სერტიფიკატებზეც.</span>
                      <SubmitButton className="sm">შენახვა</SubmitButton>
                    </form>
                  </details>
                </td>
                <td className="small">{u.email}</td>
                <td>
                  <form action={setRole}>
                    <input type="hidden" name="user" value={u.id} />
                    <input type="hidden" name="back" value={backUrl} />
                    <AutoSubmitSelect name="role" defaultValue={u.role} aria-label={`${u.full_name} როლი`} disabled={u.id === profile?.id}>
                      {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </AutoSubmitSelect>
                  </form>
                </td>
                <td>{u.xp}</td>
                <td>{u.enrollments[0]?.count ?? 0}</td>
                <td className="small">{fmtDate(u.created_at)}</td>
              </tr>
            ))}
            {!users?.length && <tr><td colSpan={6} className="muted">ვერაფერი მოიძებნა.</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="row" style={{ marginTop: 14 }}>
          {p > 1 && <Link className="btn ghost sm" href={qs(p - 1)}>← წინა</Link>}
          <span className="small muted">{p} / {pages}</span>
          {p < pages && <Link className="btn ghost sm" href={qs(p + 1)}>შემდეგი →</Link>}
        </div>
      )}
    </div>
    </div>
  );
}
