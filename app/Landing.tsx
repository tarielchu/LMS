import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ONLINE, asCard, soonest, trainerNames, type OnlineRow } from "@/lib/home";
import { AcademyCard, CourseCard } from "@/components/Cards";
import { Ring } from "@/components/Bars";
import Icon from "@/components/Icon";
import { erpReady } from "@/lib/erp";

export default async function Landing({ db }: { db: SupabaseClient }) {
  const [{ data: courses, count }, trainers, academy, { count: nAcademy }] = await Promise.all([
    db.from("courses").select(ONLINE, { count: "exact" }).eq("published", true).eq("source", "lms").order("created_at", { ascending: false }).limit(8).returns<OnlineRow[]>(),
    trainerNames(db), soonest(db, 6),
    db.from("erp_course").select("erp_id", { count: "exact", head: true }).eq("shown", true),
  ]);
  return (
    <>
      <section className="band hero land">
        <Ring />
        <div className="wrap">
          <h1>უწყვეტი პროფესიული განვითარება</h1>
          <p>ფინანსთა სამინისტროს აკადემიის ონლაინ კურსები: გაკვეთილები, ტესტები და სერტიფიკატი, რომლის ნამდვილობასაც ნებისმიერი ამოწმებს.</p>
          <div className="row">
            <Link href="/login?mode=register" className="btn light">უფასო რეგისტრაცია</Link>
            {erpReady() && <a href="/auth/erp/start" className="btn clear">ERP ანგარიშით შესვლა</a>}
            <Link href="/catalog" className="btn clear">კატალოგი</Link>
          </div>
          <ul className="facts">
            {!!count && <li><Icon n="play" />{count} ონლაინ კურსი</li>}
            {!!nAcademy && <li><Icon n="building" />{nAcademy} ტრენინგი აკადემიაში</li>}
            <li><Icon n="cert" />სერტიფიკატი QR კოდით</li>
          </ul>
        </div>
      </section>
      <section className="band">
        <div className="wrap stack" style={{ gap: 44 }}>
          {!!courses?.length && (
            <div>
              <div className="sec-head"><h2>ონლაინ კურსები</h2><Link href="/catalog?tab=online" className="more">ყველა კურსი</Link></div>
              <div className="grid">{courses.map((c) => <CourseCard key={c.id} c={asCard(c, trainers, new Map())} />)}</div>
            </div>
          )}
          {academy.length > 0 && (
            <div>
              <div className="sec-head"><h2>აკადემიაში მალე იწყება</h2><Link href="/catalog?tab=academy" className="more">ყველა ტრენინგი</Link></div>
              <div className="grid">{academy.map((c) => <AcademyCard key={c.erp_id} c={c} />)}</div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
