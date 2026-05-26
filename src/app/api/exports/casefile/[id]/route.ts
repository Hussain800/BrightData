import { NextRequest, NextResponse } from "next/server";
import { buildHtmlCaseFile, buildMarkdownCaseFile } from "@/lib/case-file";
import { getRun, saveCaseFile } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: { id: string } }) {
  const run = await getRun(ctx.params.id);
  if (!run) {
    return NextResponse.json({ error: "run_not_found" }, { status: 404 });
  }
  const fmt = new URL(req.url).searchParams.get("format") || "html";
  const file = fmt === "markdown" ? buildMarkdownCaseFile(run) : buildHtmlCaseFile(run);
  await saveCaseFile(file);
  const isDownload = new URL(req.url).searchParams.get("download") === "1";

  if (isDownload) {
    const ext = file.format === "html" ? "html" : "md";
    return new NextResponse(file.content, {
      status: 200,
      headers: {
        "Content-Type": file.format === "html" ? "text/html; charset=utf-8" : "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="jacobi-casefile-${run.id}.${ext}"`,
        "X-Content-Hash": file.content_hash,
      },
    });
  }

  return NextResponse.json({
    casefile_id: file.id,
    run_id: run.id,
    format: file.format,
    content: file.content,
    content_hash: file.content_hash,
    download_url: `/api/exports/casefile/${run.id}?format=${file.format}&download=1`,
  });
}

export async function POST(req: NextRequest, ctx: { params: { id: string } }) {
  return GET(req, ctx);
}
