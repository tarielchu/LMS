import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { WEEKDAYS, clock, dayMonth, dayOf, fmtDate, fmtSize, weekdayNo } from "@/lib/format";
import { enroll } from "./actions";
import SubmitButton from "@/components/SubmitButton";
import Community from "./Community";
import { gcalUrl } from "@/lib/cal";
import Icon from "@/components/Icon";
import LessonList, { freeLook } from "@/components/LessonList";
import Prose from "@/components/Prose";
import Tally, { Squares } from "@/components/Hours";
import { placeName } from "@/components/Weeks";

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getMe();
  const { data: course } = await supabase
    .from("courses")
    .select("id, title, description, hours, level, source, erp_closed_at, published, trainer_id, categories(name), lessons(id, position, title, kind, duration_min, is_preview)")
    .eq("id", id)
    .order("position", { referencedTable: "lessons" })
    .single<{
      id: string; title: string; description: string; hours: number; level: string; source: string; erp_closed_at: string | null; published: boolean; trainer_id: string | null;
      categories: { name: string } | null;
      lessons: { id: string; position: number; title: string; kind: string; duration_min: number; is_preview: boolean }[];
    }>();
  if (!course) notFound();
  const { data: trainer } = await supabase.rpc("lms_course_trainers").eq("course_id", id).maybeSingle<{ full_name: string }>();

  let enrolled = false;
  let completed: string | null = null;
  let done = new Set<string>();
  let cert: { code: string; issued_at: string } | null = null;
  let materials: { name: string; size_bytes: number; url: string }[] = [];
  if (user) {
    const [{ data: e }, { data: p }, { data: c }] = await Promise.all([
      supabase.from("enrollments").select("completed_at").eq("user_id", user.id).eq("course_id", id).maybeSingle(),
      supabase.from("lesson_progress").select("lesson_id").eq("user_id", user.id).in("lesson_id", course.lessons.map((l) => l.id)),
      supabase.from("certificates").select("code, issued_at").eq("user_id", user.id).eq("course_id", id).maybeSingle(),
    ]);
    enrolled = !!e;
    completed = e?.completed_at ?? null;
    done = new Set(p?.map((x) => x.lesson_id));
    cert = c;
    if (enrolled) {
      const { data: m } = await supabase.from("materials").select("name, size_bytes, storage_path").eq("course_id", id);
      materials = await Promise.all(
        (m ?? []).map(async (x) => {
          const { data } = await supabase.storage.from("materials").createSignedUrl(x.storage_path, 3600, { download: x.name });
          return { name: x.name, size_bytes: x.size_bytes, url: data?.signedUrl ?? "#" };
        }),
      );
    }
  }
  const pct = Math.round((100 * done.size) / (course.lessons.length || 1));
  const next = course.lessons.find((l) => !done.has(l.id)) ?? course.lessons[0];

  const { data: sessions } = await supabase.from("course_sessions").select("id, title, starts_at, duration_min, location").eq("course_id", id)
    .gte("starts_at", new Date(Date.now() - 3 * 3600e3).toISOString()).order("starts_at").limit(5);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://emofa-lms.netlify.app";
  const isStaff = !!profile && (profile.role === "admin" || course.trainer_id === profile.id);
  const closed = !course.published && !isStaff; // taken out of the catalogue: the history stays, the lessons do not open
  const minutes = course.lessons.reduce((a, l) => a + l.duration_min, 0);

  const checks = course.lessons.filter((l) => l.kind === "quiz" || l.kind === "exam").length;
  const open = (l: { is_preview: boolean; kind: string }) => (enrolled && !closed) || isStaff || (course.published && freeLook(l as Parameters<typeof freeLook>[0]));
  const go = next && `/courses/${id}/lessons/${next.id}`;

  return (
    <>
      <section className="band page-top">
        <div className="wrap">
          {enrolled ? <Link href="/" className="back"><Icon n="left" size={18} />ჩემი ჩანაწერი</Link> : <Link href="/catalog" className="back"><Icon n="left" size={18} />კატალოგი</Link>}
          <h1 style={{ maxWidth: "24ch" }}>{course.title}</h1>
          <dl className="facts">
            <div><dt>{course.source === "erp" ? "სახე" : "თემა"}</dt><dd>{course.source === "erp" ? "აკადემიის ტრენინგი" : course.categories?.name ?? "ონლაინ კურსი"}</dd></div>
            {Number(course.hours) > 0 && <div><dt>ხანგრძლივობა</dt><dd>{course.hours} საათი</dd></div>}
            {trainer?.full_name && <div><dt>ტრენერი</dt><dd><Link href={`/trainers/${course.trainer_id}`}>{trainer.full_name}</Link></dd></div>}
            <div><dt>დონე</dt><dd>{course.level}</dd></div>
            {enrolled && course.lessons.length > 0 && <div><dt>დასრულებულია</dt><dd className="row"><Squares total={course.lessons.length} done={done.size} /><span className="mono">{done.size}/{course.lessons.length}</span></dd></div>}
          </dl>
          {Number(course.hours) > 0 && <div style={{ marginTop: 20 }}><Tally n={Number(course.hours)} size="m" tone={cert ? "ok" : enrolled ? "wait" : undefined} /></div>}
        </div>
      </section>
      <section className="band sheet">
        <div className="wrap">
          <div className="two rev">
            <div className="stack">
              {isStaff && !course.published && <div className="notice" style={{ margin: 0 }}>კურსი მონახაზია: კატალოგში არ ჩანს.</div>}
              <div className="pane">
                <h2>ტრენინგის შესახებ</h2>
                {course.description ? <Prose text={course.description} /> : <p className="muted">აღწერა ჯერ არ არის.</p>}
              </div>
              <div className="pane">
                <h2>პროგრამა</h2>
                {course.lessons.length ? <LessonList course={id} lessons={course.lessons} done={done} open={open} tags={!enrolled} /> : <p className="muted">გაკვეთილები ჯერ არ არის დამატებული.</p>}
              </div>
            </div>
            <aside className="stack">
              <div className="pane">
                {closed ? (
                  <div className="notice" style={{ marginTop: 0 }}>{course.source !== "erp" || course.erp_closed_at ? "კურსი დროებით დახურულია. თქვენი პროგრესი შენახულია." : "ამ ტრენინგზე უკვე ჩარიცხული ხართ. ტრენერი მასალას ამზადებს და გაკვეთილები მალე გაიხსნება."}</div>
                ) : enrolled || isStaff ? (
                  go && (
                    <>
                      {enrolled && pct < 100 && <p style={{ margin: "0 0 14px" }}><span className="small muted" style={{ display: "block" }}>{done.size ? "შემდეგი გაკვეთილი" : "პირველი გაკვეთილი"}</span><b>{next.title}</b></p>}
                      <Link className="btn big wide" href={go}>{!enrolled || pct === 100 ? "გაკვეთილების ნახვა" : done.size ? "გაგრძელება" : "დაწყება"}</Link>
                    </>
                  )
                ) : user ? (
                  <form action={enroll.bind(null, id)}><SubmitButton className="big wide">ჩარიცხვა</SubmitButton></form>
                ) : (
                  <Link className="btn big wide" href={`/login?next=/courses/${id}`}>შედით და ჩაირიცხეთ</Link>
                )}
                {!enrolled && !closed && !isStaff && <p className="small muted" style={{ margin: "10px 0 0" }}>ჩარიცხვა უფასოა.</p>}
                {cert && (
                  <div className="notice ok" style={{ marginBottom: 0 }}>
                    <b>ტრენინგი დასრულებულია {fmtDate(cert.issued_at)}.</b><br />
                    <Link href={`/verify/${cert.code}`}>სერტიფიკატი {cert.code}</Link>
                  </div>
                )}
                {course.source === "erp" && enrolled && !closed && (
                  <p className="small muted" style={{ margin: "12px 0 0" }}>{completed ? `ონლაინ ნაწილი დასრულებულია ${fmtDate(completed)}. ` : ""}ამ ტრენინგის სერტიფიკატს აკადემია გასცემს.</p>
                )}
                <ul className="has">
                  <li><span>გაკვეთილები</span><span>{course.lessons.length}, სულ {minutes} წუთი</span></li>
                  {checks > 0 && <li><span>ტესტები</span><span>{checks}</span></li>}
                  {course.source !== "erp" && <li><span>დოკუმენტი</span><span>სერტიფიკატი QR კოდით</span></li>}
                </ul>
              </div>
              {!!sessions?.length && (
                <div className="pane">
                  <h2>შეხვედრები</h2>
                  <div className="list">
                    {sessions.map((x) => (
                      <div key={x.id} style={{ alignItems: "flex-start" }}>
                        <span className="grow">
                          <span className="small muted" style={{ display: "block" }}>{dayMonth(dayOf(x.starts_at))}, {WEEKDAYS[weekdayNo(dayOf(x.starts_at))]}, <span className="num">{clock(x.starts_at)}</span></span>
                          <b>{x.title}</b>
                          <span className="small muted" style={{ display: "block" }}>{/^https?:/.test(x.location) && enrolled ? <a href={x.location} target="_blank" rel="noreferrer">ონლაინ შეხვედრის ბმული</a> : placeName(x.location)}, {x.duration_min} წუთი</span>
                          <span className="small row" style={{ gap: "2px 14px", marginTop: 2 }}>
                            <a className="more small" target="_blank" rel="noreferrer" href={gcalUrl({ ...x, course_title: course.title }, `${site}/courses/${id}`)}>Google კალენდარში</a>
                            <a className="more small" href={`/sessions/${x.id}/ics`}>ფაილად (.ics)</a>
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {enrolled && (
                <div className="pane">
                  <h2>სასწავლო მასალები</h2>
                  {materials.length ? (
                    <div className="list">
                      {materials.map((m, i) => (
                        <a key={i} href={m.url}><Icon n="file" /><span className="grow"><b style={{ overflowWrap: "anywhere" }}>{m.name}</b><span className="small muted" style={{ display: "block" }}>{fmtSize(m.size_bytes)}</span></span><Icon n="save" size={18} /></a>
                      ))}
                    </div>
                  ) : <p className="small muted">ტრენერს მასალა ჯერ არ აუტვირთავს.</p>}
                </div>
              )}
            </aside>
          </div>
          <Community supabase={supabase} courseId={id} userId={user?.id ?? null} canTalk={enrolled || isStaff} isStaff={isStaff} />
        </div>
      </section>
    </>
  );
}
