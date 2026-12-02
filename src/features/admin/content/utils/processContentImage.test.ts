import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { processContentImage } from "@/features/admin/content/utils/processContentImage";
import { isContentImageReference } from "@/features/content/utils/contentImageRules";

async function image(width: number, height: number, format: "png" | "jpeg" | "gif" = "png") {
  return sharp({
    create: { width, height, channels: 3, background: { r: 120, g: 160, b: 200 } },
  })
    .toFormat(format)
    .toBuffer();
}

describe("processContentImage", () => {
  it("accepts a portrait picture, which a product photo would refuse", async () => {
    const result = await processContentImage(await image(1275, 1650));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(1600);
      expect((await sharp(result.webp).metadata()).format).toBe("webp");
    }
  });

  it("refuses a picture that is too small, too wide, or not a supported type", async () => {
    expect(await processContentImage(await image(300, 300))).toMatchObject({ ok: false });
    expect(await processContentImage(await image(2000, 500))).toMatchObject({
      ok: false,
      message: expect.stringContaining("too wide or too tall"),
    });
    expect(await processContentImage(await image(800, 800, "gif"))).toMatchObject({ ok: false });
    expect(await processContentImage(Buffer.from("not an image"))).toMatchObject({ ok: false });
  });
});

describe("isContentImageReference", () => {
  const media = "https://cdn.example.net";
  const uuid = "0a1b2c3d-0a1b-4c3d-8a1b-0a1b2c3d4e5f";

  it("accepts the shipped certificate path and a content-<uuid>.webp under products/", () => {
    expect(isContentImageReference("/coa/bpc-157-10mg.webp", undefined)).toBe(true);
    expect(isContentImageReference(`${media}/products/content-${uuid}.webp`, media)).toBe(true);
  });

  it("refuses a product photo name, another host, a nested path and a protocol-relative address", () => {
    expect(isContentImageReference(`${media}/products/${uuid}.webp`, media)).toBe(false);
    expect(
      isContentImageReference(`https://evil.example/products/content-${uuid}.webp`, media),
    ).toBe(false);
    expect(isContentImageReference("/coa/../secret.webp", media)).toBe(false);
    expect(isContentImageReference("//evil.example/coa/a.webp", media)).toBe(false);
    expect(isContentImageReference(`${media}/products/content-${uuid}.webp`, undefined)).toBe(
      false,
    );
  });
});
