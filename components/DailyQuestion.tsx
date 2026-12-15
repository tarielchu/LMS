"use client";

import { useState, useTransition } from "react";
import { answerDaily } from "@/app/actions";

type DQ = { id: string; prompt: string; options: string[]; course: string; answered: boolean; correct: boolean | null; correct_index: number | null };

export default function DailyQuestion({ q }: { q: DQ }) {
  const [state, setState] = useState<{ picked: number | null; correct: boolean | null; ci: number | null }>({
    picked: null, correct: q.answered ? q.correct : null, ci: q.correct_index,
  });
  const [pending, start] = useTransition();
  const done = state.correct !== null;
  return (
    <div className="pane">
      <div className="sec-head" style={{ marginBottom: 2 }}><h2>დღის კითხვა</h2><span className="tag">+10 XP</span></div>
      <span className="small muted">{q.course}</span>
      <p style={{ fontWeight: 600, margin: "10px 0 4px" }}>{q.prompt}</p>
      {q.options.map((o, i) => (
        <button key={i} type="button" disabled={done || pending}
          className={`opt ${state.picked === i ? "sel" : ""} ${done && state.ci === i ? "ok" : ""} ${done && state.picked === i && !state.correct ? "no" : ""}`}
          onClick={() => {
            setState((s) => ({ ...s, picked: i }));
            start(async () => {
              const r = await answerDaily(q.id, i);
              if (r && !("error" in r)) setState({ picked: i, correct: r.correct, ci: r.correct_index });
            });
          }}>
          <span className="k" aria-hidden>{["ა", "ბ", "გ", "დ", "ე", "ვ"][i] ?? i + 1}</span>{o}
        </button>
      ))}
      {done && <div className={`notice ${state.correct ? "ok" : "bad"}`} aria-live="polite">{state.correct ? "სწორია! +10 XP. ხვალ ახალი კითხვა დაგხვდებათ." : "ეს პასუხი არ არის სწორი. სწორი მწვანედ არის მონიშნული."}</div>}
    </div>
  );
}
