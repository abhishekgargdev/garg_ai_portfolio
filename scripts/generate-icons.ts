/**
 * Generates real PNG PWA icons (public + admin) and store/install screenshots using sharp.
 * Run: npx tsx scripts/generate-icons.ts
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const PUBLIC_ICONS_DIR = path.join(process.cwd(), 'public', 'icons');
const SCREENSHOTS_DIR = path.join(process.cwd(), 'public', 'screenshots');

function buildIconSvg(options: {
  size: number;
  bgStart: string;
  bgEnd: string;
  accent: string;
  accentSecondary: string;
  label: string;
  subLabel?: string;
  maskable?: boolean;
}): string {
  const { size, bgStart, bgEnd, accent, accentSecondary, label, subLabel, maskable } = options;
  const pad = maskable ? Math.round(size * 0.14) : Math.round(size * 0.06);
  const inner = size - pad * 2;
  const radius = maskable ? 0 : Math.round(size * 0.22);
  const frameRadius = Math.round(inner * 0.24);
  const fontSize = Math.round(inner * (subLabel ? 0.36 : 0.44));
  const subFontSize = Math.round(inner * 0.12);
  const strokeWidth = Math.max(2, Math.round(size * 0.025));

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bgStart}" />
      <stop offset="100%" stop-color="${bgEnd}" />
    </linearGradient>
    <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accent}" />
      <stop offset="100%" stop-color="${accentSecondary}" />
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#bg)" />
  <rect
    x="${pad}"
    y="${pad}"
    width="${inner}"
    height="${inner}"
    rx="${frameRadius}"
    fill="none"
    stroke="url(#ring)"
    stroke-width="${strokeWidth}"
    stroke-opacity="0.9"
  />
  <text
    x="50%"
    y="${subLabel ? '49%' : '53%'}"
    dominant-baseline="middle"
    text-anchor="middle"
    fill="#F8FAFC"
    font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    font-size="${fontSize}"
    font-weight="800"
    letter-spacing="-0.04em"
  >${label}</text>
  ${
    subLabel
      ? `<text
    x="50%"
    y="72%"
    dominant-baseline="middle"
    text-anchor="middle"
    fill="${accent}"
    font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    font-size="${subFontSize}"
    font-weight="700"
    letter-spacing="0.16em"
  >${subLabel}</text>`
      : ''
  }
</svg>`.trim();
}

function buildScreenshotSvg(width: number, height: number, formFactor: 'wide' | 'narrow'): string {
  const isWide = formFactor === 'wide';
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="canvas" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#070B14" />
      <stop offset="100%" stop-color="#0F172A" />
    </linearGradient>
    <linearGradient id="pill" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#14B8A6" />
      <stop offset="100%" stop-color="#38BDF8" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#canvas)" />
  <rect x="40" y="36" width="${width - 80}" height="56" rx="14" fill="#111C31" stroke="#1E293B" stroke-width="2" />
  <circle cx="76" cy="64" r="14" fill="url(#pill)" />
  <text x="104" y="69" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="18" font-weight="700">Abhishek Garg</text>
  <text x="${isWide ? 96 : 44}" y="${isWide ? 220 : 190}" fill="#14B8A6" font-family="system-ui, sans-serif" font-size="${isWide ? 18 : 15}" font-weight="700" letter-spacing="2">SENIOR AI &amp; FULL STACK ENGINEER</text>
  <text x="${isWide ? 96 : 44}" y="${isWide ? 286 : 244}" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="${isWide ? 48 : 34}" font-weight="800">Production AI Systems &amp;</text>
  <text x="${isWide ? 96 : 44}" y="${isWide ? 344 : 288}" fill="#38BDF8" font-family="system-ui, sans-serif" font-size="${isWide ? 48 : 34}" font-weight="800">Full-Stack Architecture</text>
  <text x="${isWide ? 96 : 44}" y="${isWide ? 404 : 338}" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="${isWide ? 20 : 16}">Next.js · TypeScript · Node.js · MongoDB · Redis · LLM Orchestration</text>
  <rect x="${isWide ? 96 : 44}" y="${isWide ? 446 : 382}" width="210" height="48" rx="10" fill="url(#pill)" />
  <text x="${isWide ? 136 : 84}" y="${isWide ? 476 : 412}" fill="#070B14" font-family="system-ui, sans-serif" font-size="16" font-weight="800">Explore Projects</text>
  <rect x="${isWide ? 96 : 44}" y="${isWide ? 536 : 472}" width="${isWide ? 340 : width - 88}" height="128" rx="16" fill="#111C31" stroke="#1E293B" stroke-width="2" />
  <text x="${isWide ? 120 : 68}" y="${isWide ? 576 : 512}" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="18" font-weight="700">Offline-Ready Portfolio</text>
  <text x="${isWide ? 120 : 68}" y="${isWide ? 608 : 544}" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="14">Fast cached reading &amp; queued contact</text>
  ${
    isWide
      ? `<rect x="464" y="536" width="340" height="128" rx="16" fill="#111C31" stroke="#1E293B" stroke-width="2" />
  <text x="488" y="576" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="18" font-weight="700">Case Studies &amp; Resume</text>
  <text x="488" y="608" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="14">Interactive architecture notes &amp; PDF export</text>
  <rect x="832" y="536" width="352" height="128" rx="16" fill="#111C31" stroke="#1E293B" stroke-width="2" />
  <text x="856" y="576" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="18" font-weight="700">Activity Calendar</text>
  <text x="856" y="608" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="14">Articles, talks, milestones &amp; releases</text>`
      : ''
  }
</svg>`.trim();
}

async function generatePng(svg: string, destPath: string): Promise<void> {
  await sharp(Buffer.from(svg, 'utf8')).png({ compressionLevel: 9 }).toFile(destPath);
}

async function main(): Promise<void> {
  await fs.mkdir(PUBLIC_ICONS_DIR, { recursive: true });
  await fs.mkdir(SCREENSHOTS_DIR, { recursive: true });

  const publicTargets: Array<{ file: string; size: number; maskable?: boolean }> = [
    { file: 'favicon-16x16.png', size: 16 },
    { file: 'favicon-32x32.png', size: 32 },
    { file: 'apple-touch-icon.png', size: 180 },
    { file: 'icon-192.png', size: 192 },
    { file: 'icon-512.png', size: 512 },
    { file: 'icon-512-maskable.png', size: 512, maskable: true },
  ];

  for (const t of publicTargets) {
    const svg = buildIconSvg({
      size: t.size,
      bgStart: '#070B14',
      bgEnd: '#0F1B2E',
      accent: '#14B8A6',
      accentSecondary: '#38BDF8',
      label: 'AG',
      maskable: t.maskable,
    });
    await generatePng(svg, path.join(PUBLIC_ICONS_DIR, t.file));
  }

  // Distinct accent icons for Admin PWA (Amber / Violet command console accent)
  const adminTargets: Array<{ file: string; size: number; maskable?: boolean }> = [
    { file: 'admin-192.png', size: 192 },
    { file: 'admin-512.png', size: 512 },
    { file: 'admin-512-maskable.png', size: 512, maskable: true },
  ];

  for (const t of adminTargets) {
    const svg = buildIconSvg({
      size: t.size,
      bgStart: '#120D1D',
      bgEnd: '#1E1533',
      accent: '#F59E0B',
      accentSecondary: '#A855F7',
      label: 'AG',
      subLabel: 'ADMIN',
      maskable: t.maskable,
    });
    await generatePng(svg, path.join(PUBLIC_ICONS_DIR, t.file));
  }

  await generatePng(
    buildScreenshotSvg(1280, 720, 'wide'),
    path.join(SCREENSHOTS_DIR, 'portfolio-wide.png'),
  );
  await generatePng(
    buildScreenshotSvg(540, 720, 'narrow'),
    path.join(SCREENSHOTS_DIR, 'portfolio-narrow.png'),
  );

  console.log('Generated PWA icons and screenshots in public/icons and public/screenshots.');
}

main().catch((err) => {
  console.error('Icon generation failed:', err);
  process.exit(1);
});
