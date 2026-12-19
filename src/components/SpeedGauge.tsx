interface Props { value: number; phase: string; }

export default function SpeedGauge({ value, phase }: Props) {
  const max = 100;
  const pct = Math.min(Math.max(value / max, 0), 1);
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
    phase === 'download' ? 'var(--good)' :
    phase === 'upload' ? 'var(--warn)' :
    phase === 'complete' ? 'var(--good)' :
    phase === 'error' ? 'var(--bad)' :
    'var(--accent)';

  return (
    <svg viewBox="0 0 220 190" style={{ width: 'min(300px, 100%)', display: 'block', margin: '0 auto' }}>
      {/* Track */}
      <path
        d={arc(startAngle, totalSweep)}
        fill="none"
        stroke="color-mix(in srgb, var(--surface-variant) 80%, transparent)"
        strokeWidth="18"
        strokeLinecap="round"
      />
      {/* Active progress */}
      <path
        d={arc(startAngle, Math.max(0.5, pct * totalSweep))}
        fill="none"
        stroke={color}
        strokeWidth="18"
        strokeLinecap="round"
        style={{ transition: 'd 0.25s ease, stroke 0.25s ease' }}
      />
      {/* Tick marks (exact Kotlin 0..10 style) */}
      {Array.from({ length: 11 }, (_, i) => {
        const a = startAngle + (totalSweep * i) / 10;
        const p1 = polar(a, r - 15);
        const p2 = polar(a, r - 24);
        return (
          <line
            key={i}
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke="var(--muted)"
            strokeOpacity="0.6"
            strokeWidth="2"
            strokeLinecap="round"
          />
        );
      })}
      {/* Large centered monospace speed readout */}
      <text
        x={cx}
        y={122}
        textAnchor="middle"
        fill="var(--text)"
        fontSize="44"
        fontWeight="900"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {value.toFixed(1)}
      </text>
      <text
        x={cx}
        y={144}
        textAnchor="middle"
        fill="var(--muted)"
        fontSize="13"
        fontWeight="800"
        letterSpacing="2"
      >
        Mbps
      </text>
    </svg>
  );
}
