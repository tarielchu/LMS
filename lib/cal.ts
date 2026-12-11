// Calendar helpers: Google Calendar link and .ics text for a session.
const z = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export type Sess = { id: string; title: string; starts_at: string; duration_min: number; location: string; course_title: string };

export function gcalUrl(s: Sess, site: string) {
  const a = new Date(s.starts_at), b = new Date(a.getTime() + s.duration_min * 60000);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE", text: `${s.title} · ${s.course_title}`, dates: `${z(a)}/${z(b)}`,
    details: `Emofa LMS: ${site}`, location: s.location,
  })}`;
}

export function ics(s: Sess, site: string) {
  const a = new Date(s.starts_at), b = new Date(a.getTime() + s.duration_min * 60000);
  const esc = (t: string) => t.replace(/[\\,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Emofa LMS//KA", "BEGIN:VEVENT",
    `UID:${s.id}@emofa-lms`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(a)}`, `DTEND:${z(b)}`,
    `SUMMARY:${esc(`${s.title} · ${s.course_title}`)}`, `LOCATION:${esc(s.location)}`, `DESCRIPTION:${esc(site)}`,
    "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:შეხსენება", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
}

export const tbilisi = (iso: string) =>
  new Date(iso).toLocaleString("ka-GE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tbilisi" });
