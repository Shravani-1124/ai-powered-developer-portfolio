import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  PORTRAIT_MAX_BYTES,
  isManagedPortraitPath,
  portraitFailureKind,
  portraitFileRejection,
  portraitObjectPath,
  portraitToReplace,
  storedPortraitPath,
  validatePortraitAlt,
  validatePortraitBytes,
} from "../lib/admin/portrait";

const id = "6f1c2a90-7c3e-4b1a-9d2e-123456789abc";

describe("portrait file validation", () => {
  it("accepts JPEG, PNG, and WebP bytes inside the size limit", () => {
    const jpeg = validatePortraitBytes(Uint8Array.of(0xff, 0xd8, 0xff, 0x00));
    const png = validatePortraitBytes(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00));
    const webp = validatePortraitBytes(Uint8Array.of(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50));

    assert.equal(jpeg.ok && jpeg.file.extension, "jpg");
    assert.equal(png.ok && png.file.contentType, "image/png");
    assert.equal(webp.ok && webp.file.extension, "webp");
    assert.equal(validatePortraitBytes(Uint8Array.of(0x47, 0x49, 0x46, 0x38)).ok, false);
    assert.equal(validatePortraitBytes(new Uint8Array(PORTRAIT_MAX_BYTES + 1)).ok, false);
    assert.equal(portraitFileRejection({ type: "image/gif", size: 12 }), "Use a JPEG, PNG, or WebP image up to 5 MB.");
  });

  it("requires a short description and a generated object path", () => {
    const alt = validatePortraitAlt("  Portrait of Sai  ");
    assert.equal(alt.ok, true);
    if (alt.ok) assert.equal(alt.alt, "Portrait of Sai");
    assert.equal(validatePortraitAlt("   ").ok, false);
    assert.equal(portraitObjectPath(id, "png"), `portraits/${id}.png`);
    assert.equal(isManagedPortraitPath(`portraits/${id}.webp`), true);
    assert.equal(isManagedPortraitPath("../secrets/file.png"), false);
    assert.throws(() => portraitObjectPath("../other", "jpg"));
  });

  it("deletes only a previous managed portrait after the new one is different", () => {
    const next = portraitObjectPath(id, "jpg");
    const previous = "portraits/11111111-2222-4333-8444-555555555555.png";

    assert.equal(portraitToReplace(previous, next), previous);
    assert.equal(portraitToReplace(next, next), null);
    assert.equal(portraitToReplace("avatars/other.png", next), null);
    assert.equal(storedPortraitPath({ storagePath: previous }), previous);
    assert.equal(storedPortraitPath({ storagePath: "portraits/not-safe.png" }), null);
    assert.equal(portraitFailureKind({ statusCode: 404, message: "Bucket not found" }), "missing-bucket");
  });
});

describe("portrait upload boundary", () => {
  it("uses the admin session for storage and does not read the service-role key", () => {
    const upload = readFileSync(new URL("../lib/admin/portrait-upload.ts", import.meta.url), "utf8");
    const route = readFileSync(new URL("../app/admin/portrait/route.ts", import.meta.url), "utf8");
    const browser = readFileSync(new URL("../components/admin/portrait-upload.tsx", import.meta.url), "utf8");

    assert.match(upload, /getAdminAccess/);
    assert.match(upload, /storage\.from\(PORTRAIT_BUCKET\)/);
    assert.match(upload, /revalidateTag\("portfolio"/);
    assert.match(upload, /update\(\{ portrait \}\)/);
    assert.match(browser, /\/admin\/portrait/);
    assert.doesNotMatch(`${upload}\n${route}\n${browser}`, /SUPABASE_SERVICE_ROLE_KEY|createBrowserClient|NEXT_PUBLIC_/);
  });
});
