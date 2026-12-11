import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import SubmitButton from "@/components/SubmitButton";
import { updatePassword } from "../login/actions";

export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { user } = await getMe();
  if (!user) redirect(`/login?mode=forgot&error=${encodeURIComponent("ბმული ვადაგასულია. მოითხოვე ახალი.")}`);
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 460, paddingBlock: 20 }}>
        <form className="pane" action={updatePassword}>
          <h1 style={{ fontSize: 30 }}>ახალი პაროლი</h1>
          <p className="muted small">{user.email}</p>
          {error && <div className="notice bad">{error}</div>}
          <label htmlFor="password">ახალი პაროლი</label>
          <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
          <label htmlFor="password2">გაიმეორე პაროლი</label>
          <input id="password2" name="password2" type="password" minLength={8} required autoComplete="new-password" />
          <SubmitButton className="acc" style={{ marginTop: 16 }}>შენახვა</SubmitButton>
        </form>
      </div>
    </section>
  );
}
