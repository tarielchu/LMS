import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FEW_ONLINE, ONLINE, asCard, directions, featured, trainerNames, type OnlineRow } from "@/lib/home";
import { AcademyCard, CourseCard } from "@/components/Cards";
import { Ring } from "@/components/Bars";
import Icon from "@/components/Icon";
import { erpReady } from "@/lib/erp";

export default async function Landing({ db }: { db: SupabaseClient }) {
  const [{ data: courses, count }, trainers, academy, { count: nAcademy }, dirs] = await Promise.all([
    db.from("courses").select(ONLINE, { count: "exact" }).eq("published", true).eq("source", "lms").order("created_at", { ascending: false }).limit(8).returns<OnlineRow[]>(),
    trainerNames(db), featured(db, 8),
    db.from("erp_course").select("erp_id", { count: "exact", head: true }).eq("shown", true),
    directions(db),
  ]);
  // few online courses yet: the academy's trainings and their directions come first, the online courses after them
  const few = (count ?? 0) < FEW_ONLINE;
  const online = !!courses?.length && (
    <div key="online">
      <div className="sec-head"><h2>ონლაინ კურსები</h2><Link href="/catalog?tab=online" className="more">ყველა კურსი</Link></div>
      {few && <p className="muted" style={{ margin: "-6px 0 14px" }}>ონლაინ კურსები ახლა ემატება: აკადემიის ტრენერები ამზადებენ.</p>}
      <div className="grid">{courses.map((c) => <CourseCard key={c.id} c={asCard(c, trainers, new Map())} />)}</div>
    </div>
  );
  const trainings = academy.items.length > 0 && (
    <div key="academy">
      <div className="sec-head"><h2>{academy.soon ? "აკადემიაში მალე იწყება" : "აკადემიის ტრენინგები"}</h2><span className="row" style={{ gap: 18 }}><Link href="/calendar" className="more">კალენდარი</Link><Link href="/catalog?tab=academy" className="more">ყველა ტრენინგი</Link></span></div>
      <div className="grid">{academy.items.map((c) => <AcademyCard key={c.erp_id} c={c} />)}</div>
    </div>
  );
  const areas = few && dirs.length > 1 && (
    <div key="dirs">
      <div className="sec-head"><h2>მიმართულებები</h2></div>
      <div className="grid dirs">
        {dirs.map((d) => (
          <Link key={d.direction} href={`/catalog?${new URLSearchParams({ tab: "academy", dir: d.direction })}`} className="card ac">
            <h3>{d.direction}</h3>
            <div className="foot"><span>{d.n} ტრენინგი</span><Icon n="right" size={18} /></div>
          </Link>
        ))}
      </div>
    </div>
  );
  return (
    <>
      <section className="band hero land">
        <Ring />
        <div className="wrap">
          <h1>უწყვეტი პროფესიული განვითარება</h1>
          <p>{few
            ? "ფინანსთა სამინისტროს აკადემიის ტრენინგები და ონლაინ კურსები: განრიგი, რეგისტრაცია, გაკვეთილები და სერტიფიკატი, რომლის ნამდვილობასაც ნებისმიერი ამოწმებს."
            : "ფინანსთა სამინისტროს აკადემიის ონლაინ კურსები: გაკვეთილები, ტესტები და სერტიფიკატი, რომლის ნამდვილობასაც ნებისმიერი ამოწმებს."}</p>
          <div className="row">
            <Link href="/login?mode=register" className="btn light">უფასო რეგისტრაცია</Link>
            {erpReady() && <a href="/auth/erp/start" className="btn clear">ERP ანგარიშით შესვლა</a>}
            <Link href="/catalog" className="btn clear">კატალოგი</Link>
          </div>
          <ul className="facts">
            {!!nAcademy && <li><Icon n="building" />{nAcademy} ტრენინგი აკადემიაში</li>}
            {few ? dirs.length > 1 && <li><Icon n="compass" />{dirs.length} მიმართულება</li> : <li><Icon n="play" />{count} ონლაინ კურსი</li>}
            <li><Icon n="cert" />სერტიფიკატი QR კოდით</li>
          </ul>
        </div>
      </section>
      <section className="band">
        <div className="wrap stack" style={{ gap: 44 }}>
          {few ? [areas, trainings, online] : [online, trainings]}
        </div>
      </section>
    </>
  );
}
