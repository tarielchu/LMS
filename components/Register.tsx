import Link from "next/link";
import { fmtDay } from "@/lib/format";
import Tally, { Squares } from "./Hours";

export type Academy = {
  erp_id: number; code: string; title: string; hours: number; kind: string; direction: string;
  register_url: string | null; starts: string; next_start: string | null;
};
export const ACADEMY = "erp_id, code, title, hours, kind, direction, register_url, starts, next_start";

const no = (n: number) => String(n).padStart(2, "0");
export const period = (c: Academy) => (c.next_start ? `იწყება ${fmtDay(c.next_start)}` : /^[IV]+(-[IV]+)?$/.test(c.starts) ? `${c.starts} კვარტალი` : c.starts);

// the academy's trainings (from the ERP), a row for each
export function Trainings({ items, from = 0, foot }: { items: Academy[]; from?: number; foot?: React.ReactNode }) {
  return (
    <div className="reg">
      <div className="head" aria-hidden><span>№</span><span>კოდი</span><span>დასახელება</span><span>მიმართულება</span><span style={{ gridColumn: "5 / 7" }}>საათები</span><span>ჩატარების პერიოდი</span></div>
      {items.map((c, i) => (
        <Link key={c.erp_id} href={`/catalog/${c.erp_id}`}>
          <span className="mono muted n">{no(from + i + 1)}</span>
          <span className="mono tiny c">{c.code}</span>
          <span className="t">{c.title}</span>
          <span className="d">{c.direction || c.kind}</span>
          {c.hours > 0 ? <><span className="mono h">{c.hours}</span><Tally n={c.hours} /></> : <><span className="none-h" /><span className="muted tiny wait-h">საათები დაზუსტდება</span></>}
          <span className="p">{c.register_url && <span className="open" style={{ display: "block" }}>რეგისტრაცია ღიაა</span>}{period(c) ? <span className="tiny">{period(c)}</span> : !c.register_url && <span className="tiny muted">თარიღი დაზუსტდება</span>}</span>
        </Link>
      ))}
      {foot && <div className="foot">{foot}</div>}
    </div>
  );
}

export type Online = {
  id: string; title: string; hours: number; level?: string; category?: string | null; lessons?: number; trainer?: string | null; done?: number;
};

// the online courses, kept in the same register
export function Courses({ items, from = 0 }: { items: Online[]; from?: number }) {
  const ls = items.some((c) => c.lessons), topic = items.some((c) => c.category); // a suggestion comes without the lessons, a trainer's list without the topic
  return (
    <div className={ls ? "reg on" : "reg on short"}>
      <div className="head" aria-hidden><span>№</span><span>დასახელება</span><span>{topic && "თემა"}</span><span style={{ gridColumn: "4 / 6" }}>საათები</span>{ls && <span>გაკვეთილები</span>}</div>
      {items.map((c, i) => {
        const n = c.lessons ?? 0, done = Math.min(c.done ?? 0, n);
        return (
          <Link key={c.id} href={`/courses/${c.id}`}>
            <span className="mono muted n">{no(from + i + 1)}</span>
            <span className="t">{c.title}{c.trainer && <span className="tiny muted" style={{ display: "block", fontWeight: 400 }}>{c.trainer}</span>}</span>
            <span className="d">{c.category}</span>
            <span className="mono h">{c.hours}</span><Tally n={c.hours} />
            {ls && <span className="p">{done > 0 ? <><Squares total={n} done={done} /><span className="tiny muted" style={{ display: "block" }}>{done >= n ? "დასრულებულია" : `დასრულებულია ${done} / ${n}`}</span></> : n > 0 && <span className="tiny">{n} გაკვეთილი</span>}</span>}
          </Link>
        );
      })}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="empty"><p className="lead">{title}</p>{children}</div>;
}
