"use client";

import { useEffect, useRef, useState } from "react";
import { saveNote } from "../../actions";

// Personal notes for a lesson, saved automatically a moment after typing stops.
export default function Notes({ lessonId, initial }: { lessonId: string; initial: string }) {
  const [text, setText] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);
  const unsaved = useRef<string | null>(null);
  useEffect(() => () => { if (unsaved.current !== null) void saveNote(lessonId, unsaved.current); }, [lessonId]);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (t.current) clearTimeout(t.current);
    setState("saving");
    unsaved.current = text;
    t.current = setTimeout(async () => {
      const r = await saveNote(lessonId, text);
      if (!("error" in r) && unsaved.current === text) unsaved.current = null;
      setState("error" in r ? "error" : "saved");
    }, 800);
    return () => { if (t.current) clearTimeout(t.current); };
  }, [text, lessonId]);
  return (
    <div className="pane">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h3 style={{ margin: 0 }}>📝 ჩემი ჩანიშვნები</h3>
        <span className="small muted" aria-live="polite">
          {state === "saving" ? "ინახება…" : state === "saved" ? "შენახულია ✓" : state === "error" ? "ვერ შეინახა" : ""}
        </span>
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="მნიშვნელოვანი მომენტები, კითხვები… მხოლოდ შენ ხედავ."
        aria-label="ჩანიშვნები" style={{ marginTop: 10 }} />
    </div>
  );
}
