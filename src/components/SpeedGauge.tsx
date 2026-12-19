interface Props {
  value: number;
  phase: string;
  max?: number;
}

export default function SpeedGauge({ value, phase, max = 100 }: Props) {
  const dynamicMax = Math.max(max, value <= 10 ? 10 : value <= 25 ? 25 : value <= 50 ? 50 : value <= 100 ? 100 : value <= 250 ? 250 : value <= 500 ? 500 : value <= 1000 ? 1000 : 2000);
  const pct = Math.min(Math.max(value / dynamicMax, 0), 1);
  // Speedtest-like arc: bottom-left to bottom-right
  const startAngle = 135;
  const totalSweep = 270;
  const r = 92;
  const cx = 120;
  const cy = 120;

  const polar = (a: number, radius = r) => {
    const rad = (a * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };
  const arc = (a0: number, sw: number, radius = r) => {
    const p0 = polar(a0, radius);
    const p1 = polar(a0 + sw, radius);
    const large = sw > 180 ? 1 : 0;
    return `M ${p0.x} ${p0.y} A ${radius} ${radius} 0 ${large} 1 ${p1.x} ${p1.y}`;
  };

  const color =
    phase === 'ping' ? '#60a5fa' :
    phase === 'download' ? '#22c55e' :
    phase === 'upload' ? '#f59e0b' :
    phase === 'complete' ? '#22c55e' :
    phase === 'error' ? '#ef4444' :
    '#60a5fa';

  const needleAngle = startAngle + pct * totalSweep;
  const needleLen = r - 18;
  const tip = polar(needleAngle, needleLen);
  const tail = polar(needleAngle + 180, 10);
  const baseL = polar(needleAngle - 90, 4.5);
  const baseR = polar(needleAngle + 90, 4.5);

  const ticks = Array.from({ length: 51 }, (_, i) => i); // 0..50
  const majorEvery = 5;

  const labelFor = (i: number) => {
    const v = (dynamicMax * i) / 50;
    if (v >= 100) return String(Math.round(v));
    if (v >= 10) return String(Math.round(v));
    return String(Number(v.toFixed(v % 1 === 0 ? 0 : 1)));
  };

  const statusText =
    phase === 'download' ? 'DOWNLOAD' :
    phase === 'upload' ? 'UPLOAD' :
    phase === 'ping' ? 'PING' :
    phase === 'complete' ? 'SELESAI' :
    phase === 'error' ? 'GAGAL' :
    'Mbps';

  return (
    <svg viewBox="0 0 240 220" style={{ width: 'min(360px, 100%)', display: 'block', margin: '0 auto', overflow: 'visible' }}>
      <defs>
        <filter id="sg-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="sg-soft" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000" floodOpacity="0.25" />
        </filter>
        <linearGradient id="sg-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={color} stopOpacity="0.55" />
          <stop offset="100%" stopColor={color} stopOpacity="1" />
        </linearGradient>
      </defs>

      {/* background ring */}
      <path d={arc(startAngle, totalSweep, r)} fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="14" strokeLinecap="round" />
      <path d={arc(startAngle, totalSweep, r - 13)} fill="none" stroke="rgba(148,163,184,0.06)" strokeWidth="1" strokeLinecap="round" />

      {/* active arc */}
      <path
        d={arc(startAngle, Math.max(0.5, pct * totalSweep), r)}
        fill="none"
        stroke="url(#sg-arc-grad)"
        strokeWidth="14"
        strokeLinecap="round"
        style={{ transition: 'all 220ms cubic-bezier(.22,.9,.25,1)' }}
        filter="url(#sg-glow)"
      />

      {/* ticks */}
      {ticks.map((i) => {
        const a = startAngle + (totalSweep * i) / 50;
        const major = i % majorEvery === 0;
        const outer = r - 10;
        const inner = r - (major ? 22 : 15);
        const p1 = polar(a, outer);
        const p2 = polar(a, inner);
        const labelPos = polar(a, r - 32);
        const activeTick = i / 50 <= pct;
        return (
          <g key={i}>
            <line
              x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
              stroke={activeTick ? color : 'rgba(148,163,184,0.45)'}
              strokeOpacity={major ? 0.95 : 0.55}
              strokeWidth={major ? 2 : 1}
              strokeLinecap="round"
            />
            {major && (
              <text
                x={labelPos.x} y={labelPos.y + 3}
                textAnchor="middle"
                fontSize="7"
                fill={activeTick ? color : 'rgba(148,163,184,0.75)'}
                fontWeight="700"
                style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
              >
                {labelFor(i)}
              </text>
            )}
          </g>
        );
      })}

      {/* needle shadow */}
      <polygon
        points={`${tip.x},${tip.y + 1.5} ${baseL.x},${baseL.y + 1.5} ${tail.x},${tail.y + 1.5} ${baseR.x},${baseR.y + 1.5}`}
        fill="rgba(0,0,0,0.25)"
        style={{ transition: 'all 220ms cubic-bezier(.22,.9,.25,1)' }}
      />
      {/* needle */}
      <polygon
        points={`${tip.x},${tip.y} ${baseL.x},${baseL.y} ${tail.x},${tail.y} ${baseR.x},${baseR.y}`}
        fill={color}
        style={{ transition: 'all 220ms cubic-bezier(.22,.9,.25,1)' }}
        filter="url(#sg-soft)"
      />

      {/* center hub */}
      <circle cx={cx} cy={cy} r="11" fill="#0f172a" stroke={color} strokeWidth="2.5" />
      <circle cx={cx} cy={cy} r="5.5" fill={color} />
      <circle cx={cx} cy={cy - 1.5} r="2" fill="rgba(255,255,255,0.35)" />

      {/* readout */}
      <text
        x={cx} y={168}
        textAnchor="middle"
        fill="var(--text)"
        fontSize="42"
        fontWeight="800"
        style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', letterSpacing: '-1px' }}
      >
        {value >= 100 ? value.toFixed(0) : value.toFixed(2)}
      </text>
      <text
        x={cx} y={188}
        textAnchor="middle"
        fill="rgba(148,163,184,0.9)"
        fontSize="12"
        fontWeight="700"
        letterSpacing="2.5"
        style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
      >
        Mbps
      </text>
      <text
        x={cx} y={206}
        textAnchor="middle"
        fill={color}
        fontSize="10"
        fontWeight="800"
        letterSpacing="2"
        style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
      >
        {statusText}
      </text>
    </svg>
  );
}
