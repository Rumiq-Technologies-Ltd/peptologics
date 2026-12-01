import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import { createCoaFileService } from "@/features/admin/lab-reports/services/coaFile.service";

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";
const BASE = "https://media.example.com";
const UPLOAD = `uploads/${UUID_A}`;

let s3: ReturnType<typeof mockClient>;
let ids: string[];

function service() {
  const client = new S3Client({
    region: "us-east-1",
    credentials: {
      accessKeyId: "AKIATESTTESTTESTTEST",
      secretAccessKey: "test-secret-test-secret",
    },
  });
  return createCoaFileService({
    client,
    bucket: "peptologics-media-test",
    baseUrl: BASE,
    newId: () => ids.shift() ?? UUID_B,
  });
}

function body(bytes: Buffer) {
  return { transformToByteArray: async () => new Uint8Array(bytes) } as never;
}

function uploaded(bytes: Buffer, contentType: string) {
  s3.on(HeadObjectCommand).resolves({ ContentLength: bytes.length, ContentType: contentType });
  s3.on(GetObjectCommand).resolves({ Body: body(bytes) });
  s3.on(PutObjectCommand).resolves({});
  s3.on(DeleteObjectCommand).resolves({});
}

function pdf(extra = 100): Buffer {
  return Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(extra, 1)]);
}

async function image(width: number, height: number, format: "png" | "jpeg" | "webp" = "png") {
  return sharp({ create: { width, height, channels: 3, background: "#fff" } })
    [format]()
    .toBuffer();
}

beforeEach(() => {
  s3 = mockClient(S3Client);
  ids = [UUID_A, UUID_B];
});

afterEach(() => s3.restore());

