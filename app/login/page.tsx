import Link from "next/link";
import { signIn, signUp, signInWithGoogle, requestReset } from "./actions";
import SubmitButton from "@/components/SubmitButton";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; error?: string; info?: string; next?: string }>;
}) {
  const { mode, error, info, next = "/" } = await searchParams;
  const register = mode === "register";
  const link = (m?: string) => `/login?${new URLSearchParams({ ...(m && { mode: m }), ...(next !== "/" && { next }) })}`;
  if (mode === "forgot")
    return (
      <section className="band">
        <div className="wrap" style={{ maxWidth: 460, paddingBlock: 20 }}>
          <form className="pane" action={requestReset}>
            <h1 style={{ fontSize: 30 }}>პაროლის აღდგენა</h1>
            <p className="muted small">ჩაწერე ელ. ფოსტა და გამოგიგზავნით ბმულს ახალი პაროლის დასაყენებლად.</p>
            {error && <div className="notice bad">{error}</div>}
            <label htmlFor="email">ელ. ფოსტა</label>
            <input id="email" name="email" type="email" required autoComplete="email" />
            <div className="row" style={{ marginTop: 16 }}>
              <SubmitButton className="acc">ბმულის გაგზავნა</SubmitButton>
              <Link href="/login" className="small">უკან შესვლაზე</Link>
            </div>
          </form>
        </div>
      </section>
    );
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 460, paddingBlock: 20 }}>
        <div className="pane">
          <h1 style={{ fontSize: 30 }}>{register ? "რეგისტრაცია" : "შესვლა"}</h1>
          <p className="muted small">
            პლატფორმა ღიაა ნებისმიერი მსურველისთვის. რეგისტრაცია უფასოა.
            {mode === "register" && " თუ აკადემიის ტრენინგზე ხარ ჩაწერილი, მიუთითე ის ელფოსტა, რომელიც აკადემიას მიეცი: ტრენინგი შენს გვერდზე თავად გამოჩნდება."}
          </p>
          {error && <div className="notice bad">{error}</div>}
          {info && <div className="notice">{info}</div>}
          <form action={register ? signUp : signIn}>
            <input type="hidden" name="next" value={next} />
            {register && (
              <>
                <label htmlFor="full_name">სახელი და გვარი</label>
                <input id="full_name" name="full_name" required autoComplete="name" />
              </>
            )}
            <label htmlFor="email">ელ. ფოსტა</label>
            <input id="email" name="email" type="email" required autoComplete="email" />
            <label htmlFor="password">პაროლი</label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete={register ? "new-password" : "current-password"}
            />
            {!register && <div style={{ textAlign: "end", marginTop: 6 }}><Link href="/login?mode=forgot" className="small">დაგავიწყდა პაროლი?</Link></div>}
            <div className="row" style={{ marginTop: 16 }}>
              <SubmitButton className="acc">
                {register ? "ანგარიშის შექმნა" : "შესვლა"}
              </SubmitButton>
              <Link href={register ? link() : link("register")} className="small">
                {register ? "უკვე გაქვს ანგარიში? შედი" : "არ გაქვს ანგარიში? დარეგისტრირდი"}
              </Link>
            </div>
          </form>
          {process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1" && (
          <form action={signInWithGoogle} style={{ marginTop: 16 }}>
            <input type="hidden" name="next" value={next} />
            <SubmitButton className="ghost" style={{ width: "100%" }}>
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Google-ით შესვლა
            </SubmitButton>
          </form>
          )}
        </div>
      </div>
    </section>
  );
}
