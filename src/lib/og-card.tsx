import { ImageResponse } from 'next/og'

export function createSocialPreviewImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background:
            'radial-gradient(circle at 88% 18%, rgba(5, 150, 105, 0.14) 0%, rgba(5, 150, 105, 0.05) 28%, rgba(247, 246, 242, 0) 60%), radial-gradient(circle at 12% 85%, rgba(217, 119, 6, 0.10) 0%, rgba(217, 119, 6, 0.03) 30%, rgba(247, 246, 242, 0) 62%), #F7F6F2',
          color: '#1C201D',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #D97706 0%, #C26705 55%, #B45309 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                boxShadow: '0 10px 24px -8px rgba(180, 83, 9, 0.45)',
              }}
            >
              <svg
                width="30"
                height="30"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span
                style={{
                  fontSize: '28px',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  color: '#1E2420',
                }}
              >
                TRINETRA
              </span>
              <span
                style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  letterSpacing: '0.12em',
                  color: '#5C645E',
                  textTransform: 'uppercase',
                }}
              >
                Sovereign Cyber Safety
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '999px',
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              color: '#047857',
              fontSize: '16px',
              fontWeight: 700,
            }}
          >
            100% Free Citizen Console
          </div>
        </div>

        {/* Center headline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            maxWidth: '940px',
          }}
        >
          <div
            style={{
              fontSize: '60px',
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              color: '#1C201D',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <span>Verify scams, deepfakes,</span>
            <span style={{ color: '#059669' }}>and leaks in seconds.</span>
          </div>
          <div
            style={{
              fontSize: '24px',
              lineHeight: 1.45,
              color: '#4F5751',
              fontWeight: 500,
            }}
          >
            Check SMS &amp; WhatsApp links, remove hidden photo GPS data, audit breached passwords,
            and draft BNS 2023 cybercrime complaints with 1930 emergency guidance.
          </div>
        </div>

        {/* Bottom capability strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: '24px',
          }}
        >
          <div style={{ display: 'flex', gap: '12px' }}>
            {['90+ AV Engines', 'Deepfake XAI', 'EXIF Privacy', 'BNS 2023 e-FIR'].map((label) => (
              <div
                key={label}
                style={{
                  padding: '10px 18px',
                  borderRadius: '12px',
                  background: '#FFFFFF',
                  border: '1px solid #E0DDD5',
                  color: '#1E2420',
                  fontSize: '16px',
                  fontWeight: 600,
                  boxShadow: '0 4px 14px -6px rgba(30, 36, 32, 0.14)',
                }}
              >
                {label}
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 20px',
              borderRadius: '12px',
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#991B1B',
              fontSize: '18px',
              fontWeight: 700,
            }}
          >
            Emergency Helpline: 1930
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  )
}
