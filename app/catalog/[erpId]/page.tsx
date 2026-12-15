import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import { ONLINE, asCard, trainerNames, type OnlineRow } from "@/lib/home";
import { CourseCard, type Academy } from "@/components/Cards";
import { Ring } from "@/components/Bars";
import Icon from "@/components/Icon";
import Prose from "@/components/Prose";
import { syllabusLessons } from "@/lib/syllabus";

type Syl = { title?: string; goal?: string; audience?: string; outcomes?: string; methods?: string; assessment?: string; duration?: string; topics?: string };
type Offer = { year?: number; period?: string; start?: string | null; end?: string | null; schedule?: string; format?: string; certificate?: boolean; deadline?: string | null };
type Full = Academy & { title_en: string; syllabus: Syl[]; offers: Offer[] };

const load = async (id: string) => {
  const { supabase, profile } = await getMe();
  if (!/^\d{1,18}$/.test(id)) return { supabase, profile, c: null };
  const { data: c } = await supabase.from("erp_course").select("*").eq("erp_id", id).maybeSingle<Full>();
  return { supabase, profile, c };
};

export async function generateMetadata({ params }: { params: Promise<{ erpId: string }> }): Promise<Metadata> {
  const { c } = await load((await params).erpId);
  return { title: c?.title ?? "ტრენინგი" };
}

const PARTS: [keyof Syl, string][] = [["goal", "მიზანი"], ["audience", "ვისთვის არის"], ["outcomes", "რას ისწავლით"], ["topics", "საკითხები"], ["methods", "სწავლის მეთოდები"], ["assessment", "შეფასება"]];

export default async function AcademyCourse({ params }: { params: Promise<{ erpId: string }> }) {
  const { supabase, profile, c } = await load((await params).erpId);
  if (!c) notFound();
  const [{ data: online }, trainers] = await Promise.all([
    supabase.from("courses").select(ONLINE).eq("catalog_id", c.erp_id).eq("published", true).eq("source", "lms").returns<OnlineRow[]>(),
    trainerNames(supabase),
  ]);
  const syl = c.syllabus.filter((s) => PARTS.some(([k]) => s[k]?.trim()));
  const isTrainer = profile?.role === "trainer" || profile?.role === "admin";
  return (
    <>
      <section className="band hero">
        <Ring />
        <div className="wrap">
          <Link href="/catalog?tab=academy" className="back"><Icon n="left" size={18} />აკადემიის ტრენინგები</Link>
          <h1 style={{ margin: "12px 0 10px", maxWidth: "26ch" }}>{c.title}</h1>
          <div className="meta">
            {c.direction && <span>{c.direction}</span>}
            {c.kind && <span>{c.kind}</span>}
            {c.hours > 0 && <span>{c.hours} საათი</span>}
            {c.code && <span>კოდი {c.code}</span>}
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap two rev">
          <div className="stack">
            {syl.map((s, i) => (
              <div className="pane" key={i}>
                {syl.length > 1 && s.title && <h2>{s.title}</h2>}
                {PARTS.map(([k, label]) => s[k]?.trim() && <div className="part" key={k}><h3>{label}</h3><Prose text={s[k]!} /></div>)}
              </div>
            ))}
            {!syl.length && <div className="pane"><p className="muted">პროგრამა მალე დაემატება.</p></div>}
            {!!online?.length && (
              <div>
                <h2>ამ თემაზე ონლაინ</h2>
                <div className="grid">{online.map((x) => <CourseCard key={x.id} c={asCard(x, trainers, new Map())} />)}</div>
              </div>
            )}
          </div>
          <aside className="side stack">
            <div className="pane">
              <h2>როდის იწყება</h2>
              {c.offers.length ? (
                <div className="list">
                  {c.offers.map((o, i) => (
                    <div key={i} style={{ alignItems: "flex-start" }}>
                      <Icon n="calendar" />
                      <span className="grow">
                        <b>{o.start ? `${fmtDate(o.start)}${o.end && o.end !== o.start ? ` – ${fmtDate(o.end)}` : ""}` : [o.year, o.period && (/^[IV]+(-[IV]+)?$/.test(o.period) ? `${o.period} კვარტალი` : o.period)].filter(Boolean).join(", ")}</b>
                        <span className="small muted" style={{ display: "block" }}>{[o.schedule, o.format].filter(Boolean).join(" · ")}</span>
                        {o.deadline && <span className="small muted" style={{ display: "block" }}>რეგისტრაცია {fmtDate(o.deadline)}-მდე</span>}
                      </span>
                    </div>
                  ))}
                </div>
              ) : <p className="muted">{c.starts || "თარიღი ჯერ არ არის დანიშნული."}</p>}
              {c.register_url ? (
                <>
                  <a className="btn wide" href={c.register_url} style={{ marginTop: 14 }}>რეგისტრაცია</a>
                  <p className="small muted" style={{ margin: "8px 0 0" }}>გაიხსნება აკადემიის სარეგისტრაციო გვერდი.</p>
                </>
              ) : <p className="small muted" style={{ margin: "12px 0 0" }}>რეგისტრაცია ახლა დახურულია.</p>}
            </div>
            {isTrainer && (
              <div className="pane">
                <h3>ტრენერისთვის</h3>
                <p className="small muted">{syllabusLessons(c.syllabus).length
                  ? `შექმენით ამ ტრენინგის ონლაინ ვერსია. სახელი, საათები და აღწერა თავისით შეივსება, პროგრამის თემებიდან კი ${syllabusLessons(c.syllabus).length} გაკვეთილი შეიქმნება: დაგრჩებათ მასალის ჩაწერა.`
                  : "შექმენით ამ ტრენინგის ონლაინ ვერსია. სახელი, საათები და აღწერა თავისით შეივსება."}</p>
                <Link className="btn ghost wide" href={`/trainer?from=${c.erp_id}#new`}>ონლაინ კურსის შექმნა</Link>
              </div>
            )}
          </aside>
        </div>
      </section>
    </>
  );
}
