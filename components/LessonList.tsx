import Link from "next/link";
import Icon from "./Icon";
import { KIND_LABEL } from "@/lib/format";

type L = { id: string; title: string; kind: string; duration_min: number; is_preview: boolean };
export const freeLook = (l: L) => l.is_preview && l.kind !== "quiz" && l.kind !== "exam";

// the programme: a row for each lesson, with a square that is filled once the lesson is done
export default function LessonList({ course, lessons, done, open, now, tags = false }: {
  course: string; lessons: L[]; done: Set<string>; open: (l: L) => boolean; now?: string; tags?: boolean;
}) {
  return (
    <ol className="lessons">
      {lessons.map((l, i) => {
        const d = done.has(l.id), can = open(l), state = d ? "დასრულებულია" : l.id === now ? "ახლა გახსნილია" : "";
        const row = (
          <>
            <span className="mono">{i + 1}</span>
            <span className="t">
              <b>{l.title}</b>
              <span className="small muted">{KIND_LABEL[l.kind]}{state && `, ${state}`}{tags && freeLook(l) && ", ღიაა ჩარიცხვამდეც"}</span>
            </span>
            <span className="small muted" style={{ whiteSpace: "nowrap" }}><span className="num">{l.duration_min}</span> წთ</span>
            {can ? <span className={`sq ${d ? "d" : ""}`} aria-hidden /> : <Icon n="lock" size={15} />}
          </>
        );
        return (
          <li key={l.id}>
            {can ? <Link href={`/courses/${course}/lessons/${l.id}`} className={l.id === now ? "on" : ""} aria-current={l.id === now ? "step" : undefined}>{row}</Link> : <span className="shut">{row}</span>}
          </li>
        );
      })}
    </ol>
  );
}
