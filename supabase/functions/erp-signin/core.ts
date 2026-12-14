// Sign-in with the academy's ERP account. The LMS's server hands over a one-time code that the ERP gave to a signed-in person;
// here it is exchanged at the ERP for "who is it", the same person's account is found or made in this project, and a one-time
// sign-in token goes back. This runs inside Supabase, because only here is the service key known. The ERP password is never seen.
// Plain fetch only, so that the local programs (local-stack) can run the same file.

export type Env = { url: string; service: string; erp: string };
type Who = { id: string; email: string; name: string };
type Found = { id: string; email: string; confirmed: boolean; linked: boolean };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const secret = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("") + "Aa1!";

export async function erpSignin(req: Request, env: Env): Promise<Response> {
  if (req.method !== "POST") return json(405, { error: "method" });
  const key = req.headers.get("x-lms-key") ?? "";
  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  const code = String(b.code ?? ""), verifier = String(b.verifier ?? "");
  if (!/^[0-9a-f]{64}$/.test(code) || !/^[A-Za-z0-9_-]{43}$/.test(verifier)) return json(400, { error: "request" });

  const call = async (path: string, body: unknown, method = "POST") => {
    const r = await fetch(env.url + path, { method, body: JSON.stringify(body), headers: { "content-type": "application/json", apikey: env.service, authorization: `Bearer ${env.service}` } });
    const t = await r.text();
    return { ok: r.ok, status: r.status, data: t ? JSON.parse(t) : null };
  };
  const must = async (path: string, body: unknown, method?: string) => {
    const r = await call(path, body, method);
    if (!r.ok) throw new Error(`${path}: ${r.status} ${r.data?.message ?? r.data?.msg ?? ""}`);
    return r.data;
  };
  try {
    if ((await must("/rest/v1/rpc/erp_key_ok", { p_key: key })) !== true) return json(403, { error: "key" });

    // who is it: asked at the ERP itself, whose address is fixed, so the key alone opens nobody's account
    const apikey = req.headers.get("x-erp-apikey");
    const r = await fetch(`${env.erp}/rest/v1/rpc/erp_lms_ticket_use`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000), body: JSON.stringify({ p_code: code, p_verifier: verifier }),
      headers: { "content-type": "application/json", "x-lms-key": key, ...(apikey ? { apikey } : {}) },
    });
    if (!r.ok) { console.error("ERP:", r.status, (await r.text()).slice(0, 200)); return json(502, { error: "erp" }); }
    const who = await r.json() as Who | null;
    if (!who) return json(401, { error: "code" });

    const find = () => must("/rest/v1/rpc/erp_account_find", { p_erp: who.id, p_email: who.email }) as Promise<Found | null>;
    let u = await find();
    const unproved = !!u && !u.confirmed;
    if (!u) {
      const made = await call("/auth/v1/admin/users", { email: who.email, password: secret(), email_confirm: true, user_metadata: { full_name: who.name } });
      u = await find(); // also when two tabs came at once and the other one made it
      if (!u) throw new Error(`user was not made: ${made.status} ${made.data?.msg ?? ""}`);
    } else if (unproved) {
      // somebody registered with this address and never proved it is theirs: their password must not stay
      await must(`/auth/v1/admin/users/${u.id}`, { password: secret(), email_confirm: true }, "PUT");
    }
    await must("/rest/v1/rpc/erp_account_link", { p_erp: who.id, p_user: u.id, p_name: who.name, p_unproved: unproved });
    const link = await must("/auth/v1/admin/generate_link", { type: "magiclink", email: u.email });
    const token = link?.hashed_token ?? link?.properties?.hashed_token;
    if (!token) throw new Error("no sign-in token");
    return json(200, { token_hash: token });
  } catch (e) {
    console.error("erp-signin:", e instanceof Error ? e.message : e);
    return json(500, { error: "failed" });
  }
}
