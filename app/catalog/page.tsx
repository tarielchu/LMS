import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { ONLINE, asCard, progressOf, trainerNames, type OnlineRow } from "@/lib/home";
import { ACADEMY, AcademyCard, CourseCard, Empty, type Academy } from "@/components/Cards";
import Icon from "@/components/Icon";

export const metadata: Metadata = { title: "კატალოგი" };
const PER = 24, FEW = 8;
type P = { q?: string; tab?: string; cat?: string; dir?: string; open?: string; p?: string };

export default async function Catalog({ searchParams }: { searchParams: Promise<P> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80), cat = /^\d+$/.test(sp.cat ?? "") ? sp.cat! : "", dir = sp.dir ?? "", open = sp.open === "1";
  const tab = sp.tab === "online" || sp.tab === "academy" ? sp.tab : "";
  const page = Math.max(1, Math.floor(Number(sp.p)) || 1), from = (page - 1) * PER;
  const { supabase, profile } = await getMe();
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;

  // each list is asked for what its tab shows; the other one only for its number
  const range = (mine: string): [number, number] => (tab === mine ? [from, from + PER - 1] : [0, FEW - 1]);
  let online = supabase.from("courses").select(ONLINE, { count: "exact" })
    .eq("published", true).eq("source", "lms") // a group's own training is for that group only
    .order("created_at", { ascending: false }).range(...range("online"));
  if (q) online = online.ilike("title", like);
  if (cat && tab === "online") online = online.eq("category_id", Number(cat));
  let academy = supabase.from("erp_course").select(ACADEMY, { count: "exact" }).eq("shown", true)
    .order("next_start", { nullsFirst: false }).order("register_url", { nullsFirst: false }).order("title").range(...range("academy"));
  if (q) academy = academy.ilike("search", like.toLowerCase());
  if (dir && tab === "academy") academy = academy.eq("direction", dir);
  if (open && tab === "academy") academy = academy.not("register_url", "is", null);

  const [on, ac, { data: cats }, { data: dirs }, trainers, progress] = await Promise.all([
    online.returns<OnlineRow[]>(), academy.returns<Academy[]>(),
    supabase.from("categories").select("id, name").order("id"),
    supabase.rpc("lms_catalog_directions"),
    trainerNames(supabase), progressOf(supabase, profile?.id),
  ]);
  const nOn = on.count ?? 0, nAc = ac.count ?? 0;
  const href = (o: P) => {
    const all = { q, tab, cat, dir, open: open ? "1" : "", ...o };
    const s = new URLSearchParams(Object.entries(all).filter(([, v]) => v) as [string, string][]).toString();
    return s ? `/catalog?${s}` : "/catalog";
  };
  const total = tab === "online" ? nOn : nAc, pages = Math.max(1, Math.ceil(total / PER));
  const filtered = !!(q || cat || dir || open);
  const none = <Empty title={filtered ? "ვერაფერი მოიძებნა" : "სია ჯერ ცარიელია"}>{filtered && <Link href={tab ? `/catalog?tab=${tab}` : "/catalog"} className="btn ghost sm">ფილტრის გასუფთავება</Link>}</Empty>;

  return (
    <section className="band">
      <div className="wrap">
        <div className="row between" style={{ marginBottom: 6 }}>
          <h1 style={{ margin: 0 }}>კატალოგი</h1>
          <form className="search" role="search" action="/catalog">
            {tab && <input type="hidden" name="tab" value={tab} />}
            <Icon n="search" />
            <input name="q" defaultValue={q} placeholder="თემა, სახელი ან კოდი" aria-label="ძიება კატალოგში" type="search" />
          </form>
        </div>
        <nav className="tabs" aria-label="კურსის სახე">
          {([["", "ყველა", null], ["online", "ონლაინ კურსები", nOn], ["academy", "აკადემიის ტრენინგები", nAc]] as const).map(([t, label, n]) => (
            <Link key={t} href={href({ tab: t, cat: "", dir: "", open: "" })} className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined}>
              {label}{n !== null && <span className="num small"> {n}</span>}
            </Link>
          ))}
        </nav>

        {tab === "online" && !!cats?.length && (
          <div className="chips">
            <Link href={href({ cat: "" })} className={`chip ${cat ? "" : "on"}`}>ყველა თემა</Link>
            {cats.map((c) => <Link key={c.id} href={href({ cat: String(c.id) })} className={`chip ${cat === String(c.id) ? "on" : ""}`}>{c.name}</Link>)}
          </div>
        )}
        {tab === "academy" && (
          <div className="chips">
            <Link href={href({ open: open ? "" : "1" })} className={`chip ${open ? "on" : ""}`} aria-pressed={open}>რეგისტრაცია ღიაა</Link>
            <Link href={href({ dir: "" })} className={`chip ${dir ? "" : "on"}`}>ყველა მიმართულება</Link>
            {((dirs ?? []) as { direction: string; n: number }[]).map((d) => (
              <Link key={d.direction} href={href({ dir: d.direction })} className={`chip ${dir === d.direction ? "on" : ""}`}>{d.direction} <small>{d.n}</small></Link>
            ))}
          </div>
        )}

        {tab === "" ? (
          nOn + nAc === 0 ? none : (
            <div className="stack" style={{ gap: 40 }}>
              {nOn > 0 && (
                <div>
                  <div className="sec-head"><h2>ონლაინ კურსები</h2>{nOn > FEW && <Link className="more" href={href({ tab: "online" })}>ყველა {nOn}</Link>}</div>
                  <div className="grid">{on.data?.map((c) => <CourseCard key={c.id} c={asCard(c, trainers, progress)} />)}</div>
                </div>
              )}
              {nAc > 0 && (
                <div>
                  <div className="sec-head"><h2>აკადემიის ტრენინგები</h2>{nAc > FEW && <Link className="more" href={href({ tab: "academy" })}>ყველა {nAc}</Link>}</div>
                  <div className="grid">{ac.data?.map((c) => <AcademyCard key={c.erp_id} c={c} />)}</div>
                </div>
              )}
            </div>
          )
        ) : total === 0 ? none : (
          <>
            <div className="grid">
              {tab === "online" ? on.data?.map((c) => <CourseCard key={c.id} c={asCard(c, trainers, progress)} />) : ac.data?.map((c) => <AcademyCard key={c.erp_id} c={c} />)}
            </div>
            {pages > 1 && (
              <nav className="pager" aria-label="გვერდები">
                {page > 1 && <Link className="btn ghost sm" href={href({ p: String(page - 1) })}>წინა</Link>}
                <span className="small muted">გვერდი {page} / {pages}</span>
                {page < pages && <Link className="btn ghost sm" href={href({ p: String(page + 1) })}>შემდეგი</Link>}
              </nav>
            )}
          </>
        )}
      </div>
    </section>
  );
}
