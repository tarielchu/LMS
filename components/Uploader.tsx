"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import { createClient } from "@/lib/supabase/client";

// Uploads straight from the browser to Supabase Storage (no size limit from the web server),
// then calls onUploaded so the server can record the file.
export default function Uploader({ folder, accept, multiple, label, onUploaded }: {
  folder: string; accept?: string; multiple?: boolean; label: string;
  onUploaded: (f: { name: string; path: string; size: number }) => Promise<{ error?: string } | { ok: boolean }>;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  async function send(files: FileList | File[]) {
    const sb = createClient();
    setErr(null);
    for (const f of Array.from(files)) {
      setBusy(`იტვირთება: ${f.name}`);
      const path = `${folder}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
      const { error } = await sb.storage.from("materials").upload(path, f, { contentType: f.type || undefined });
      if (error) { setErr(`${f.name}: ${error.message}`); continue; }
      const r = await onUploaded({ name: f.name, path, size: f.size });
      if ("error" in r && r.error) setErr(r.error);
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <label
        className={`drop ${drag ? "on" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) send(e.dataTransfer.files); }}
      >
        <input ref={input} type="file" accept={accept} multiple={multiple} disabled={!!busy}
          onChange={(e) => e.target.files?.length && send(e.target.files)} className="sr" />
        <Icon n="up" size={26} />
        <span>{busy ?? label}</span>
        <span className="small muted">ან გადმოათრიეთ ფაილი აქ</span>
      </label>
      {err && <div className="notice bad">{err}</div>}
    </div>
  );
}
