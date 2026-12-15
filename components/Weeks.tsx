import Link from "next/link";
import { WEEKDAYS, addDays, clock, dayMonth, dayOf, daysBetween, monthName, weekdayNo } from "@/lib/format";

export type Meeting = { id: string; title: string; starts_at: string; location: string };
export type Lane = { id: string; href: string; name: string; meta: string; meetings: Meeting[]; due: string | null; minutes: number };

const DAYS = 21, ROOM = 4; // a caption needs four free days beside its meeting
const at = (i: number) => `${+((i * 100) / DAYS).toFixed(4)}%`;
export const isOnline = (place: string) => !place.trim() || /ონლაინ|online|https?:|zoom|meet|teams|webex/i.test(place);
export const placeName = (place: string) => (!place.trim() ? "ადგილი დაზუსტდება" : isOnline(place) ? "ონლაინ" : place);

// Three weeks of a learner: what has its hour, what can be done at any time, and until when. The ruler above shows where in the year they are.
export default function Weeks({ lanes }: { lanes: Lane[] }) {
  const today = dayOf(new Date().toISOString()), now = weekdayNo(today), from = addDays(today, -now), to = addDays(from, DAYS - 1);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const y = Number(from.slice(0, 4)), year = daysBetween(`${y}-01-01`, `${y + 1}-01-01`);
  const a = +((1000 * daysBetween(`${y}-01-01`, from)) / year).toFixed(2), b = +Math.min(1000, a + (1000 * DAYS) / year).toFixed(2);

  const rows = lanes.map((l) => {
    const by = new Map<number, Meeting[]>();
    l.meetings.forEach((m) => { const i = daysBetween(from, dayOf(m.starts_at)); if (i >= 0 && i < DAYS) by.set(i, [...(by.get(i) ?? []), m]); });
    const idx = [...by.keys()].sort((p, q) => p - q);
    // meetings that stand close together share one caption
    const runs: number[][] = [];
    idx.forEach((i) => { const r = runs[runs.length - 1]; if (r && i - r[r.length - 1] <= ROOM) r.push(i); else runs.push([i]); });
    const says = runs.map((r, k) => {
      const first = r[0], last = r[r.length - 1], before = runs[k - 1], all = r.flatMap((i) => by.get(i)!), places = new Set(all.map((m) => placeName(m.location)));
      const right = (runs[k + 1]?.[0] ?? DAYS) - last - 1, left = before ? first - before[before.length - 1] - 1 - ROOM : first;
      return {
        first, last, right, left, side: right >= ROOM ? "r" : left >= ROOM ? "l" : "",
        what: all.length === 1 ? all[0].title : `${all.length} შეხვედრა`,
        when: `${first === last ? dayMonth(days[first]) : `${dayMonth(days[first])} – ${dayMonth(days[last])}`}${places.size === 1 ? `, ${[...places][0]}` : ""}`,
      };
    });
    const due = l.due ? daysBetween(from, l.due) : null, late = due !== null && due < now;
    return { ...l, dueDay: l.due, by, idx, says, due, late, end: due === null || due >= DAYS ? DAYS : due + 1, band: l.minutes > 0 && !late };
  });

  return (
    <>
      <div className="weeks">
        <div className="yr" aria-hidden>
          {["I", "II", "III", "IV"].map((q, i) => <div key={q}><b>{q}</b><span>{[1, 2, 3].map((m) => <i key={m}>{monthName(`2026-${String(i * 3 + m).padStart(2, "0")}-01`).slice(0, 3)}</i>)}</span></div>)}
        </div>
        <div className="yr-line" aria-hidden><span style={{ left: `${a / 10}%`, width: `${(b - a) / 10}%` }} /></div>
        <svg className="lens" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden><polygon points={`${a},0 ${b},0 1000,100 200,100`} /><path d={`M${a} 0L200 100M${b} 0L1000 100`} /></svg>
        <div className="board">
          <div className="grid-bg" aria-hidden>{days.map((d, i) => weekdayNo(d) > 4 && <i key={d} style={{ left: at(i) }} />)}</div>
          <div className="lane hd">
            <div><h2>სამი კვირა</h2><span className="tiny muted">{dayMonth(from)} – {dayMonth(to)}</span></div>
            <ol aria-label="დღეები">
              {days.map((d, i) => (
                <li key={d} className={i === now ? "now" : ""} aria-label={`${WEEKDAYS[weekdayNo(d)]}, ${dayMonth(d)}${i === now ? ", დღეს" : ""}`}>
                  <b>{i > 0 && i < DAYS - 1 && d.endsWith("-01") ? monthName(d) : ""}</b>{WEEKDAYS[weekdayNo(d)].slice(0, 3)}<br /><span>{Number(d.slice(8))}</span>
                </li>
              ))}
            </ol>
          </div>
          {rows.map((l) => (
            <Link key={l.id} href={l.href} className="lane">
              <span className="who"><b>{l.name}</b><span className="tiny muted">{l.meta}</span></span>
              <span className={l.idx.length ? "track" : "track thin"}>
                {l.idx.map((i) => {
                  const ms = l.by.get(i)!, t = ms.map((m) => clock(m.starts_at));
                  return (
                    <span key={i} className={`mt ${ms.every((m) => isOnline(m.location)) ? "" : "room"}`} style={{ left: at(i) }} title={ms.map((m) => `${dayMonth(days[i])}, ${clock(m.starts_at)}: ${m.title}, ${placeName(m.location)}`).join("\n")}>
                      <span>{t[0]}</span>{t.length > 1 && <span>{t.length === 2 ? t[1] : `+${t.length - 1}`}</span>}
                    </span>
                  );
                })}
                {l.says.map((s) => s.side && (
                  <span key={s.first} className={`mt-say ${s.side === "l" ? "l" : ""}`} style={s.side === "r" ? { left: at(s.last + 1), width: at(s.right) } : { right: at(DAYS - s.first), width: at(s.left) }}><b>{s.what}</b>{s.when}</span>
                ))}
                {l.band && <span className="self" style={{ left: at(now), width: at(l.end - now) }}>{l.end - now >= 8 && <span>{l.minutes} წუთი დამოუკიდებლად</span>}</span>}
                {l.due !== null && !l.late && l.due < DAYS && <span className="end-line" style={{ left: at(l.end) }} aria-hidden />}
                {l.due !== null && (l.late
                  ? <span className="end-say" style={{ left: at(now), background: "var(--bad)" }}>ვადა გავიდა: {dayMonth(l.dueDay!)}</span>
                  : <span className="end-say" style={l.due <= DAYS - 6 ? { left: at(l.end) } : { right: at(DAYS - l.end) }}>ვადა: {dayMonth(l.dueDay!)}</span>)}
                {!l.idx.length && !l.band && l.due === null && <span className="tiny muted" style={{ position: "absolute", left: at(now), top: 30, paddingInlineStart: 14 }}>ამ სამ კვირაში შეხვედრა და ვადა არ არის</span>}
              </span>
            </Link>
          ))}
          <div className="now-line" aria-hidden><i style={{ left: at(now) }} /></div>
        </div>
      </div>

      <div className="weeks-m">
        <h2>სამი კვირა</h2>
        <ol aria-label="დღეები">
          {WEEKDAYS.map((w) => <li key={w} className="wd" aria-hidden>{w.slice(0, 3)}</li>)}
          {days.map((d, i) => (
            <li key={d} className={[i === now && "now", weekdayNo(d) > 4 && "off"].filter(Boolean).join(" ")} aria-label={`${WEEKDAYS[weekdayNo(d)]}, ${dayMonth(d)}`}>
              <b>{Number(d.slice(8))}</b>
              {rows.map((l) => (
                <span key={l.id}>
                  {l.by.get(i)?.map((m) => <span key={m.id} className={`mk ${isOnline(m.location) ? "" : "room"}`} title={`${m.title}, ${placeName(m.location)}`}>{clock(m.starts_at)}</span>)}
                  {l.due === i && <span className="mk end" title={l.name}>ვადა</span>}
                </span>
              ))}
            </li>
          ))}
        </ol>
      </div>
      <ul className="legend">
        <li><i className="room" />აუდიტორიაში</li>
        <li><i />ონლაინ</li>
        <li className="self-li"><i className="self-k" />დამოუკიდებლად, ვადამდე ნებისმიერ დროს</li>
        <li><i className="now-k" />დღეს</li>
        <li><i className="due-k" />ვადა</li>
      </ul>
    </>
  );
}
