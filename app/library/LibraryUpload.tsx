"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import { createClient } from "@/lib/supabase/client";
import { addFile } from "./actions";

export default function LibraryUpload({ categories }: { categories: string[] }) {
  const router = useRouter();
  const [meta, setMeta] = useState({ title: "", category: "", description: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function onFile(f: File) {
    setBusy(true); setErr(null);
    const path = `${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await createClient().storage.from("library").upload(path, f, { contentType: f.type || undefined });
    if (error) { setErr(error.message); setBusy(false); return; }
    const r = await addFile(meta, { name: f.name, path, size: f.size });
    if ("error" in r && r.error) setErr(r.error);
    setBusy(false); setMeta({ title: "", category: meta.category, description: "" });
    router.refresh();
  }
  return (
    <div>
      <label htmlFor="lu_t">სათაური</label><input id="lu_t" value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} placeholder="ცარიელი: ფაილის სახელი" />
      <label htmlFor="lu_c">კატეგორია</label>
      <input id="lu_c" list="libcats" value={meta.category} onChange={(e) => setMeta({ ...meta, category: e.target.value })} placeholder="მაგ.: კანონმდებლობა" />
      <datalist id="libcats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      <label htmlFor="lu_d">აღწერა</label><input id="lu_d" value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} />
      <label className="drop" style={{ marginTop: 12 }}>
        <input type="file" className="sr" disabled={busy} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <Icon n="up" size={26} /><span>{busy ? "იტვირთება…" : "აირჩიეთ ფაილი (PDF, DOCX…)"}</span>
      </label>
      {err && <div className="notice bad">{err}</div>}
    </div>
  );
}
