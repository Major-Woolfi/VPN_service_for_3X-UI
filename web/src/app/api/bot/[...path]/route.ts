import { NextRequest } from "next/server";

import {
  MAX_REQUEST_BODY_BYTES,
  proxyBotRequest,
  sanitizeApiPath,
  type ProxyOptions,
} from "@/lib/server/bot-proxy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALLOWED_METHODS = new Set(["GET", "POST", "PATCH", "PUT", "DELETE"]);
const FORBIDDEN_SEGMENTS = new Set(["admin", "debug"]);

interface BodyResult {
  body: ArrayBuffer | undefined;
  tooLarge: boolean;
  failed: boolean;
}

async function readBody(request: NextRequest): Promise<BodyResult> {
  if (request.method === "GET" || request.method === "HEAD") {
    return { body: undefined, tooLarge: false, failed: false };
  }
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_REQUEST_BODY_BYTES) {
    return { body: undefined, tooLarge: true, failed: false };
  }
  const body = request.body;
  if (!body) return { body: undefined, tooLarge: false, failed: false };
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BODY_BYTES) {
        await reader.cancel();
        return { body: undefined, tooLarge: true, failed: false };
      }
      chunks.push(value);
    }
  } catch (err) {
    console.error("[api/bot] не удалось прочитать тело запроса:", err);
    return { body: undefined, tooLarge: false, failed: true };
  }
  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { body: merged.buffer, tooLarge: false, failed: false };
}

async function handle(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
): Promise<Response> {
  const { path = [] } = await context.params;

  if (!ALLOWED_METHODS.has(request.method)) {
    return Response.json({ code: "method_not_allowed" }, { status: 405 });
  }

  // Админ-роуты бота уже проверяют права, но веб-прокси не должен к ним обращаться.
  // Проверяем уже санитизированный путь: %00/%2f превращаются в разделители позже.
  const sanitizedPath = sanitizeApiPath(path);
  if (sanitizedPath.split("/").some((segment) => FORBIDDEN_SEGMENTS.has(segment.toLowerCase()))) {
    return Response.json({ code: "forbidden" }, { status: 403 });
  }

  const { body, tooLarge, failed } = await readBody(request);
  if (tooLarge) {
    return Response.json({ code: "request_body_too_large" }, { status: 413 });
  }
  if (failed) {
    return Response.json({ code: "request_body_read_failed" }, { status: 400 });
  }

  const options: ProxyOptions = {
    segments: path,
    method: request.method,
    search: request.nextUrl.search,
    body,
    contentType: request.headers.get("content-type"),
  };

  const { response } = await proxyBotRequest(request, options);
  return response;
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
