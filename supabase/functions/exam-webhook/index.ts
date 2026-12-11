// Called by a Database Webhook in the testing platform when an attempt row is updated.
// When the attempt is submitted, the result is stored in the LMS and, if passed,
// the exam lesson is completed (XP, course completion, certificate).
// Secrets: EXAM_WEBHOOK_SECRET (sent by the webhook as the x-webhook-secret header),
//          TESTING_SUPABASE_URL, TESTING_SERVICE_ROLE_KEY
import { json, lms, testing } from "../_shared/clients.ts";

Deno.serve(async (req) => {
  if (req.headers.get("x-webhook-secret") !== Deno.env.get("EXAM_WEBHOOK_SECRET")) return json({ error: "forbidden" }, 403);
  const { record } = await req.json();
  if (!record || record.status !== "submitted" || record.score == null) return json({ skipped: true });

  const db = lms();
  const { data: link } = await db.from("exam_links").select("user_id, lesson_id").eq("participant_id", record.participant_id).maybeSingle();
  if (!link) return json({ skipped: "participant not from LMS" });

  const { data: test } = await testing().from("tests").select("pass_pct").eq("id", record.test_id).single();
  const pct = record.max_score ? Math.round((100 * Number(record.score)) / Number(record.max_score)) : 0;
  const passed = pct >= Number(test?.pass_pct ?? 70);

  await db.from("exam_results").upsert({
    user_id: link.user_id, lesson_id: link.lesson_id, attempt_id: record.id,
    score: record.score, max_score: record.max_score, passed,
  }, { onConflict: "attempt_id" });

  if (passed) {
    const { error } = await db.rpc("_complete_lesson", { uid: link.user_id, p_lesson: link.lesson_id, p_score: pct });
    if (error) return json({ error: error.message }, 500);
  }
  return json({ ok: true, passed, pct });
});
