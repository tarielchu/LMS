import { getMe } from "@/lib/supabase/server";
import SubmitButton from "@/components/SubmitButton";
import { addCategory, deleteCategory, renameCategory } from "../actions";

export default async function Categories({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase } = await getMe();
  const { data: cats } = await supabase.from("categories").select("id, name, courses(count)").order("id")
    .returns<{ id: number; name: string; courses: { count: number }[] }[]>();
  return (
    <div className="two">
      <div className="pane">
        <h2>კატეგორიები</h2>
        {error && <div className="notice bad">{error}</div>}
        <div style={{ display: "grid", gap: 10 }}>
          {cats?.map((c) => (
            <div key={c.id} className="row">
              <form action={renameCategory} className="row" style={{ flex: 1 }}>
                <input type="hidden" name="id" value={c.id} />
                <input name="name" defaultValue={c.name} required aria-label="კატეგორიის სახელი" style={{ flex: 1, minWidth: 160 }} />
                <SubmitButton className="sm ghost">შენახვა</SubmitButton>
              </form>
              <span className="small muted" style={{ width: 70 }}>{c.courses[0]?.count ?? 0} კურსი</span>
              <form action={deleteCategory}>
                <input type="hidden" name="id" value={c.id} />
                <SubmitButton className="sm danger" confirm={`წავშალო „${c.name}“?`}>წაშლა</SubmitButton>
              </form>
            </div>
          ))}
        </div>
      </div>
      <form className="pane" action={addCategory}>
        <h2>ახალი კატეგორია</h2>
        <label htmlFor="name">სახელი</label>
        <input id="name" name="name" required />
        <SubmitButton className="acc" style={{ marginTop: 14 }}>დამატება</SubmitButton>
      </form>
    </div>
  );
}
