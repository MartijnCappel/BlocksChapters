// Flat illustration in the ABN AMRO style: someone at a desk working on a tablet
export default function Illustration() {
  return (
    <svg className="illustration" viewBox="0 0 420 260" role="img" aria-label="Illustration: hands holding a tablet with a team overview">
      {/* wall frames */}
      <rect x="268" y="18" width="58" height="92" rx="2" fill="#eef2f1" />
      <rect x="268" y="104" width="58" height="6" fill="#dfe5e3" />
      <rect x="338" y="18" width="58" height="92" rx="2" fill="#eef2f1" />
      <rect x="338" y="104" width="58" height="6" fill="#dfe5e3" />
      {/* clock */}
      <circle cx="52" cy="66" r="18" fill="#06736a" />
      <circle cx="52" cy="66" r="13" fill="#0b8a7e" />
      <path d="M52 56v10l6 4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      {/* desk */}
      <rect x="0" y="176" width="420" height="84" fill="#a1d4ce" />
      <rect x="0" y="172" width="420" height="6" fill="#8cc7c0" />
      {/* plant */}
      <path d="M104 172h34l-4 -30h-26z" fill="#009286" />
      <g fill="#35a853">
        <path d="M121 144c-4-18-20-26-30-24 2 14 14 24 30 24z" />
        <path d="M121 144c4-20 20-30 32-28-2 16-16 28-32 28z" />
        <path d="M121 142c-2-16 4-30 12-34 4 14-2 28-12 34z" />
      </g>
      {/* arms */}
      <path d="M150 260 L176 176 Q182 160 198 166 L206 178 L190 260 Z" fill="#20605f" />
      <path d="M298 260 L270 178 Q266 162 252 168 L246 180 L262 260 Z" fill="#20605f" />
      {/* tablet */}
      <rect x="168" y="62" width="104" height="148" rx="12" fill="#0f3b39" />
      <rect x="176" y="72" width="88" height="128" rx="4" fill="#fff" />
      <rect x="184" y="80" width="72" height="6" rx="3" fill="#e5ecea" />
      {[0, 1, 2, 3].map(i => (
        <g key={i} transform={`translate(0 ${i * 26})`}>
          <rect x="184" y="94" width="14" height="14" rx="3" fill={i === 0 ? '#009286' : '#a1d4ce'} />
          {i === 0 && <path d="M187 101l3 3 5-6" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />}
          <rect x="204" y="96" width="30" height="4" rx="2" fill="#9aa7a4" />
          <rect x="204" y="103" width="20" height="3" rx="1.5" fill="#cfd8d6" />
          <rect x="240" y="97" width="16" height="8" rx="4" fill="#f3c000" />
        </g>
      ))}
      {/* hands */}
      <path d="M160 150 q10 -16 24 -10 l2 30 q-14 10 -26 -6 z" fill="#f2c9a8" />
      <path d="M190 112 q-6 -10 2 -14 l12 18 q-4 6 -14 -4 z" fill="#f2c9a8" />
      <path d="M282 146 q-10 -16 -24 -10 l-2 30 q14 10 26 -6 z" fill="#f2c9a8" />
      <path d="M250 136 q2 -12 10 -10 l2 16 q-8 4 -12 -6 z" fill="#f2c9a8" />
    </svg>
  )
}
