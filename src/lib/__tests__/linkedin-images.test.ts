import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import sharp from 'sharp';
import {
  clampAltText,
  clampOverlayText,
  detectImageMimeFromMagicBytes,
  evaluateImageDimensions,
  formatPromptForTool,
  linkedinImagesService,
  sanitizeAndInspectImageBuffer,
} from '@/services/linkedinImages.service';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import {
  imageStyleProfileUpdateSchema,
  linkedinImagePromptSchema,
  patchPostImageSchema,
} from '@/lib/validators/linkedin-images';
import { linkedinPostCreateSchema } from '@/lib/validators/linkedin';
import { resetEnvCache } from '@/config/env';
import { LINKEDIN_IMAGE_UPLOAD_LIMITS } from '@/constants/linkedin-images';

describe('LinkedIn Post Image Validation & EXIF Sanitization', () => {
  it('detects JPEG, PNG, and WebP strictly from magic bytes and rejects spoofed buffers', () => {
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webpBuf = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary');
    const htmlSpoof = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    const svgSpoof = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');

    assert.equal(detectImageMimeFromMagicBytes(jpegBuf), 'image/jpeg');
    assert.equal(detectImageMimeFromMagicBytes(pngBuf), 'image/png');
    assert.equal(detectImageMimeFromMagicBytes(webpBuf), 'image/webp');
    assert.equal(detectImageMimeFromMagicBytes(htmlSpoof), null);
    assert.equal(detectImageMimeFromMagicBytes(svgSpoof), null);
    assert.equal(detectImageMimeFromMagicBytes(Buffer.from('tiny')), null);
  });

  it('strips EXIF metadata and inspects dimensions via sharp', async () => {
    const rawPng = await sharp({
      create: {
        width: 1200,
        height: 628,
        channels: 3,
        background: { r: 11, g: 18, b: 32 },
      },
    })
      .jpeg({ quality: 85 })
      .withMetadata({ exif: { IFD0: { Software: 'SecretCamera123', Artist: 'Private' } } })
      .toBuffer();

    const sanitized = await sanitizeAndInspectImageBuffer(rawPng, 'image/jpeg');
    assert.equal(sanitized.width, 1200);
    assert.equal(sanitized.height, 628);
    assert.equal(sanitized.format, 'jpeg');
    assert.ok(sanitized.bytes > 0);
    assert.ok(sanitized.bytes < LINKEDIN_IMAGE_UPLOAD_LIMITS.MAX_BYTES);

    const meta = await sharp(sanitized.buffer).metadata();
    assert.equal(meta.exif, undefined);
  });

  it('evaluates image resolution and aspect ratio presets accurately', () => {
    const landscape = evaluateImageDimensions(1200, 628);
    assert.equal(landscape.recommendedPreset, '1.91:1');
    assert.equal(landscape.warnings.length, 0);

    const square = evaluateImageDimensions(1080, 1080);
    assert.equal(square.recommendedPreset, '1:1');
    assert.equal(square.warnings.length, 0);

    const portrait = evaluateImageDimensions(1080, 1350);
    assert.equal(portrait.recommendedPreset, '4:5');
    assert.equal(portrait.warnings.length, 0);

    const tinyWeird = evaluateImageDimensions(400, 1600);
    assert.ok(tinyWeird.warnings.length >= 2);
  });

  it('enforces overlayText <= 6 words and altText <= 125 chars', () => {
    const overlay = clampOverlayText('One two three four five six seven eight nine');
    assert.equal(overlay.split(/\s+/).length, 6);
    assert.equal(overlay, 'One two three four five six');

    const longAlt = 'A'.repeat(200);
    const clampedAlt = clampAltText(longAlt);
    assert.equal(clampedAlt.length, 125);
  });

  it('formats distinct tool variants for general, gemini, midjourney, and dalle-style', () => {
    const base = 'Minimal geometric nodes connected over deep navy canvas';
    const mj = formatPromptForTool(base, 'midjourney', '1.91:1');
    const gm = formatPromptForTool(base, 'gemini', '1:1');
    const dl = formatPromptForTool(base, 'dalle-style', '4:5');
    const gen = formatPromptForTool(base, 'general', '1:1');

    assert.ok(mj.includes('--ar 16:9'));
    assert.ok(mj.includes('--no text watermark logo'));
    assert.ok(gm.includes('Aspect ratio 1:1'));
    assert.ok(dl.includes('Strictly avoid text'));
    assert.equal(gen, base);
  });

  it('validates image prompt, post image patch, and style profile schemas with Zod', () => {
    const promptOk = linkedinImagePromptSchema.safeParse({
      label: 'Abstract Geometric Architecture',
      conceptType: 'abstract-minimal',
      tool: 'gemini',
      aspectRatio: '1:1',
      prompt: 'Minimal architectural lines with glowing teal accents on a deep navy background.',
      negativePrompt: 'text, watermark, stock photo',
      overlayText: 'Zero Downtime Deploys',
      altText: 'Minimal teal architectural blueprint diagram on dark navy background.',
      whyItFits: 'Matches the technical architecture topic cleanly.',
    });
    assert.equal(promptOk.success, true);

    const patchTooLongAlt = patchPostImageSchema.safeParse({
      altText: 'X'.repeat(140),
    });
    assert.equal(patchTooLongAlt.success, false);

    const styleOk = imageStyleProfileUpdateSchema.safeParse({
      brandDescription: 'Clean technical dark navy engineering aesthetics',
      defaultAspectRatio: '1.91:1',
      preferredStyles: ['editorial minimalist', 'isometric diagram'],
      forbiddenElements: ['stock handshakes', 'watermarks'],
      colorPalette: ['#0B1220', '#2DD4BF', '#38BDF8'],
    });
    assert.equal(styleOk.success, true);
  });

  it('auto-resolves accessible alt text when uploading a LinkedIn post image without altText', async () => {
    const prevMongo = process.env.MONGODB_URI;
    process.env.MONGODB_URI = '';
    resetEnvCache();
    try {
      const created = await linkedinRepository.createPost(
        linkedinPostCreateSchema.parse({
          title: 'Zero-Downtime Architecture Notes',
          body: 'Sharing production deployment patterns with zero-downtime blue/green cutovers.',
        }),
      );
      const pngBuffer = await sharp({
        create: {
          width: 1200,
          height: 628,
          channels: 3,
          background: { r: 15, g: 23, b: 42 },
        },
      })
        .png()
        .toBuffer();

      const uploaded = await linkedinImagesService.uploadPostImage({
        postId: created.id,
        buffer: pngBuffer,
        altText: '',
        originalName: 'architecture-diagram.png',
      });

      assert.equal(uploaded.post.image?.status, 'attached');
      assert.equal(uploaded.post.image?.altText, 'architecture diagram');
      assert.equal(uploaded.post.mediaAlt, 'architecture diagram');
    } finally {
      process.env.MONGODB_URI = prevMongo;
      resetEnvCache();
    }
  });
});