describe("createUploadTicket", () => {
  it("signs the exact type and size", async () => {
    const result = await service().createUploadTicket({
      contentType: "application/pdf",
      size: 5000,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.key).toBe(UPLOAD);
    expect(result.data.headers).toEqual({
      "Content-Type": "application/pdf",
      "Content-Length": "5000",
    });
    const signed = new URL(result.data.url).searchParams.get("X-Amz-SignedHeaders") ?? "";
    expect(signed).toContain("content-type");
    expect(signed).toContain("content-length");
  });

  it("refuses other types and sizes over 10 MB (PDF) or 20 MB (image)", async () => {
    const files = service();
    const mb = 1024 * 1024;

    expect(await files.createUploadTicket({ contentType: "image/gif", size: 10 })).toMatchObject({
      success: false,
    });
    expect(
      await files.createUploadTicket({ contentType: "application/zip", size: 10 }),
    ).toMatchObject({ success: false });
    expect(
      await files.createUploadTicket({ contentType: "application/pdf", size: 10 * mb + 1 }),
    ).toMatchObject({
      success: false,
      message: "A PDF must be 10 MB or smaller.",
    });
    expect(
      await files.createUploadTicket({ contentType: "image/png", size: 20 * mb + 1 }),
    ).toMatchObject({
      success: false,
      message: "An image must be 20 MB or smaller.",
    });
    expect(
      (await files.createUploadTicket({ contentType: "image/png", size: 15 * mb })).success,
    ).toBe(true);
    expect(
      await files.createUploadTicket({ contentType: "application/pdf", size: 0 }),
    ).toMatchObject({ success: false });
  });
});

describe("finalizeUpload: a PDF", () => {
  beforeEach(() => {
    ids = []; // the stored file gets UUID_B, distinct from the upload's UUID_A
  });

  it("is stored unchanged as coa/<uuid>.pdf, and the upload is deleted", async () => {
    const original = pdf();
    uploaded(original, "application/pdf");

    const result = await service().finalizeUpload(UPLOAD);

    expect(result).toMatchObject({
      success: true,
      data: { fileUrl: `${BASE}/coa/${UUID_B}.pdf`, key: `coa/${UUID_B}.pdf` },
    });
    const put = s3.commandCalls(PutObjectCommand)[0]?.args[0].input;
    expect(put).toMatchObject({ Key: `coa/${UUID_B}.pdf`, ContentType: "application/pdf" });
    expect(Buffer.from(put?.Body as Uint8Array).equals(original)).toBe(true);
    expect(s3.commandCalls(DeleteObjectCommand)[0]?.args[0].input).toMatchObject({ Key: UPLOAD });
  });

  it("is refused without the %PDF- signature, even when declared as a PDF", async () => {
    uploaded(Buffer.from("<html>not a pdf</html>"), "application/pdf");

    const result = await service().finalizeUpload(UPLOAD);

    expect(result).toMatchObject({ success: false, code: "VALIDATION_FAILED" });
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(1);
  });

  it("is refused when it was not uploaded as application/pdf", async () => {
    uploaded(pdf(), "image/png");

    expect(await service().finalizeUpload(UPLOAD)).toMatchObject({ success: false });
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
  });

  it("is refused over 10 MB", async () => {
    uploaded(pdf(10 * 1024 * 1024), "application/pdf");

    expect(await service().finalizeUpload(UPLOAD)).toMatchObject({
      success: false,
      message: "A PDF must be 10 MB or smaller.",
    });
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
  });
});

describe("finalizeUpload: an image", () => {
  beforeEach(() => {
    ids = [];
  });

  it.each(["png", "jpeg", "webp"] as const)("re-encodes a %s as WebP in coa/", async (format) => {
    uploaded(await image(900, 1400, format), `image/${format}`);

    const result = await service().finalizeUpload(UPLOAD);

    expect(result).toMatchObject({
      success: true,
      data: { fileUrl: `${BASE}/coa/${UUID_B}.webp` },
    });
    const put = s3.commandCalls(PutObjectCommand)[0]?.args[0].input;
    expect(put).toMatchObject({ Key: `coa/${UUID_B}.webp`, ContentType: "image/webp" });
    expect((await sharp(Buffer.from(put?.Body as Uint8Array)).metadata()).format).toBe("webp");
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(1);
  });

  it("is refused over 4000 px on the longest side", async () => {
    uploaded(await image(100, 4001), "image/png");

    expect(await service().finalizeUpload(UPLOAD)).toMatchObject({ success: false });
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
  });

  it("accepts exactly 4000 px", async () => {
    uploaded(await image(100, 4000), "image/png");

    expect((await service().finalizeUpload(UPLOAD)).success).toBe(true);
  });

  it("is refused when it is not an image or a PDF", async () => {
    uploaded(Buffer.from("MZ executable"), "image/png");

    expect(await service().finalizeUpload(UPLOAD)).toMatchObject({ success: false });
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
  });

  it("is refused as a GIF", async () => {
    uploaded(
      await sharp({ create: { width: 50, height: 50, channels: 3, background: "#fff" } })
        .gif()
        .toBuffer(),
      "image/png",
    );

    expect(await service().finalizeUpload(UPLOAD)).toMatchObject({ success: false });
  });
});

describe("finalizeUpload: keys", () => {
  it("reads only an upload this service could have issued", async () => {
    for (const key of [
      "coa/x.pdf",
      "../etc/passwd",
      "uploads/not-a-uuid",
      `products/${UUID_A}.webp`,
    ]) {
      expect(await service().finalizeUpload(key)).toMatchObject({ success: false });
    }
    expect(s3.commandCalls(HeadObjectCommand)).toHaveLength(0);
  });

  it("refuses an oversized object without reading it", async () => {
    s3.on(HeadObjectCommand).resolves({
      ContentLength: 21 * 1024 * 1024,
      ContentType: "image/png",
    });
    s3.on(DeleteObjectCommand).resolves({});

    expect(await service().finalizeUpload(UPLOAD)).toMatchObject({ success: false });
    expect(s3.commandCalls(GetObjectCommand)).toHaveLength(0);
  });
});
