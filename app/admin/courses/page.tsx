import Link from "next/link";
import { getMe } from "@/lib/supabase/server";
import AutoSubmitSelect from "@/components/AutoSubmitSelect";
import SubmitButton from "@/components/SubmitButton";
import { deleteCourse, setPublished, setTrainer } from "../actions";

type C = {
  id: string; title: string; published: boolean; trainer_id: string | null; source: string;
  categories: { name: string } | null; lessons: { id: string }[];
  enrollments: { completed_at: string | null }[];
};

export default async function AdminCourses({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase } = await getMe();
  const [{ data: courses, error: failed }, { data: trainers }] = await Promise.all([
    supabase.from("courses")
      .select("id, title, published, trainer_id, source, categories(name), lessons(id), enrollments(completed_at)")
      .order("created_at", { ascending: false }).returns<C[]>(),
    supabase.from("profiles").select("id, full_name, email").in("role", ["trainer", "admin"]).order("full_name"),
  ]);
  return (
    <div className="pane">
      <h2>ყველა კურსი <span className="muted small">({courses?.length ?? 0})</span></h2>
      {failed && <div className="notice bad">სია ვერ ჩაიტვირთა: {failed.message}</div>}
      {error && <div className="notice bad">{error}</div>}
      <div className="scroll">
        <table>
          <thead><tr><th>კურსი</th><th>ტრენერი</th><th>გაკვეთილი</th><th>მსმენელი</th><th>დაასრულა</th><th>მდგომარეობა</th><th><span className="sr">მოქმედება</span></th></tr></thead>
          <tbody>
            {courses?.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/trainer/courses/${c.id}`}><b>{c.title}</b></Link>
                  <div className="small muted">{c.categories?.name ?? "უკატეგორიო"}{c.source === "erp" && " · ERP"}</div>
                </td>
                <td>
                  <form action={setTrainer}>
                    <input type="hidden" name="course" value={c.id} />
                    <AutoSubmitSelect name="trainer" defaultValue={c.trainer_id ?? ""} aria-label="ტრენერი">
                      {!c.trainer_id && <option value="">—</option>}
                      {trainers?.map((t) => <option key={t.id} value={t.id}>{t.full_name || t.email}</option>)}
                    </AutoSubmitSelect>
                  </form>
                </td>
                <td>{c.lessons.length}</td>
                <td>{c.enrollments.length}</td>
                <td>{c.enrollments.filter((e) => e.completed_at).length}</td>
                <td>
                  <form action={setPublished}>
                    <input type="hidden" name="course" value={c.id} />
                    <input type="hidden" name="published" value={c.published ? "0" : "1"} />
                    <span className="row" style={{ flexWrap: "nowrap" }}>
                      <span className={`tag ${c.published ? "ok" : "gray"}`}>{c.published ? "გამოქვეყნებული" : "მონახაზი"}</span>
                      <SubmitButton className="linkbtn" aria-label={`${c.title}: ${c.published ? "მოხსნა" : "გამოქვეყნება"}`}>{c.published ? "მოხსნა" : "გამოქვეყნება"}</SubmitButton>
                    </span>
                  </form>
                </td>
                <td>
                  <form action={deleteCourse}>
                    <input type="hidden" name="course" value={c.id} />
                    <SubmitButton className="sm danger" confirm={`წავშალო „${c.title}“? წაიშლება გაკვეთილები, პროგრესი და სერტიფიკატებიც.${c.source === "erp" ? " თუ ტრენინგი ERP-ში ისევ მონიშნულია, შემდეგ განახლებაზე ცარიელი კურსი თავიდან შეიქმნება." : ""}`}>წაშლა</SubmitButton>
                  </form>
                </td>
              </tr>
            ))}
            {courses?.length === 0 && <tr><td colSpan={7} className="muted">კურსები ჯერ არ არის.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
