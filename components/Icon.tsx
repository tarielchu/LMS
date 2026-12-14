// One set of line icons (24×24, 1.8 stroke) for the whole site.
const P = {
  home: "M4 11.5 12 5l8 6.5M6 10v9h12v-9M10 19v-5h4v5",
  book: "M5 5.5c2.5-1.2 5-1 7 .5 2-1.5 4.5-1.7 7-.5V18c-2.5-1.2-5-1-7 .5-2-1.5-4.5-1.7-7-.5zM12 6v12.5",
  calendar: "M5 6.5h14V19H5zM5 10.5h14M9 4v4M15 4v4",
  library: "M5 5h3v14H5zM10 5h3v14h-3zM15.2 5.6l2.9-.8 3 13.4-2.9.8z",
  rank: "M5 19v-6h4v6M10 19V6h4v13M15 19v-9h4v9M4 19h16",
  user: "M12 12a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM5 20c.6-3.6 3.4-5.6 7-5.6s6.4 2 7 5.6",
  teach: "M4 5h16v10H4zM8 19l4-4 4 4M8 9h5M8 12h8",
  gear: "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM12 4v2.6M12 17.4V20M4 12h2.6M17.4 12H20M6.3 6.3l1.9 1.9M15.8 15.8l1.9 1.9M17.7 6.3l-1.9 1.9M8.2 15.8l-1.9 1.9",
  play: "M8 5.5v13l10-6.5z",
  read: "M7 4h8l4 4v12H7zM14 4v5h5M10 13h6M10 16h6",
  quiz: "M9.5 9.5a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2.9-1.2 1.8M12 17v.1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  exam: "M6 4h12v16H6zM9 9l1.2 1.2L12.5 8M9 15l1.2 1.2 2.3-2.2M15 9.5h1M15 15.5h1",
  check: "M5 12.5 9.5 17 19 7.5",
  lock: "M6.5 11h11v8.5h-11zM9 11V8.5a3 3 0 0 1 6 0V11",
  clock: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 8v4.5l3 2",
  flame: "M12 3.5c.5 3.5 5 5.5 5 10.2A5 5 0 0 1 12 19a5 5 0 0 1-5-5.3c0-2 1-3.2 2.2-4.3.2 1.3.8 2 1.5 2.3-.3-3 .1-5.8 1.3-8.2z",
  cert: "M12 14.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9 13.8 8 20l4-2.2L16 20l-1-6.2",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  down: "m6 9.5 6 6 6-6",
  right: "M5 12h14M13 6l6 6-6 6",
  left: "M19 12H5M11 6l-6 6 6 6",
  up: "M12 19V6M6 11.5 12 5.5l6 6M5 21h14",
  save: "M12 4v12M6.5 11 12 16.5 17.5 11M5 20h14",
  out: "M14 4H6v16h8M11 12h9M16.5 8.5 20 12l-3.5 3.5",
  open: "M9 5H5v14h14v-4M13 5h6v6M19 5l-8.5 8.5",
  pin: "M12 20.5s6-5.5 6-10.3A6 6 0 0 0 6 10.2c0 4.8 6 10.3 6 10.3zM12 12.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  people: "M9 11.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.4-3 2.7-4.6 5.5-4.6s5.1 1.6 5.5 4.6M15.5 11a2.5 2.5 0 1 0 0-5M17 14.6c2 .4 3.3 1.9 3.6 4.4",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4",
  star: "m12 4 2.5 5.2 5.7.7-4.2 3.9 1.1 5.6-5.1-2.7-5.1 2.7L8 13.8 3.8 9.9l5.7-.7z",
  target: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12v.1",
  note: "M5 5h14v9l-5 5H5zM14 19v-5h5M8.5 9h7M8.5 12.5h4",
  chat: "M4.5 5.5h15v10H11L7 19v-3.5H4.5z",
  file: "M7 4h7l4 4v12H7zM14 4v4h4",
  link: "M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1",
  building: "m4 9.5 8-4.5 8 4.5M5.5 9.5V17M10 9.5V17M14 9.5V17M18.5 9.5V17M4 19.5h16",
  compass: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM15.5 8.5l-2 5-5 2 2-5z",
  bolt: "m13 3.5-7 10h5l-1 7 7-10h-5z",
} as const;

export type IconName = keyof typeof P;
export const KIND_ICON: Record<string, IconName> = { video: "play", reading: "read", quiz: "quiz", exam: "exam" };

export default function Icon({ n, size = 20, style }: { n: IconName; size?: number; style?: React.CSSProperties }) {
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden>
      <path d={P[n]} />
    </svg>
  );
}
