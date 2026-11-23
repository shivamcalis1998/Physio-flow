import { NextResponse } from "next/server";
import { assertPatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Download a report that was explicitly shared with the signed-in patient.
 * RLS guarantees the patient can only read their own shared reports. We stream
 * the file through this route (same-origin, attachment) rather than redirecting
 * to an external signed URL — so it downloads cleanly inside an installed PWA
 * instead of opening a blank standalone window.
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
    .select("file_path, title, is_shared")
    .eq("id", params.id)
    .eq("is_shared", true)
    .maybeSingle();

  if (!report?.file_path) {
    return new NextResponse("Report not available", { status: 404 });
  }

  const { data: file, error } = await supabase.storage
    .from("reports")
    .download(report.file_path);

  if (error || !file) {
    return new NextResponse("Could not load the report", { status: 500 });
  }

  const safeName =
    (report.title ? report.title.replace(/[^a-z0-9._-]+/gi, "-") : "report") + ".pdf";

  return new NextResponse(file as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "no-store",
    },
  });
}
