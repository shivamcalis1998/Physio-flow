import { NextResponse } from "next/server";
import { assertPatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Download a report that was explicitly shared with the signed-in patient.
 * RLS guarantees the patient can only read their own shared reports; we then
 * mint a short-lived signed URL for the private storage object and redirect.
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    await assertPatient();
  } catch {
    return new NextResponse("Not authorized", { status: 403 });
  }

  const supabase = createClient();
  const { data: report } = await supabase
    .from("shared_reports")
    .select("file_path, is_shared")
    .eq("id", params.id)
    .eq("is_shared", true)
    .maybeSingle();

  if (!report?.file_path) {
    return new NextResponse("Report not available", { status: 404 });
  }

  const { data: signed, error } = await supabase.storage
    .from("reports")
    .createSignedUrl(report.file_path, 60, { download: true });

  if (error || !signed) {
    return new NextResponse("Could not generate download link", { status: 500 });
  }
  return NextResponse.redirect(signed.signedUrl);
}
