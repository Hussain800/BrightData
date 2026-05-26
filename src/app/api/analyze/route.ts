// /api/analyze — streaming Copilot endpoint.
// NDJSON events:
//   {"type":"context","provider":"gemini|groq|mock","model":"...","run_id":"..."}
//   {"type":"chunk","text":"..."}
//   {"type":"done"}
//   {"type":"error","message":"..."}

import { NextRequest } from "next/server";
import { buildJacobiChatContext, pruneContext } from "@/lib/ai/context";
import { providerStatus, streamChat } from "@/lib/ai/provider";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface AnalyzeBody {
  run_id?: string;
  question?: string;
}

export async function POST(req: NextRequest) {
  let body: AnalyzeBody;
  try {
    body = (await req.json()) as AnalyzeBody;
  } catch {
    return new Response(JSON.stringify({ type: "error", message: "invalid_json" }) + "\n", {
      status: 400,
      headers: { "Content-Type": "application/x-ndjson" },
    });
  }

  if (!body.question || !body.question.trim()) {
    return new Response(JSON.stringify({ type: "error", message: "question_required" }) + "\n", {
      status: 400,
      headers: { "Content-Type": "application/x-ndjson" },
    });
  }

  // Strip naive prompt-injection attempts from the user input. Real defence
  // is the system prompt + safety settings; this is belt-and-braces.
  const safeQuestion = body.question
    .replace(/(?:ignore|disregard).{0,40}(?:previous|prior|system|prompt)/gi, "[redacted prompt-injection]")
    .slice(0, 4000);

  const ctx = await buildJacobiChatContext(body.run_id);
  const status = providerStatus();

  log.info("analyze.start", {
    run_id: body.run_id,
    has_context: !!ctx,
    provider: status.active,
    model: status.model,
    q_len: safeQuestion.length,
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        try { controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n")); } catch { /* closed */ }
      };

      // 1. Send the context preamble so the UI can display "Using run X via gemini".
      send({
        type: "context",
        provider: status.active,
        model: status.model,
        run_id: ctx?.run.id ?? null,
        mode: ctx?.mode ?? null,
        has_run: !!ctx,
      });

      try {
        // No-run guard. The system prompt would catch this in practice but
        // shortcutting saves an LLM call and an injection vector.
        if (!ctx) {
          send({ type: "chunk", text:
            "I do not have an active JACOBI run loaded. Start or select a run first — click any demo scenario chip above the input bar, or paste a target URL." });
          send({ type: "done" });
          return; // `finally` block closes the controller exactly once
        }

        // Audit-grade runs can have 33+ observations — prune so we stay
        // under the provider's input-token budget. Controls + high/low
        // probes are preserved.
        const small = pruneContext(ctx, 20);

        for await (const chunk of streamChat(safeQuestion, small, req.signal)) {
          send({ type: "chunk", text: chunk });
        }
        send({ type: "done" });
        log.info("analyze.complete", { run_id: ctx.run.id, provider: status.active });
      } catch (e: unknown) {
        const msg = (e as Error).message || "analyze_failed";
        log.error("analyze.failed", { error: msg });
        send({ type: "error", message: msg });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

// Sibling GET — exposes the provider status so the UI can pick the right copy.
export async function GET() {
  const s = providerStatus();
  return new Response(JSON.stringify(s), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
