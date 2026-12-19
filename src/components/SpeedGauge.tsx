interface Props { value: number; phase: string; max?: number; }

export default function SpeedGauge({ value, phase, max = 100 }: Props) {
  // dynamic max for nicer needle movement
  const dynamicMax = Math.max(max, value <= 50 ? 50 : value <= 100 ? 100 : value <= 200 ? 200 : value <= 500 ? 500 : 1000);
  const pct = Math.min(Math.max(value / dynamicMax, 0), 1);
  const startAngle = 140;
  const totalSweep = 260;
  const r = 84;
  const cx = 110;
  const cy = 112;

  const polar = (a: number, radius = r) => {
    const rad = (a * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };
  const arc = (a0: number, sw: number) => {
    const p0 = polar(a0);
    const p1 = polar(a0 + sw);
    const large = sw > 180 ? 1 : 0;
    return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
  };

  const color =
    phase === 'ping' ? 'var(--accent)' :
    phase === 'download' ? '#22c55e' :
    phase === 'upload' ? '#f59e0b' :
    phase === 'complete' ? '#22c55e' :
    phase === 'error' ? '#ef4444' :
    'var(--accent)';

  const needleAngle = startAngle + pct * totalSweep;
  const needleTip = polar(needleAngle, r - 18);
  const needleBaseL = polar(needleAngle - 90, 5);
  const needleBaseR = polar(needleAngle + 90, 5);

  const labelFor = (i: number) => Math.round((dynamicMax * i) / 10);

  return (
    <svg viewBox="0 0 220 200" style={{ width: 'min(340px, 100%)', display: 'block', margin: '0 auto' }}>
      <defs>
        <filter id="glow">
          <feGaussianBlur stdDeviation="2.5" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Track */}
      <path d={arc(startAngle, totalSweep)} fill="none" stroke="color-mix(in srgb, var(--surface-variant) 80%, transparent)" strokeWidth="16" strokeLinecap="round" />
      {/* Active progress */}
      <path d={arc(startAngle, Math.max(0.8, pct * totalSweep))} fill="none" stroke={color} strokeWidth="16" strokeLinecap="round" style={{ transition: 'all 0.25s ease' }} filter="url(#glow)" />

      {/* Tick marks */}
      {Array.from({ length: 11 }, (_, i) => {
        const a = startAngle + (totalSweep * i) / 10;
        const major = i % 5 === 0;
        const p1 = polar(a, r - 12);
        const p2 = polar(a, r - (major ? 24 : 19));
        const lp = polar(a, r - 34);
        return (
          <g key={i}>
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="var(--muted)" strokeOpacity={major ? 0.85 : 0.45} strokeWidth={major ? 2.2 : 1.4} strokeLinecap="round" />
            {major && <text x={lp.x} y={lp.y + 3} textAnchor="middle" fontSize="7.5" fill="var(--muted)" fontWeight="700">{labelFor(i)}</text>}
          </g>
        );
      })}

      {/* Needle */}
      <polygon points={`${needleTip.x},${needleTip.y} ${needleBaseL.x},${needleBaseL.y} ${needleBaseR.x},${needleBaseR.y}`} fill={color} style={{ transition: 'all 0.25s ease' }} />
      <circle cx={cx} cy={cy} r="8" fill="var(--surface)" stroke={color} strokeWidth="2.5" />
      <circle cx={cx} cy={cy} r="3" fill={color} />

      {/* Readout */}
      <text x={cx} y={150} textAnchor="middle" fill="var(--text)" fontSize="40" fontWeight="900" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
        {value.toFixed(1)}
      </text>
      <text x={cx} y={168} textAnchor="middle" fill="var(--muted)" fontSize="12" fontWeight="800" letterSpacing="2">
        Mbps
      </text>
      <text x={cx} y={186} textAnchor="middle" fill={color} fontSize="10" fontWeight="800" letterSpacing="1">
        {phase === 'download' ? 'DOWNLOAD' : phase === 'upload' ? 'UPLOAD' : phase === 'ping' ? 'PING TEST' : phase === 'complete' ? 'SELESAI' : 'SPEED TEST'}
      </text>
    </svg>
  );
}
