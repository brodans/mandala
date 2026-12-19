interface Props {
  values: number[];
  color?: string;
  max?: number;
  min?: number;
  height?: number;
}

export default function MiniBars({ values, color = '#3b82f6', max = 0, min = -130, height = 72 }: Props) {
  const w = 320;
  const h = height;
  const pad = 6;
  const vals = values.length ? values : [-100, -100, -100, -100, -100];
  const hi = max || Math.max(...vals, -50);
  const lo = min || Math.min(...vals, -120);
  const range = Math.max(1, hi - lo);
  const pts = vals.map((v, i) => {
    const x = pad + (i * (w - pad * 2)) / Math.max(1, vals.length - 1);
    const y = h - pad - ((v - lo) / range) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const area = `${pad},${h - pad} ${pts} ${w - pad},${h - pad}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height, display: 'block' }}>
      <defs>
        <linearGradient id={`g-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.45" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polyline points={area} fill={`url(#g-${color.replace('#', '')})`} stroke="none" />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
