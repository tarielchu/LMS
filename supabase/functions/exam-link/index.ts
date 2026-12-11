// Creates (or reuses) a participant in the testing platform for the signed-in learner
// and returns their personal exam URL.
// Secrets: TESTING_SUPABASE_URL, TESTING_SERVICE_ROLE_KEY, TESTING_APP_URL
import { cors, json, lms, testing } from "../_shared/clients.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = lms();
  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: { user } } = await db.auth.getUser(jwt);
  if (!user) return json({ error: "not signed in" }, 401);

  const { lesson_id } = await req.json();
  const { data: lesson } = await db.from("lessons").select("id, course_id, kind, exam_session_id").eq("id", lesson_id).single();
  if (!lesson || lesson.kind !== "exam" || !lesson.exam_session_id) return json({ error: "not an exam lesson" }, 400);
  const { data: enr } = await db.from("enrollments").select("user_id").eq("user_id", user.id).eq("course_id", lesson.course_id).maybeSingle();
  if (!enr) return json({ error: "not enrolled" }, 403);

  const appUrl = Deno.env.get("TESTING_APP_URL")!;
  const { data: existing } = await db.from("exam_links").select("code").eq("user_id", user.id).eq("lesson_id", lesson_id).maybeSingle();
  if (existing) return json({ url: `${appUrl}/?code=${existing.code}` });

  const { data: profile } = await db.from("profiles").select("full_name, email").eq("id", user.id).single();
  const code = crypto.randomUUID().slice(0, 8).toUpperCase();
  const { data: participant, error } = await testing()
    .from("participants")
    .insert({ session_id: lesson.exam_session_id, full_name: profile?.full_name ?? "", email: profile?.email ?? user.email, code })
    .select("id")
    .single();
  if (error) return json({ error: error.message }, 502);

  await db.from("exam_links").insert({ participant_id: participant.id, user_id: user.id, lesson_id, code });
  return json({ url: `${appUrl}/?code=${code}` });
});
