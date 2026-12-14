// Plain text from the ERP or from a trainer: lines that begin with a bullet or a dash become a list, "1." becomes a numbered row.
export default function Prose({ text, full = false }: { text: string; full?: boolean }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) out.push(<ul key={out.length}>{list.map((x, i) => <li key={i}>{x}</li>)}</ul>); list = []; };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const b = line.match(/^[•●▪◦·*–—-]\s*(.+)$/);
    if (b) { list.push(b[1]); continue; }
    flush();
    const n = line.match(/^(\d{1,2})[.)]\s*(.+)$/);
    out.push(n ? <div key={out.length} className="np"><span>{n[1]}</span><b>{n[2]}</b></div> : <p key={out.length}>{line}</p>);
  }
  flush();
  return <div className={full ? "prose full" : "prose"}>{out}</div>;
}
