// The one-way link to the academy's ERP: reads its list of marked trainings and hands it to the database (erp_sync).
// Used by the admin's page and by the hourly run (netlify/functions/erp-sync.mts), so nothing here may need Next.js.

export type ErpResult = { trainings: number; new: number; closed: number; matched: number; people: number; waiting: number };
type Rpc = (args: { p_feed: unknown; p_key?: string }) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export const erpReady = () => !!process.env.ERP_FEED_URL && !!process.env.ERP_FEED_KEY;

export async function syncErp(rpc: Rpc, withKey = false): Promise<{ result?: ErpResult; error?: string }> {
  const url = process.env.ERP_FEED_URL, key = process.env.ERP_FEED_KEY;
  if (!url || !key) return { error: "ERP-ის მისამართი და გასაღები ჯერ არ არის ჩაწერილი." };
  let feed: unknown;
  try {
    const r = await fetch(url, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000), body: "{}",
      headers: { "content-type": "application/json", "x-lms-key": key, ...(process.env.ERP_FEED_APIKEY && { apikey: process.env.ERP_FEED_APIKEY }) },
    });
    if (!r.ok) {
      console.error("ERP:", r.status, (await r.text()).slice(0, 300));
      return { error: r.status < 500 ? "ERP-მა სია არ მოგვცა: შეამოწმე მისამართი და გასაღები." : "ERP ახლა არ პასუხობს. სცადე მოგვიანებით." };
    }
    feed = await r.json();
  } catch (e) {
    console.error("ERP:", e);
    return { error: "ERP-თან დაკავშირება ვერ მოხერხდა. სცადე მოგვიანებით." };
  }
  const { data, error } = await rpc({ p_feed: feed, ...(withKey && { p_key: key }) });
  if (error) { console.error("erp_sync:", error.message); return { error: `მიღებული სია ვერ ჩაიწერა: ${error.message}` }; }
  return { result: data as ErpResult };
}
