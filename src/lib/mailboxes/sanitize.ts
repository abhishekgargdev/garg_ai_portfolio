export interface SanitizedEmailHtmlResult {
  htmlBlockedImages: string;
  htmlWithRemoteImages: string;
  blockedRemoteImageCount: number;
}

const STRIP_BLOCK_TAGS = [
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'select',
  'textarea',
  'svg',
  'math',
  'meta',
  'link',
  'base',
  'noscript',
];

function stripDangerousMarkup(rawHtml: string): string {
  let clean = rawHtml.slice(0, 500_000);

  // Remove HTML comments
  clean = clean.replace(/<!--[\s\S]*?-->/g, '');

  // Strip dangerous paired tags and their content
  for (const tag of STRIP_BLOCK_TAGS) {
    const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const standalone = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    clean = clean.replace(paired, '').replace(standalone, '');
  }

  // Strip all inline event handlers (onclick, onerror, onload, etc.)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Strip javascript:, vbscript:, and data:text/html schemes in href/src/action
  clean = clean.replace(
    /\b(href|src|xlink:href|action|formaction)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_full, attr: string, _quoted: string, dVal?: string, sVal?: string, uVal?: string) => {
      const value = (dVal ?? sVal ?? uVal ?? '').trim();
      const normalized = value.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
      if (
        normalized.startsWith('javascript:') ||
        normalized.startsWith('vbscript:') ||
        normalized.startsWith('data:text/html') ||
        normalized.startsWith('data:application/')
      ) {
        return `${attr}="#"`;
      }
      return `${attr}="${value.replace(/"/g, '&quot;')}"`;
    },
  );

  // Neutralize dangerous CSS expressions / remote url() inside inline style attributes
  clean = clean.replace(/\sstyle\s*=\s*("([^"]*)"|'([^']*)')/gi, (_m, _q: string, d?: string, s?: string) => {
    const rawStyle = d ?? s ?? '';
    const safeStyle = rawStyle
      .replace(/expression\s*\([^)]*\)/gi, '')
      .replace(/url\s*\([^)]*\)/gi, 'none')
      .replace(/@import/gi, '')
      .replace(/behavior\s*:[^;]*/gi, '')
      .replace(/position\s*:\s*fixed/gi, 'position:relative');
    return ` style="${safeStyle.replace(/"/g, '&quot;')}"`;
  });

  // Ensure external links open safely in a new tab with noopener noreferrer
  clean = clean.replace(/<a\b([^>]*)>/gi, (_m, attrs: string) => {
    const cleanedAttrs = attrs
      .replace(/\starget\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\srel\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    return `<a${cleanedAttrs} target="_blank" rel="noopener noreferrer">`;
  });

  return clean;
}

/**
 * Sanitizes untrusted email HTML to prevent script execution, tracker pixels, and CSS
 * exfiltration. Returns both a remote-images-blocked variant (default) and an opt-in
 * variant with remote images enabled, plus the count of blocked remote images.
 */
export function sanitizeEmailHtml(rawHtml: string): SanitizedEmailHtmlResult {
  if (!rawHtml || !rawHtml.trim()) {
    return {
      htmlBlockedImages: '',
      htmlWithRemoteImages: '',
      blockedRemoteImageCount: 0,
    };
  }

  const sanitizedBase = stripDangerousMarkup(rawHtml);
  let blockedRemoteImageCount = 0;

  const htmlBlockedImages = sanitizedBase.replace(
    /<img\b([^>]*)>/gi,
    (_full, attrs: string) => {
      const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '').trim();
      const isRemote = /^https?:\/\//i.test(src) || src.startsWith('//');
      if (!isRemote) {
        return `<img${attrs}>`;
      }
      blockedRemoteImageCount += 1;
      const altMatch = attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const altText = (altMatch?.[1] ?? altMatch?.[2] ?? 'Blocked remote image').slice(0, 60);
      return `<span style="display:inline-block;padding:2px 8px;border-radius:4px;border:1px dashed #334155;background:#0F172A;color:#94A3B8;font-size:11px;">[Remote image blocked: ${altText.replace(/</g, '&lt;')}]</span>`;
    },
  );

  return {
    htmlBlockedImages,
    htmlWithRemoteImages: sanitizedBase,
    blockedRemoteImageCount,
  };
}

/**
 * Wraps sanitized email HTML in a self-contained document with a strict Content Security
 * Policy for rendering inside a sandboxed iframe.
 */
export function buildSandboxedEmailDocument(
  sanitizedBodyHtml: string,
  allowRemoteImages: boolean,
): string {
  const csp = allowRemoteImages
    ? "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src data:;"
    : "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:;";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <style>
    html, body {
      margin: 0;
      padding: 16px;
      background: #0B1221;
      color: #E2E8F0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.6;
      word-break: break-word;
    }
    a { color: #38BDF8; }
    img { max-width: 100%; height: auto; }
    table { max-width: 100%; }
    pre, code { background: #0F172A; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>${sanitizedBodyHtml}</body>
</html>`;
}
