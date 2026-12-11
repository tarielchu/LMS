import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { fmtDate, fmtSize } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import LibraryUpload from "./LibraryUpload";
import { addLink, removeItem } from "./actions";

type Item = { id: string; title: string; description: string; category: string; url: string | null; storage_path: string | null; size_bytes: number | null; created_at: string };

export default async function Library({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; error?: string }> }) {
  const { q = "", cat = "", error } = await searchParams;
  const { supabase, profile } = await getMe();
  const isStaff = profile?.role === "trainer" || profile?.role === "admin";
  let query = supabase.from("library_items").select("id, title, description, category, url, storage_path, size_bytes, created_at").order("created_at", { ascending: false });
  const safe = q.replace(/[%,()]/g, "");
  if (safe) query = query.or(`title.ilike.%${safe}%,description.ilike.%${safe}%`);
  if (cat) query = query.eq("category", cat);
  const [{ data: items }, { data: all }] = await Promise.all([query.returns<Item[]>(), supabase.from("library_items").select("category")]);
  const cats = Array.from(new Set((all ?? []).map((a) => a.category))).sort();
  const href = (c: string) => `/library?${new URLSearchParams({ ...(q && { q }), ...(c && { cat: c }) })}`;
  const ext = (i: Item) => (i.storage_path?.split(".").pop() ?? "ბმული").slice(0, 4).toUpperCase();
  const link = (i: Item) => i.url ?? supabase.storage.from("library").getPublicUrl(i.storage_path!).data.publicUrl;

  return (
    <section className="band">
      <div className="wrap">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
          <div><h1 style={{ margin: 0 }}>ბიბლიოთეკა</h1><p className="muted" style={{ margin: "4px 0 0" }}>კანონმდებლობა, სახელმძღვანელოები და სასარგებლო დოკუმენტები ერთ ადგილას.</p></div>
          <form className="search" role="search">
            {cat && <input type="hidden" name="cat" value={cat} />}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input name="q" defaultValue={q} placeholder="მოძებნე დოკუმენტი" aria-label="ძიება" type="search" />
          </form>
        </div>
        {error && <div className="notice bad">{error}</div>}
        <div className="chips">
          <Link href={href("")} className={`chip ${!cat ? "on" : ""}`}>ყველა</Link>
          {cats.map((c) => <Link key={c} href={href(c)} className={`chip ${cat === c ? "on" : ""}`}>{c}</Link>)}
        </div>
        <div className={isStaff ? "two" : ""}>
          <div className="lib">
            {items?.map((i) => (
              <div key={i.id} className="pane" style={{ padding: 0 }}>
                <a className="item" href={link(i)} target="_blank" rel="noreferrer">
                  <span className="ic">{ext(i)}</span>
                  <span style={{ flex: 1 }}>
                    <b>{i.title}</b>
                    {i.description && <div className="small muted">{i.description}</div>}
                    <div className="small muted">{i.category} · {fmtDate(i.created_at)}{i.size_bytes ? ` · ${fmtSize(i.size_bytes)}` : ""}</div>
                  </span>
                  <span aria-hidden>↗</span>
                </a>
                {isStaff && <form action={removeItem.bind(null, i.id)} style={{ padding: "0 14px 10px", textAlign: "end" }}><SubmitButton className="linkbtn" confirm="წავშალო?">წაშლა</SubmitButton></form>}
              </div>
            ))}
            {!items?.length && <div className="empty">{q || cat ? "ვერაფერი მოიძებნა." : "ბიბლიოთეკა ჯერ ცარიელია."}</div>}
          </div>
          {isStaff && (
            <div style={{ display: "grid", gap: 24, alignContent: "start" }}>
              <div className="pane"><h2>ფაილის დამატება</h2><LibraryUpload categories={cats} /></div>
              <form className="pane" action={addLink}>
                <h2>ბმულის დამატება</h2>
                <label htmlFor="l_t">სათაური</label><input id="l_t" name="title" required />
                <label htmlFor="l_u">ბმული</label><input id="l_u" name="url" type="url" required placeholder="https://matsne.gov.ge/…" />
                <label htmlFor="l_c">კატეგორია</label><input id="l_c" name="category" list="libcats2" />
                <datalist id="libcats2">{cats.map((c) => <option key={c} value={c} />)}</datalist>
                <label htmlFor="l_d">აღწერა</label><input id="l_d" name="description" />
                <SubmitButton style={{ marginTop: 12 }}>დამატება</SubmitButton>
              </form>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
