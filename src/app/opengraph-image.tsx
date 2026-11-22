import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'Abhishek Garg — Senior AI & Full Stack Engineer';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 84px',
          backgroundColor: '#050A14',
          backgroundImage:
            'radial-gradient(circle at 18% 18%, rgba(20, 184, 166, 0.28), transparent 45%), radial-gradient(circle at 85% 82%, rgba(14, 165, 233, 0.25), transparent 45%)',
          color: '#F1F5F9',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            fontSize: 22,
            fontWeight: 600,
            color: '#14B8A6',
            letterSpacing: '0.02em',
          }}
        >
          Abhishek Garg
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div
            style={{
              fontSize: 64,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              color: '#F8FAFC',
            }}
          >
            Senior AI &amp; Full Stack Engineer
          </div>
          <div
            style={{
              fontSize: 28,
              lineHeight: 1.45,
              color: '#94A3B8',
              maxWidth: 920,
            }}
          >
            MERN · Next.js · TypeScript · Node.js · Production LLM Integrations
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(148, 163, 184, 0.2)',
            paddingTop: 28,
            fontSize: 20,
            color: '#64748B',
          }}
        >
          <span>Personal Portfolio</span>
          <span
            style={{
              height: 4,
              width: 120,
              borderRadius: 999,
              backgroundImage: 'linear-gradient(90deg, #14B8A6, #0EA5E9)',
            }}
          />
        </div>
      </div>
    ),
    { ...size },
  );
}
