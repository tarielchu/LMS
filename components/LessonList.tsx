import Link from "next/link";
import Icon, { KIND_ICON } from "./Icon";
import { KIND_LABEL } from "@/lib/format";

type L = { id: string; title: string; kind: string; duration_min: number; is_preview: boolean };
export const freeLook = (l: L) => l.is_preview && l.kind !== "quiz" && l.kind !== "exam";

// the programme: the lessons one after another, joined by a line that fills as they are done
export default function LessonList({ course, lessons, done, open, now, tags = false }: {
  course: string; lessons: L[]; done: Set<string>; open: (l: L) => boolean; now?: string; tags?: boolean;
}) {
  const next = lessons.find((l) => !done.has(l.id))?.id;
  return (
    <ol className="lessons">
      {lessons.map((l, i) => {
        const d = done.has(l.id), can = open(l);
        const row = (
          <>
            <span className={`dot ${d ? "d" : l.id === next && can ? "n" : ""}`}>{d ? <Icon n="check" size={17} /> : can ? i + 1 : <Icon n="lock" size={15} />}</span>
            <span className="t">
              <b>{l.title}</b>
              <span className="small muted">{KIND_LABEL[l.kind]}, {l.duration_min} წთ</span>
            </span>
            {tags && freeLook(l) ? <span className="tag">უფასოდ სანახავი</span> : <Icon n={KIND_ICON[l.kind] ?? "read"} size={18} />}
          </>
        );
        return (
          <li key={l.id} className={d ? "d" : ""}>
            {can ? <Link href={`/courses/${course}/lessons/${l.id}`} className={l.id === now ? "on" : ""} aria-current={l.id === now ? "step" : undefined}>{row}</Link> : <span className="shut">{row}</span>}
          </li>
        );
      })}
    </ol>
  );
}
