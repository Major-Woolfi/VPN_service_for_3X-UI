import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { ApiCodes, HttpHeaders } from "../constants";
import { MAX_REQUEST_BODY_BYTES } from "./bot-proxy";

interface JsonBodyResult {
  body: unknown;
  error: NextResponse | null;
}

function badRequest(code: string, status: number): NextResponse {
  return NextResponse.json({ code }, { status });
}

export async function readJsonBody(request: NextRequest): Promise<JsonBodyResult> {
  const declared = Number(request.headers.get(HttpHeaders.CONTENT_LENGTH));
  if (Number.isFinite(declared) && declared > MAX_REQUEST_BODY_BYTES) {
    return { body: null, error: badRequest(ApiCodes.REQUEST_BODY_TOO_LARGE, 413) };
  }

  const stream = request.body;
  if (!stream) return { body: null, error: badRequest(ApiCodes.INVALID_JSON, 400) };

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BODY_BYTES) {
        await reader.cancel();
        return { body: null, error: badRequest(ApiCodes.REQUEST_BODY_TOO_LARGE, 413) };
      }
      chunks.push(value);
    }
  } catch {
    return { body: null, error: badRequest(ApiCodes.INVALID_JSON, 400) };
  }

  const merged = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const raw = new TextDecoder().decode(merged);
    return { body: JSON.parse(raw) as unknown, error: null };
  } catch {
    return { body: null, error: badRequest(ApiCodes.INVALID_JSON, 400) };
  }
}
