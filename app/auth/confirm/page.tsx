import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import SubmitButton from "@/components/SubmitButton";
import { confirmLink } from "./actions";
import { LINK_KINDS, linkTarget } from "./kinds";

export const metadata: Metadata = { title: "ელფოსტის ბმული" };

// The link of the academy's e-mails (sign-up, new password, invitation). It carries a one-time token, so it works on any
// device, not only in the browser where it was asked for. Nothing is used up by opening it: mail programs that open links
// to check them would otherwise spend it. The person's button press does it (actions.ts).
// A link asked from the testing site (test.emofa.ge) never reaches this page: middleware.ts sends it on to Supabase.
export default async function Confirm({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string; to?: string }> }) {
  const { token_hash = "", type = "", to = "" } = await searchParams;
  const kind = LINK_KINDS[type];
  if (!kind || !/^[A-Za-z0-9_-]{20,200}$/.test(token_hash)) {
    return (
      <section className="band">
        <div className="wrap" style={{ maxWidth: 460, paddingBlock: 20 }}>
          <div className="pane">
            <h1>ბმული არასრულია</h1>
            <p className="muted">წერილიდან ბმული ბოლომდე არ გადმოვიდა. გახსენით ისევ წერილში არსებული ღილაკით.</p>
            <p><Link href="/login">შესვლის გვერდზე გადასვლა</Link></p>
          </div>
        </div>
      </section>
    );
  }
  const target = linkTarget(to, (await headers()).get("host") ?? "");
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 460, paddingBlock: 20 }}>
        <form className="pane" action={confirmLink}>
          <h1>{kind.title}</h1>
          <p className="muted">{kind.text}</p>
          <input type="hidden" name="token_hash" value={token_hash} />
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="next" value={target.path} />
          <SubmitButton className="wide" style={{ marginTop: 18 }}>{kind.button}</SubmitButton>
        </form>
      </div>
    </section>
  );
}
