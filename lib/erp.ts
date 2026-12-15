// The one-way link to the academy's ERP: reads its list of marked trainings and its course catalogue and hands them to the
// database (erp_sync, erp_catalog_sync). Used by the admin's page and by the hourly run (netlify/functions/erp-sync.mts), so
// nothing here may need Next.js. Signing in with the ERP account: app/auth/erp and supabase/functions/erp-signin.

export type ErpResult = { trainings: number; new: number; closed: number; matched: number; people: number; waiting: number; courses?: number; gone?: number; trainers?: number; new_trainers?: number; staff?: number; shut?: number; ended?: number };
type Fn = "erp_sync" | "erp_catalog_sync";
type Rpc = (fn: Fn, args: { p_feed: unknown; p_key?: string }) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export const erpReady = () => !!process.env.ERP_FEED_URL && !!process.env.ERP_FEED_KEY;
export const erpSite = () => process.env.ERP_SITE || new URL(process.env.ERP_FEED_URL ?? "https://emofa.ge").origin;
export const ERP_COOKIE = "erp_in";
// the testing site (test.emofa.ge) is static, so its ERP sign-in goes through here and goes back with a one-time token (its app.js, erpBack)
export const testingSite = () => (process.env.NEXT_PUBLIC_TESTING_URL || "https://test.emofa.ge").replace(/\/+$/, "");
// with a query of its own: Netlify gives an address without one the asked page's query (here the spent ERP code)
export const testingBack = (hash: string) => `${testingSite()}/?from=lms#${hash}`;
// the academy's own addresses: their owners sign in to the ERP, and its password is not this site's (the sign-in page says so)
export const erpAddress = (email: string) => /@mofacademy\.ge$/i.test(email.trim());
// an address inside this site, whatever was asked
export const safePath = (n: unknown) => { const s = String(n ?? "/"); return /^\/(?![/\\])/.test(s) ? s : "/"; };

async function read(url: string, key: string): Promise<{ feed?: Record<string, unknown>; error?: string }> {
  try {
    const r = await fetch(url, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000), body: "{}",
      headers: { "content-type": "application/json", "x-lms-key": key, ...(process.env.ERP_FEED_APIKEY && { apikey: process.env.ERP_FEED_APIKEY }) },
    });
    if (!r.ok) {
      console.error("ERP:", r.status, (await r.text()).slice(0, 300));
      return { error: r.status < 500 ? "ERP-მა სია არ მოგვცა: შეამოწმეთ მისამართი და გასაღები." : "ERP ახლა არ პასუხობს. სცადეთ მოგვიანებით." };
    }
    return { feed: await r.json() };
  } catch (e) {
    console.error("ERP:", e);
    return { error: "ERP-თან დაკავშირება ვერ მოხერხდა. სცადეთ მოგვიანებით." };
  }
}

export async function syncErp(rpc: Rpc, withKey = false): Promise<{ result?: ErpResult; error?: string }> {
  const url = process.env.ERP_FEED_URL, key = process.env.ERP_FEED_KEY;
  if (!url || !key) return { error: "ERP-ის მისამართი და გასაღები ჯერ არ არის ჩაწერილი." };
  const save = async (fn: Fn, feed: unknown): Promise<{ data?: ErpResult; error?: string }> => {
    const { data, error } = await rpc(fn, { p_feed: feed, ...(withKey && { p_key: key }) });
    if (!error) return { data: data as ErpResult };
    console.error(`${fn}:`, error.message);
    return { error: `მიღებული სია ვერ ჩაიწერა: ${error.message}` };
  };
  // the two lists do not depend on each other: if one fails, the other is still brought
  const [a, b] = await Promise.all([read(url, key), read(url.replace(/erp_lms_feed$/, "erp_lms_catalog"), key)]);
  const trainings = a.feed ? await save("erp_sync", a.feed) : { data: undefined, error: a.error };
  const catalog = b.feed ? await save("erp_catalog_sync", { ...b.feed, site: erpSite() }) : { data: undefined, error: b.error };
  const error = trainings.error ?? catalog.error;
  if (error) return { error };
  return { result: { ...trainings.data!, ...catalog.data } };
}
