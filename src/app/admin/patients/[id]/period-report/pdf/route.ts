import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { generatePeriodReport } from "@/lib/pdf/generate";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return new NextResponse("Not authorized", { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const rate = Number(searchParams.get("rate") ?? "0");
  if (!from || !to) return new NextResponse("Missing date range", { status: 400 });

  const pdf = await generatePeriodReport(params.id, from, to, rate);
  if (!pdf) return new NextResponse("Patient not found", { status: 404 });

  return new NextResponse(pdf.buffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${pdf.filename}"`,
    },
  });
}
