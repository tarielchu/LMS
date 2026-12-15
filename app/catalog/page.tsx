import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import { ONLINE, asCard, progressOf, register, trainerNames, type OnlineRow } from "@/lib/home";
import { Courses, Empty, Trainings } from "@/components/Register";
import { sumHours } from "@/components/Hours";
import Icon from "@/components/Icon";

export const metadata: Metadata = { title: "კატალოგი" };
const PER = 100, FEW = 12;
type P = { q?: string; tab?: string; cat?: string; dir?: string; open?: string; p?: string };

export default async function Catalog({ searchParams }: { searchParams: Promise<P> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80), cat = /^\d+$/.test(sp.cat ?? "") ? sp.cat! : "", dir = sp.dir ?? "", open = sp.open === "1";
  const tab = sp.tab === "online" || sp.tab === "academy" ? sp.tab : "";
  const page = Math.max(1, Math.floor(Number(sp.p)) || 1), from = (page - 1) * PER;
  const { supabase, profile } = await getMe();

  // each list is asked for what its tab shows; the other one only for its number
  let online = supabase.from("courses").select(ONLINE, { count: "exact" })
    .eq("published", true).eq("source", "lms") // a group's own training is for that group only
    .order("created_at", { ascending: false }).range(...((tab === "online" ? [from, from + PER - 1] : [0, FEW - 1]) as [number, number]));
  if (q) online = online.ilike("title", `%${q.replace(/[%_\\]/g, "\\$&")}%`);
  if (cat && tab === "online") online = online.eq("category_id", Number(cat));

  const [on, ac, { data: cats }, { data: dirs }, trainers, progress] = await Promise.all([
    online.returns<OnlineRow[]>(), register(supabase, { q, ...(tab === "academy" && { dir, open }) }),
    supabase.from("categories").select("id, name").order("id"),
    supabase.rpc("lms_catalog_directions"),
    trainerNames(supabase), progressOf(supabase, profile?.id),
  ]);
  const nOn = on.count ?? 0, nAc = ac.length;
  const href = (o: P) => {
    const all = { q, tab, cat, dir, open: open ? "1" : "", ...o };
    const s = new URLSearchParams(Object.entries(all).filter(([, v]) => v) as [string, string][]).toString();
    return s ? `/catalog?${s}` : "/catalog";
  };
  const total = tab === "online" ? nOn : nAc, pages = Math.max(1, Math.ceil(total / PER));
  const filtered = !!(q || cat || dir || open);
  const none = <Empty title={filtered ? "ასეთი ჩანაწერი რეესტრში არ მოიძებნა" : "რეესტრი ჯერ ცარიელია"}>{filtered && <Link href={tab ? `/catalog?tab=${tab}` : "/catalog"} className="btn ghost">ფილტრის გასუფთავება</Link>}</Empty>;
  const academy = tab === "academy" ? ac.slice(from, from + PER) : ac.slice(0, FEW);
  const unknown = academy.filter((c) => !(c.hours > 0)).length;
  const foot = (
    <>
      <span className="small">ნაჩვენებია <span className="num">{academy.length} / {nAc}</span>, ჯამი <span className="num">{sumHours(academy)}</span> სთ{unknown > 0 && <>, <span className="num">{unknown}</span> ტრენინგის საათები დაზუსტდება</>}</span>
      {tab === "" && nAc > FEW && <Link className="btn ghost" href={href({ tab: "academy" })}>ყველა {nAc} ჩანაწერის ჩვენება</Link>}
    </>
  );
  const courses = on.data?.map((c) => asCard(c, trainers, progress)) ?? [];

  return (
    <>
      <section className="band" style={{ paddingBottom: 0 }}>
        <div className="wrap">
          <div className="sec-head" style={{ marginBottom: 0 }}>
            <h1>კატალოგი</h1>
            <form className="search" role="search" action="/catalog">
              {tab && <input type="hidden" name="tab" value={tab} />}
              <Icon n="search" />
              <input name="q" defaultValue={q} placeholder="ძებნა დასახელებით ან კოდით" aria-label="ძებნა კატალოგში" type="search" />
            </form>
          </div>
          <nav className="tabs" aria-label="ჩანაწერის სახე" style={{ marginBottom: 0, borderBottom: 0 }}>
            {([["", "ყველა", null], ["academy", "აკადემიის ტრენინგები", nAc], ["online", "ონლაინ კურსები", nOn]] as const).map(([t, label, n]) => (
              <Link key={t} href={href({ tab: t, cat: "", dir: "", open: "" })} className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined}>
                {label}{n !== null && <span className="num small"> {n}</span>}
              </Link>
            ))}
          </nav>
        </div>
      </section>
      <section className="band sheet">
        <div className="wrap">
          {tab === "online" && !!cats?.length && (
            <nav className="chips" aria-label="თემა">
              <Link href={href({ cat: "" })} className={`chip ${cat ? "" : "on"}`}>ყველა თემა</Link>
              {cats.map((c) => <Link key={c.id} href={href({ cat: String(c.id) })} className={`chip ${cat === String(c.id) ? "on" : ""}`}>{c.name}</Link>)}
            </nav>
          )}
          {tab === "academy" && (
            <nav className="chips" aria-label="მიმართულება">
              <Link href={href({ dir: "" })} className={`chip ${dir ? "" : "on"}`}>ყველა მიმართულება</Link>
              {((dirs ?? []) as { direction: string; n: number }[]).map((d) => (
                <Link key={d.direction} href={href({ dir: d.direction })} className={`chip ${dir === d.direction ? "on" : ""}`}>{d.direction} <small className="num">{d.n}</small></Link>
              ))}
              <Link href={href({ open: open ? "" : "1" })} className={`chip ${open ? "on" : ""}`} aria-pressed={open}>რეგისტრაცია ღიაა</Link>
            </nav>
          )}

          {tab === "" ? (
            nOn + nAc === 0 ? none : (
              <div className="stack" style={{ gap: 56 }}>
                {nAc > 0 && <div><div className="sec-head"><h2 className="title">აკადემიის ტრენინგები</h2></div><Trainings items={academy} foot={foot} /></div>}
                {nOn > 0 && (
                  <div>
                    <div className="sec-head"><h2 className="title">ონლაინ კურსები</h2>{nOn > FEW && <Link className="more" href={href({ tab: "online" })}>ყველა {nOn}</Link>}</div>
                    <Courses items={courses} />
                  </div>
                )}
              </div>
            )
          ) : total === 0 ? none : (
            <>
              {tab === "online" ? <Courses items={courses} from={from} /> : <Trainings items={academy} from={from} foot={foot} />}
              {pages > 1 && (
                <nav className="pager" aria-label="გვერდები">
                  {page > 1 && <Link className="btn ghost sm" href={href({ p: String(page - 1) })}>წინა</Link>}
                  <span className="small muted">გვერდი <span className="num">{page} / {pages}</span></span>
                  {page < pages && <Link className="btn ghost sm" href={href({ p: String(page + 1) })}>შემდეგი</Link>}
                </nav>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
