import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { KIND_LABEL, fmtDate, fmtSize } from "@/lib/format";
import { enroll } from "./actions";

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getMe();
  const { data: course } = await supabase
    .from("courses")
    .select("id, title, description, hours, level, source, profiles!courses_trainer_id_fkey(full_name), lessons(id, position, title, kind, duration_min)")
    .eq("id", id)
    .order("position", { referencedTable: "lessons" })
    .single<{
      id: string; title: string; description: string; hours: number; level: string; source: string;
      profiles: { full_name: string } | null;
      lessons: { id: string; position: number; title: string; kind: string; duration_min: number }[];
    }>();
  if (!course) notFound();

  let enrolled = false;
  let done = new Set<string>();
  let cert: { code: string; issued_at: string } | null = null;
  let materials: { name: string; size_bytes: number; url: string }[] = [];
  if (user) {
    const [{ data: e }, { data: p }, { data: c }] = await Promise.all([
      supabase.from("enrollments").select("course_id").eq("user_id", user.id).eq("course_id", id).maybeSingle(),
      supabase.from("lesson_progress").select("lesson_id").eq("user_id", user.id).in("lesson_id", course.lessons.map((l) => l.id)),
      supabase.from("certificates").select("code, issued_at").eq("user_id", user.id).eq("course_id", id).maybeSingle(),
    ]);
    enrolled = !!e;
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

  return (
    <section className="band">
      <div className="wrap">
        <Link href="/" className="small muted">← კატალოგი</Link>
        <h1 style={{ marginTop: 10 }}>{course.title}</h1>
        <div className="meta" style={{ marginBottom: 20 }}>
          <span>ტრენერი: {course.profiles?.full_name}</span>
          <span>{course.hours} საათი</span>
          <span>{course.level}</span>
          {course.source === "erp" && <span className="tag">სინქრონიზებულია ERP-დან</span>}
        </div>
        <div className="two">
          <div className="pane">
            <p style={{ whiteSpace: "pre-wrap" }}>{course.description}</p>
            {enrolled ? (
              next && <Link className="btn acc" href={`/courses/${id}/lessons/${next.id}`}>{done.size ? "გაგრძელება" : "დაწყება"}</Link>
            ) : (
              <form action={enroll.bind(null, id)}>
                <button className="acc">კურსზე ჩარიცხვა</button>
              </form>
            )}
            {cert && (
              <div className="notice">
                კურსი დასრულებულია {fmtDate(cert.issued_at)}.{" "}
                <Link href={`/verify/${cert.code}`}>სერტიფიკატი {cert.code}</Link>
              </div>
            )}
          </div>
          <aside style={{ display: "grid", gap: 18 }}>
            <div className="pane">
              <h3>პროგრამა</h3>
              <div className="pb" style={{ margin: "10px 0 12px" }}><i style={{ width: `${pct}%` }} /></div>
              <ul className="lessons">
                {course.lessons.map((l, i) => (
                  <li key={l.id}>
                    <Link href={enrolled ? `/courses/${id}/lessons/${l.id}` : `/courses/${id}`}>
                      <span className={`dot ${done.has(l.id) ? "d" : ""}`}>{done.has(l.id) ? "✓" : i + 1}</span>
                      <span>
                        {l.title}
                        <br />
                        <span className="small muted">{KIND_LABEL[l.kind]} · {l.duration_min} წთ</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            {enrolled && (
              <div className="pane">
                <h3>სასწავლო მასალები</h3>
                {materials.length ? (
                  <ul className="lessons">
                    {materials.map((m) => (
                      <li key={m.url}>
                        <a href={m.url}>{m.name} <span className="small muted">{fmtSize(m.size_bytes)}</span></a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="small muted">ტრენერს მასალა ჯერ არ აუტვირთავს.</p>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
