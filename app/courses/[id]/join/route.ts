import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/supabase/server";

// Target of the classroom QR code: sign in if needed, enroll, open the course.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getMe();
  const origin = req.nextUrl.origin;
  if (!user) return NextResponse.redirect(`${origin}/login?mode=register&next=${encodeURIComponent(`/courses/${id}/join`)}`);
  await supabase.from("enrollments").upsert({ user_id: user.id, course_id: id }, { onConflict: "user_id,course_id", ignoreDuplicates: true });
  return NextResponse.redirect(`${origin}/courses/${id}`);
}
