import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FEW_ONLINE, ONLINE, asCard, byDirection, register, trainerNames, type OnlineRow } from "@/lib/home";
import { Courses, Trainings } from "@/components/Register";
import Tally, { sumHours } from "@/components/Hours";
import CertCheck from "@/components/CertCheck";
import Icon from "@/components/Icon";
import { erpReady } from "@/lib/erp";

const FIRST = 8;

export default async function Landing({ db, dir }: { db: SupabaseClient; dir: string }) {
  const [{ data: courses, count }, trainers, all] = await Promise.all([
    db.from("courses").select(ONLINE, { count: "exact" }).eq("published", true).eq("source", "lms").order("created_at", { ascending: false }).limit(FIRST).returns<OnlineRow[]>(),
    trainerNames(db), register(db),
  ]);
  const dirs = byDirection(all), named = dirs.filter((d) => d.direction), unknown = all.filter((c) => !(c.hours > 0)).length;
  const hit = dir ? all.filter((c) => c.direction === dir) : all, shown = dir ? hit : hit.slice(0, FIRST), open = shown.filter((c) => !(c.hours > 0)).length;
  const to = (d: string) => `/?${d ? new URLSearchParams({ dir: d }) : ""}#register`;

  const online = !!courses?.length && (
    <section className="band sheet" key="online">
      <div className="wrap">
        <div className="sec-head"><h2 className="title">ონლაინ კურსები</h2><Link href="/catalog?tab=online" className="more">ყველა ონლაინ კურსი</Link></div>
        {(count ?? 0) < FEW_ONLINE && <p className="muted" style={{ margin: "-6px 0 18px" }}>ონლაინ კურსებს აკადემიის ტრენერები ამზადებენ და სია თანდათან შეივსება.</p>}
        <Courses items={courses.map((c) => asCard(c, trainers, new Map()))} />
      </div>
    </section>
  );
  const trainings = all.length > 0 && (
    <section className="band sheet" id="register" key="register">
      <div className="wrap">
        <div className="sec-head">
          <h2 className="title">ტრენინგების რეესტრი</h2>
          <form className="search" role="search" action="/catalog">
            <input type="hidden" name="tab" value="academy" />
            <Icon n="search" />
            <input name="q" placeholder="ძებნა დასახელებით ან კოდით" aria-label="ძებნა რეესტრში" type="search" />
          </form>
        </div>
        {named.length > 1 && (
          <nav className="chips" aria-label="მიმართულება">
            <Link href={to("")} scroll={false} className={`chip ${dir ? "" : "on"}`} aria-current={dir ? undefined : "true"}>ყველა <small className="num">{all.length}</small></Link>
            {named.map((d) => <Link key={d.direction} href={to(d.direction)} scroll={false} className={`chip ${dir === d.direction ? "on" : ""}`} aria-current={dir === d.direction ? "true" : undefined}>{d.direction} <small className="num">{d.n}</small></Link>)}
          </nav>
        )}
        <Trainings items={shown} foot={
          <>
            <span className="small">ნაჩვენებია <span className="num">{shown.length} / {all.length}</span>, ჯამი <span className="num">{sumHours(shown)}</span> სთ{open > 0 && <>, <span className="num">{open}</span> ტრენინგის საათები დაზუსტდება</>}</span>
            {shown.length < hit.length && <Link className="btn ghost" href="/catalog?tab=academy">ყველა {all.length} ჩანაწერის ჩვენება</Link>}
          </>
        } />
      </div>
    </section>
  );

  return (
    <>
      <section className="band page-top">
        <div className="wrap half">
          <div>
            <h1 style={{ fontSize: "clamp(36px,5.3vw,76px)", lineHeight: 1.06, margin: "0 0 28px" }}>უწყვეტი პროფესიული განვითარება</h1>
            <p className="lead" style={{ margin: "0 0 32px" }}>აკადემიის {all.length || ""} ტრენინგი ერთ რეესტრშია. ყოველი გავლილი საათი იწერება თქვენს ჩანაწერში და დასტურდება სერტიფიკატით, რომლის ნამდვილობას ნებისმიერი დაინტერესებული პირი შეამოწმებს.</p>
            <div className="row" style={{ gap: 14 }}>
              <Link href="/login?mode=register" className="btn big">რეგისტრაცია</Link>
              {erpReady() && <a href="/auth/erp/start" className="btn big ghost">ERP ანგარიშით შესვლა</a>}
            </div>
          </div>
          {named.length > 0 && (
            <div>
              <div className="row between" style={{ alignItems: "baseline", gap: "6px 24px", paddingBottom: 12 }}><b style={{ fontSize: 19 }}>რეესტრი მიმართულებებით</b><span className="key">ერთი ხაზი ერთი საათია</span></div>
              {dirs.map((d) => {
                const body = <><span><b>{d.direction || "სხვა"}</b><span className="small">{d.n} ტრენინგი</span></span><Tally n={d.hours} size="m" /><span className="h"><span className="mono">{d.hours}</span> სთ</span></>;
                return d.direction ? <Link key={d.direction} className="dir" href={to(d.direction)}>{body}</Link> : <div key="" className="dir">{body}</div>;
              })}
              <p className="dir-sum"><span className="muted">{unknown > 0 && `${unknown} ტრენინგის საათები დაზუსტდება და ჯამში ჯერ არ შედის.`}</span><b>სულ <span className="mono">{sumHours(all)}</span> სთ</b></p>
            </div>
          )}
        </div>
      </section>
      {(count ?? 0) < FEW_ONLINE ? [trainings, online] : [online, trainings]}
      <CertCheck />
    </>
  );
}
