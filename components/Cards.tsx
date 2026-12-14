import Link from "next/link";
import Icon from "./Icon";
import { Cover, Path } from "./Bars";
import { fmtDay } from "@/lib/format";

export type Online = {
  id: string; title: string; cover_color: string; hours: number; level?: string; category?: string | null; lessons?: number;
  trainer?: string | null; done?: number; rating?: number | null; learners?: number;
};

// an online course: its own cover, and the way already walked
export function CourseCard({ c }: { c: Online }) {
  const n = c.lessons ?? 0;
  return (
    <Link href={`/courses/${c.id}`} className="card">
      <Cover seed={c.id} color={c.cover_color} label={c.category ?? "კურსი"} />
      <div className="in">
        <h3>{c.title}</h3>
        {c.trainer && <span className="small muted">{c.trainer}</span>}
        <div className="meta">
          {n > 0 && <span>{n} გაკვეთილი</span>}
          <span><Icon n="clock" size={16} />{c.hours} სთ</span>
          {c.level && <span>{c.level}</span>}
          {c.rating != null && <span><Icon n="star" size={16} />{Number(c.rating).toFixed(1)}</span>}
          {!!c.learners && <span><Icon n="people" size={16} />{c.learners}</span>}
        </div>
        {!!c.done && n > 0 && (
          <div className="foot">
            <Path total={n} done={c.done} />
            <span className="small muted">{c.done >= n ? "დასრულებულია" : `გავლილია ${c.done} / ${n}`}</span>
          </div>
        )}
      </div>
    </Link>
  );
}

export type Academy = {
  erp_id: number; code: string; title: string; hours: number; kind: string; direction: string;
  register_url: string | null; starts: string; next_start: string | null;
};
export const ACADEMY = "erp_id, code, title, hours, kind, direction, register_url, starts, next_start";

// a training of the academy (from the ERP): a page of the prospectus, so no cover
export function AcademyCard({ c }: { c: Academy }) {
  return (
    <Link href={`/catalog/${c.erp_id}`} className="card ac">
      <span className="top"><span>{c.direction || c.kind || "აკადემიის ტრენინგი"}</span><span>{c.code}</span></span>
      <h3>{c.title}</h3>
      <div className="meta">
        {c.hours > 0 && <span><Icon n="clock" size={16} />{c.hours} საათი</span>}
        {c.direction && c.kind && <span>{c.kind}</span>}
      </div>
      <div className="foot">
        <span className={c.next_start || c.starts ? "" : "muted"}>{c.next_start ? `იწყება ${fmtDay(c.next_start)}` : c.starts ? `იწყება: ${c.starts}` : "თარიღი დაზუსტდება"}</span>
        {c.register_url && <span className="tag ok">რეგისტრაცია ღიაა</span>}
      </div>
    </Link>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="empty"><p className="lead">{title}</p>{children}</div>;
}
