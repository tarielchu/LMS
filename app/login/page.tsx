import Link from "next/link";
import { signIn, signUp, signInWithGoogle } from "./actions";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; error?: string; info?: string; next?: string }>;
}) {
  const { mode, error, info, next = "/" } = await searchParams;
  const register = mode === "register";
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 460 }}>
        <div className="pane">
          <h1 style={{ fontSize: 30 }}>{register ? "რეგისტრაცია" : "შესვლა"}</h1>
          <p className="muted small">
            პლატფორმა ღიაა ნებისმიერი მსურველისთვის. აკადემიის თანამშრომლებს შეუძლიათ შევიდნენ Google ანგარიშით.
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
            <div className="row" style={{ marginTop: 16 }}>
              <button type="submit" className="acc">
                {register ? "ანგარიშის შექმნა" : "შესვლა"}
              </button>
              <Link href={register ? "/login" : "/login?mode=register"} className="small">
                {register ? "უკვე გაქვს ანგარიში? შედი" : "არ გაქვს ანგარიში? დარეგისტრირდი"}
              </Link>
            </div>
          </form>
          <form action={signInWithGoogle} style={{ marginTop: 16 }}>
            <input type="hidden" name="next" value={next} />
            <button type="submit" className="ghost" style={{ width: "100%" }}>
              Google-ით შესვლა
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
