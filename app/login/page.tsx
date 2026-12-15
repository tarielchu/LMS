import type { Metadata } from "next";
import Link from "next/link";
import { signIn, signUp, signInWithGoogle, requestReset } from "./actions";
import SubmitButton from "@/components/SubmitButton";
import Icon from "@/components/Icon";
import { erpReady } from "@/lib/erp";

export const metadata: Metadata = { title: "შესვლა" };

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; error?: string; info?: string; next?: string }>;
}) {
  const { mode, error, info, next = "/" } = await searchParams;
  const register = mode === "register", forgot = mode === "forgot";
  const link = (m?: string) => `/login?${new URLSearchParams({ ...(m && { mode: m }), ...(next !== "/" && { next }) })}`;
  return (
    <section className="sign">
      <div>
        <p className="title" style={{ maxWidth: "14ch", margin: 0, fontSize: "clamp(32px,4.4vw,62px)" }}>თქვენი პროფესიული განვითარების ჩანაწერი</p>
        <ul>
          <li><b>ჩანაწერი</b><span>დასრულებული ტრენინგები და დადასტურებული საათები ერთ ადგილას.</span></li>
          <li><b>სამი კვირა</b><span>შეხვედრები, ვადები და გაკვეთილები, რომლებსაც თქვენთვის მოსახერხებელ დროს გაივლით.</span></li>
          <li><b>სერტიფიკატი</b><span>ნომრითა და QR კოდით: მის ნამდვილობას ნებისმიერი შეამოწმებს.</span></li>
        </ul>
      </div>
      <div className="form pane">
        <div>
          <h1 style={{ marginBottom: 12, fontSize: "clamp(30px,3.2vw,42px)" }}>{forgot ? "პაროლის აღდგენა" : register ? "რეგისტრაცია" : "შესვლა"}</h1>
          {error && <div className="notice bad" role="alert">{error}</div>}
          {info && <div className="notice" role="status">{info}</div>}
          {forgot ? (
            <form action={requestReset}>
              <p className="muted" style={{ margin: 0 }}>ჩაწერეთ ელფოსტა და გამოგიგზავნით ბმულს ახალი პაროლის დასაყენებლად.</p>
              <label htmlFor="email">ელფოსტა</label>
              <input id="email" name="email" type="email" required autoComplete="email" />
              <SubmitButton className="big wide" style={{ marginTop: 18 }}>ბმულის გაგზავნა</SubmitButton>
              <p style={{ marginTop: 16 }}><Link href="/login">შესვლაზე დაბრუნება</Link></p>
            </form>
          ) : (
            <>
              {!register && erpReady() && (
                <>
                  <p className="muted small" style={{ margin: "10px 0 8px" }}>აკადემიის თანამშრომელი ხართ? შედით იმავე ანგარიშით, რომლითაც ERP-ში შედიხართ.</p>
                  <a className="btn big wide" href={`/auth/erp/start?next=${encodeURIComponent(next)}`}><Icon n="building" />ERP ანგარიშით შესვლა</a>
                  <div className="or">ან ელფოსტით</div>
                </>
              )}
              {register && <p className="muted" style={{ margin: 0 }}>რეგისტრაცია უფასოა და ყველასთვის ღიაა. თუ აკადემიის ტრენინგზე ხართ ჩაწერილი, მიუთითეთ ის ელფოსტა, რომელიც აკადემიას მიეცით: ტრენინგი თქვენს გვერდზე თავისით გამოჩნდება.</p>}
              <form action={register ? signUp : signIn}>
                <input type="hidden" name="next" value={next} />
                {register && (
                  <>
                    <label htmlFor="full_name">სახელი და გვარი</label>
                    <input id="full_name" name="full_name" required autoComplete="name" />
                  </>
                )}
                <label htmlFor="email">ელფოსტა</label>
                <input id="email" name="email" type="email" required autoComplete="email" />
                <div className="row between" style={{ margin: "14px 0 5px" }}>
                  <label htmlFor="password" style={{ margin: 0 }}>პაროლი{register && " (მინიმუმ 8 სიმბოლო)"}</label>
                  {!register && <Link href="/login?mode=forgot" className="more small">დაგავიწყდათ?</Link>}
                </div>
                <input id="password" name="password" type="password" required minLength={8} autoComplete={register ? "new-password" : "current-password"} />
                <SubmitButton className={register || !erpReady() ? "big wide" : "big wide ghost"} style={{ marginTop: 18 }}>{register ? "ანგარიშის შექმნა" : "შესვლა"}</SubmitButton>
              </form>
              {process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1" && (
                <form action={signInWithGoogle} style={{ marginTop: 10 }}>
                  <input type="hidden" name="next" value={next} />
                  <SubmitButton className="ghost wide">
                    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                    Google-ით შესვლა
                  </SubmitButton>
                </form>
              )}
              <p style={{ marginTop: 18 }}>
                {register ? "უკვე გაქვთ ანგარიში? " : "ანგარიში არ გაქვთ? "}
                <Link href={register ? link() : link("register")}>{register ? "შედით" : "დარეგისტრირდით"}</Link>
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
