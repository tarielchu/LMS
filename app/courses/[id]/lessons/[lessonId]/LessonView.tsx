"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { completeLesson, submitQuiz, startExam } from "../../actions";

type Lesson = { id: string; title: string; kind: string; body: string; video_url: string | null; pass_pct: number };
type Q = { id: string; prompt: string; options: string[] };

// YouTube / Vimeo links become embeds; anything else plays in a <video> tag.
function embedUrl(url: string) {
  const yt = url.match(/(?:youtu\.be\/|v=)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
}

export default function LessonView({ lesson, questions, done, nextHref }: {
  lesson: Lesson; questions: Q[]; done: boolean; nextHref: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [correct, setCorrect] = useState<number[] | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const report = (r: { error?: string; passed?: boolean; xp?: number; certificate?: string | null; score_pct?: number }) => {
    if (r.error) return setMsg({ text: r.error, bad: true });
    if (r.passed === false) return setMsg({ text: `შედეგი ${r.score_pct}%. გამსვლელი ზღვარია ${lesson.pass_pct}%. სცადე თავიდან.`, bad: true });
    const parts = [r.score_pct != null ? `შედეგი ${r.score_pct}%` : "გაკვეთილი გავლილია", r.xp ? `+${r.xp} XP` : ""];
    if (r.certificate) parts.push(`კურსი დასრულდა! სერტიფიკატი ${r.certificate}`);
    setMsg({ text: parts.filter(Boolean).join(" · ") });
    router.refresh();
  };

  const finish = () => start(async () => report(await completeLesson(lesson.id)));

  if (lesson.kind === "video") {
    const emb = lesson.video_url ? embedUrl(lesson.video_url) : null;
    return (
      <div>
        <div className="player">
          {emb ? <iframe src={emb} allow="fullscreen; picture-in-picture" title={lesson.title} />
            : lesson.video_url ? <video src={lesson.video_url} controls onEnded={() => !done && finish()} />
            : <p style={{ color: "#fff", padding: 20 }}>ვიდეო ჯერ არ არის ატვირთული.</p>}
        </div>
        {lesson.body && <p style={{ whiteSpace: "pre-wrap" }}>{lesson.body}</p>}
        <Footer done={done} pending={pending} onDone={finish} label="ვიდეო ვნახე" msg={msg} nextHref={nextHref} />
      </div>
    );
  }

  if (lesson.kind === "reading") {
    return (
      <div>
        <article className="pane" style={{ whiteSpace: "pre-wrap", maxWidth: "75ch" }}>{lesson.body}</article>
        <Footer done={done} pending={pending} onDone={finish} label="წავიკითხე" msg={msg} nextHref={nextHref} />
      </div>
    );
  }

  if (lesson.kind === "exam") {
    const testingUrl = process.env.NEXT_PUBLIC_TESTING_URL;
    return (
      <div className="pane">
        <p>ეს არის ოფიციალური გამოცდა ტესტირების პლატფორმაზე. მიიღე პირადი კოდი, შედი პლატფორმაზე და შეიყვანე იგი. შედეგი ავტომატურად დაბრუნდება შენს პროფილში.</p>
        {done ? <p className="notice">გამოცდა ჩაბარებულია.</p> : code ? (
          <div className="notice">
            შენი კოდი: <b style={{ fontSize: 22, letterSpacing: 1 }}>{code}</b>
            {testingUrl && <div style={{ marginTop: 10 }}><a className="btn acc" href={testingUrl} target="_blank" rel="noreferrer">ტესტირების პლატფორმის გახსნა</a></div>}
          </div>
        ) : (
          <button className="acc" disabled={pending} onClick={() => start(async () => {
            const r = await startExam(lesson.id);
            if ("code" in r && r.code) setCode(r.code); else setMsg({ text: r.error ?? "შეცდომა", bad: true });
          })}>გამოცდის კოდის მიღება</button>
        )}
        {msg && <div className={`notice ${msg.bad ? "bad" : ""}`}>{msg.text}</div>}
      </div>
    );
  }

  // quiz
  const ready = answers.every((a) => a >= 0);
  return (
    <div className="pane">
      <p className="muted small">გამსვლელი ზღვარი {lesson.pass_pct}%.</p>
      {questions.map((q, k) => (
        <div key={q.id} style={{ margin: "18px 0" }}>
          <b>{k + 1}. {q.prompt}</b>
          {q.options.map((o, j) => (
            <button key={j} type="button"
              className={`opt ${answers[k] === j ? "sel" : ""} ${correct && correct[k] === j ? "ok" : ""}`}
              aria-pressed={answers[k] === j}
              onClick={() => { setCorrect(null); setAnswers((a) => a.map((x, i) => (i === k ? j : x))); }}>
              {o}
            </button>
          ))}
        </div>
      ))}
      <button className="acc" disabled={!ready || pending} onClick={() => start(async () => {
        const r = await submitQuiz(lesson.id, answers);
        if ("correct" in r && r.correct) setCorrect(r.correct);
        report(r);
      })}>პასუხების გაგზავნა</button>
      {msg && <div className={`notice ${msg.bad ? "bad" : ""}`}>{msg.text}</div>}
      {(done || (msg && !msg.bad)) && <Link className="btn ghost" href={nextHref}>შემდეგი →</Link>}
    </div>
  );
}

function Footer({ done, pending, onDone, label, msg, nextHref }: {
  done: boolean; pending: boolean; onDone: () => void; label: string;
  msg: { text: string; bad?: boolean } | null; nextHref: string;
}) {
  return (
    <div style={{ marginTop: 16 }}>
      <div className="row">
        {!done && <button className="acc" disabled={pending} onClick={onDone}>{label}</button>}
        {done && <span className="tag">გავლილია</span>}
        <Link className="btn ghost" href={nextHref}>შემდეგი →</Link>
      </div>
      {msg && <div className={`notice ${msg.bad ? "bad" : ""}`}>{msg.text}</div>}
    </div>
  );
}
