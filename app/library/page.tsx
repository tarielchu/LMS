import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { fmtDate, fmtSize } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import LibraryUpload from "./LibraryUpload";
import Icon from "@/components/Icon";
import { Empty } from "@/components/Register";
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
    <>
    <section className="band page-top">
      <div className="wrap">
        <div className="sec-head" style={{ margin: 0 }}>
          <div><h1 style={{ margin: 0 }}>ბიბლიოთეკა</h1><p className="lead" style={{ margin: "12px 0 0" }}>კანონმდებლობა, სახელმძღვანელოები და სხვა დოკუმენტები.</p></div>
          <form className="search" role="search">
            {cat && <input type="hidden" name="cat" value={cat} />}
            <Icon n="search" />
            <input name="q" defaultValue={q} placeholder="დოკუმენტის ძებნა" aria-label="დოკუმენტის ძებნა" type="search" />
          </form>
        </div>
      </div>
    </section>
    <section className="band sheet">
      <div className="wrap">
        {error && <div className="notice bad">{error}</div>}
        <div className="chips">
          <Link href={href("")} className={`chip ${!cat ? "on" : ""}`}>ყველა</Link>
          {cats.map((c) => <Link key={c} href={href(c)} className={`chip ${cat === c ? "on" : ""}`}>{c}</Link>)}
        </div>
        <div className={isStaff ? "two" : ""}>
          {items?.length ? (
            <div className="pane list">
              {items.map((i) => (
                <div key={i.id}>
                  <a className="item" href={link(i)} target="_blank" rel="noreferrer">
                    <span className="ic">{i.storage_path ? ext(i) : <Icon n="link" />}</span>
                    <span className="grow">
                      <b>{i.title}</b>
                      {i.description && <span className="small muted" style={{ display: "block" }}>{i.description}</span>}
                      <span className="small muted" style={{ display: "block" }}>{i.category}, {fmtDate(i.created_at)}{i.size_bytes ? `, ${fmtSize(i.size_bytes)}` : ""}</span>
                    </span>
                    <Icon n="open" size={18} />
                  </a>
                  {isStaff && <form action={removeItem.bind(null, i.id)}><SubmitButton className="linkbtn" style={{ color: "var(--bad)" }} confirm="წავშალო?">წაშლა</SubmitButton></form>}
                </div>
              ))}
            </div>
          ) : <Empty title={q || cat ? "ვერაფერი მოიძებნა" : "ბიბლიოთეკა ჯერ ცარიელია"}>{(q || cat) && <Link href="/library" className="btn ghost sm">ფილტრის გასუფთავება</Link>}</Empty>}
          {isStaff && (
            <div className="stack">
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
    </>
  );
}
