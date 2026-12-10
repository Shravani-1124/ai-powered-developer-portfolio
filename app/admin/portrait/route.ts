import { NextResponse, type NextRequest } from "next/server";
import { PORTRAIT_MAX_BYTES } from "@/lib/admin/portrait";
import { replaceProfilePortrait } from "@/lib/admin/portrait-upload";

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  if (origin === request.nextUrl.origin) {
    return true;
  }

  return request.headers.get("sec-fetch-site") === "same-origin";
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Could not save the photograph." }, { status: 400 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");

  if (contentLength > PORTRAIT_MAX_BYTES + 64 * 1024) {
    return NextResponse.json({ ok: false, error: "Use a JPEG, PNG, or WebP image up to 5 MB." }, { status: 400 });
  }

  let form: FormData;

  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Could not save the photograph." }, { status: 400 });
  }

  const file = form.get("file");
  const alt = form.get("alt");

  if (!(file instanceof File) || typeof alt !== "string") {
    return NextResponse.json({ ok: false, error: "Choose a photograph to upload." }, { status: 400 });
  }

  if (file.size > PORTRAIT_MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "Use a JPEG, PNG, or WebP image up to 5 MB." }, { status: 400 });
  }

  const result = await replaceProfilePortrait(new Uint8Array(await file.arrayBuffer()), alt);
  const status = result.ok ? 200 : result.status;

  return NextResponse.json(result.ok ? { ok: true, portrait: result.portrait, message: result.message } : { ok: false, error: result.error }, {
    status,
  });
}
