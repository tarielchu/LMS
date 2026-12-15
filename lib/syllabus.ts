// The topics of an academy's syllabus (the ERP's catalogue) as the lessons of an online course.
// A plain list: each topic is a lesson. Topics under headings („შეხვედრა 1“, „დღე I“, „მოგების გადასახადი — 5 სთ“):
// each heading is a lesson and its topics are the lesson's text. List marks go, and so do the hours after a dash
// („— 3 სთ“, „— 20 წთ“, also „· ტრენერი: …“ after them) and a closing „;“, „:“, „,“ or „.“.
export type Syllabus = { title?: string; goal?: string; audience?: string; outcomes?: string; topics?: string }[];
export type Planned = { title: string; body: string };

const MARK = /^\s*(?:[-–—•*●▪·]|\d{1,2}[.)])\s*/;
const clean = (s: string) => s
  .replace(MARK, "")
  .replace(/\s*[—–-]\s*\d+(?:[.,]\d+)?\s*(?:სთ|საათი|წთ|წუთი)\.?(?:\s*·.*)?$/, "")
  .replace(/[\s;:,.]+$/, "")
  .trim();

export function syllabusLessons(syllabus: Syllabus | null | undefined): Planned[] {
  const groups: { head: string | null; items: string[] }[] = [];
  for (const s of syllabus ?? []) {
    let cur: (typeof groups)[number] | null = null;
    for (const raw of (s.topics ?? "").split(/\r?\n/)) {
      if (!raw.trim()) continue;
      const t = clean(raw);
      if (t.length < 2) continue;
      if (MARK.test(raw)) {
        if (!cur) groups.push(cur = { head: null, items: [] });
        cur.items.push(t);
      } else groups.push(cur = { head: t, items: [] });
    }
  }
  // headings count when at least two of them hold two topics or more, and such are not fewer than the others: the ends
  // of lines broken in two (a copied PDF) look like headings with one topic under them
  const full = groups.filter((g) => g.head && g.items.length >= 2).length, thin = groups.filter((g) => g.head && g.items.length < 2).length;
  const modules = full >= 2 && full >= thin;
  const anyItem = groups.some((g) => g.items.length);
  const out: Planned[] = [];
  for (const g of groups) {
    if (modules && g.head) out.push({ title: g.head, body: g.items.map((i) => `- ${i}`).join("\n") });
    else {
      if (g.head && !anyItem) out.push({ title: g.head, body: "" }); // no list at all: every line is a topic
      for (const i of g.items) out.push({ title: i, body: "" });
    }
  }
  const seen = new Set<string>();
  return out.filter((l) => !seen.has(l.title) && seen.add(l.title)).map((l) => ({ ...l, title: l.title.slice(0, 200) })).slice(0, 40);
}
