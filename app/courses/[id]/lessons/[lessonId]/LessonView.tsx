"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { completeLesson, submitQuiz, startExam } from "../../actions";
import VideoPlayer from "./VideoPlayer";
import Icon from "@/components/Icon";
import { GAME } from "@/lib/format";

type Lesson = { id: string; title: string; kind: string; body: string; video_url: string | null; pass_pct: number; quiz_role?: string | null };
type Q = { id: string; prompt: string; options: string[] };

const LETTERS = ["ა", "ბ", "გ", "დ", "ე", "ვ", "ზ", "თ"];

// YouTube / Vimeo links become embeds; anything else plays in a <video> tag.
function embedUrl(url: string) {
  const yt = url.match(/(?:youtu\.be\/|[?&]v=|youtube(?:-nocookie)?\.com\/(?:shorts|live|embed)\/)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
}

export default function LessonView({ lesson, questions, done, nextHref, prevHref = null, preview = false, staff = false, result = null, last = false }: {
  lesson: Lesson; questions: Q[]; done: boolean; nextHref: string; prevHref?: string | null; preview?: boolean;
  staff?: boolean; result?: { pct: number; passed: boolean } | null; last?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [correct, setCorrect] = useState<number[] | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const report = (r: { error?: string; passed?: boolean; xp?: number; certificate?: string | null; score_pct?: number }) => {
    if (r.error) return setMsg({ text: r.error, bad: true });
    if (r.passed === false) return setMsg({ text: `შედეგი ${r.score_pct}%. გამსვლელი ზღვარია ${lesson.pass_pct}%. გადახედეთ მასალას და სცადეთ თავიდან.`, bad: true });
    const parts = [r.score_pct != null ? `შედეგი ${r.score_pct}%` : "გაკვეთილი დასრულებულია", GAME && r.xp ? `+${r.xp} XP` : ""];
    if (r.certificate) parts.push(`ტრენინგი დასრულებულია, სერტიფიკატის ნომერია ${r.certificate}`);
    setMsg({ text: parts.filter(Boolean).join(". ") });
    router.refresh();
  };

  const note = msg && <div className={`notice ${msg.bad ? "bad" : "ok"}`} role="status">{msg.text}</div>;
  // the step bar: back, the lesson's own action, on
  const steps = (action: React.ReactNode, on = true) => (
    <div className="step">
      {prevHref && <Link className="btn ghost" href={prevHref}><Icon n="left" size={18} />წინა</Link>}
      {action}
      {done && <span className="tag ok"><Icon n="check" size={15} />დასრულებულია</span>}
      {on && !preview && <Link className={done || staff || (msg && !msg.bad) ? "btn push" : "btn ghost push"} href={nextHref}>{last ? "ტრენინგის გვერდი" : "შემდეგი გაკვეთილი"}<Icon n="right" size={18} /></Link>}
    </div>
  );
  const mark = (label: string) => !done && !preview && !staff && <button disabled={pending} onClick={finish}>{pending ? <span className="spin" aria-hidden /> : <Icon n="check" size={18} />}{label}</button>;

  const finish = () => start(async () => report(await completeLesson(lesson.id)));

  if (lesson.kind === "video") {
    const emb = lesson.video_url ? embedUrl(lesson.video_url) : null;
    return (
      <div>
        {!emb && lesson.video_url ? <VideoPlayer src={lesson.video_url} lessonId={lesson.id} onEnded={() => { if (!done && !preview && !staff) finish(); }} /> :
        <div className="player">
          {emb ? <iframe src={emb} allow="fullscreen; picture-in-picture" title={lesson.title} />
            : null}
          {!emb && !lesson.video_url && <div className="none">ვიდეო ჯერ არ არის ატვირთული.</div>}
        </div>}
        {lesson.body && <p style={{ whiteSpace: "pre-wrap", maxWidth: "70ch" }}>{lesson.body}</p>}
        {note}
        {steps(mark("ვიდეოს დასრულება"))}
      </div>
    );
  }

  if (lesson.kind === "reading") {
    return (
      <div>
        <article className="work read"><div>{lesson.body}</div></article>
        {note}
        {steps(mark("გაკვეთილის დასრულება"))}
      </div>
    );
  }

  if (lesson.kind === "exam") {
    const testingUrl = process.env.NEXT_PUBLIC_TESTING_URL;
    return (
      <div>
        <div className="work">
          <p style={{ marginTop: 0 }}>ოფიციალური გამოცდა ტესტირების პლატფორმაზე ტარდება. აიღეთ პირადი კოდი, გახსენით პლატფორმა და კოდი იქ ჩაწერეთ. შედეგი აქ თავისით დაბრუნდება.</p>
          {result && !done && <div className="notice">ბოლო შედეგი: <b>{result.pct}%</b>. {result.passed ? "" : "გამოცდა ჯერ ჩაბარებული არ არის, ან ღია პასუხები ჯერ არ შეფასებულა."}</div>}
          {done ? <div className="notice ok">გამოცდა ჩაბარებულია{result ? `: ${result.pct}%` : ""}.</div> : staff ? null : code ? (
            <div className="notice" role="status">
              <span className="small">თქვენი კოდი</span>
              <b className="code">{code}</b>
              {testingUrl && <a className="btn" style={{ marginTop: 10 }} href={testingUrl} target="_blank" rel="noreferrer">ტესტირების პლატფორმის გახსნა<Icon n="open" size={18} /></a>}
            </div>
          ) : (
            <button disabled={pending} onClick={() => start(async () => {
              const r = await startExam(lesson.id);
              if ("code" in r && r.code) setCode(r.code); else setMsg({ text: r.error ?? "კოდი ვერ გაიცა. სცადეთ თავიდან.", bad: true });
            })}>{pending && <span className="spin" aria-hidden />}გამოცდის კოდის მიღება</button>
          )}
          {note}
        </div>
        {steps(null)}
      </div>
    );
  }

  // quiz
  if (!questions.length) return <div className="pane"><p className="muted">ტრენერს ამ ქვიზში კითხვები ჯერ არ დაუმატებია.</p></div>;
  const left = answers.filter((a) => a < 0).length, over = done || staff || !!(msg && !msg.bad);
  return (
    <div>
      <div className="work">
        <p className="muted small" style={{ margin: 0 }}>
          {lesson.quiz_role === "pre" ? "საწყისი ტესტი ზომავს, რა იცით ტრენინგის დაწყებამდე. შედეგი დასრულებაზე არ მოქმედებს, უპასუხეთ ისე, როგორც იცით."
            : `${questions.length} კითხვა. გამსვლელი ზღვარი ${lesson.pass_pct}%.`}
        </p>
        {questions.map((q, k) => (
          <div key={q.id} className="q" role="group" aria-labelledby={`q${k}`}>
            <b id={`q${k}`}>{k + 1}. {q.prompt}</b>
            {q.options.map((o, j) => (
              <button key={j} type="button"
                className={`opt ${answers[k] === j ? "sel" : ""} ${correct && correct[k] === j ? "ok" : ""}`}
                aria-pressed={answers[k] === j}
                onClick={() => { setCorrect(null); setAnswers((a) => a.map((x, i) => (i === k ? j : x))); }}>
                <span className="k" aria-hidden>{LETTERS[j] ?? j + 1}</span>{o}
              </button>
            ))}
          </div>
        ))}
        {note}
        {!staff && (
          <div className="row">
            <button disabled={left > 0 || pending} onClick={() => start(async () => {
              const r = await submitQuiz(lesson.id, answers);
              if ("correct" in r && r.correct) setCorrect(r.correct);
              report(r);
            })}>{pending && <span className="spin" aria-hidden />}პასუხების გაგზავნა</button>
            {left > 0 && <span className="small muted">უპასუხოდ დარჩა {left} კითხვა.</span>}
          </div>
        )}
      </div>
      {steps(null, over)}
    </div>
  );
}
