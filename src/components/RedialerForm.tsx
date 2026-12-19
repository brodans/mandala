interface Props {
  number: string; setNumber: (v: string) => void;
  delay: number; setDelay: (v: number) => void;
  ring: number; setRing: (v: number) => void;
  maxRetries: number; setMaxRetries: (v: number) => void;
}

export default function RedialerForm({ number, setNumber, delay, setDelay, ring, setRing, maxRetries, setMaxRetries }: Props) {
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <label style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#9fb4d6' }}>Nomor Tujuan</span>
        <input className="input" placeholder="Contoh: 08123456789" value={number} onChange={(e) => setNumber(e.target.value)} />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#9fb4d6' }}>Delay (detik)</span>
          <input className="input" type="number" min={1} max={120} value={delay} onChange={(e) => setDelay(Number(e.target.value || 1))} />
        </label>
        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#9fb4d6' }}>Durasi Ring (d)</span>
          <input className="input" type="number" min={5} max={120} value={ring} onChange={(e) => setRing(Number(e.target.value || 5))} />
        </label>
        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#9fb4d6' }}>Maks. Retry</span>
          <input className="input" type="number" min={1} max={9999} value={maxRetries} onChange={(e) => setMaxRetries(Number(e.target.value || 1))} />
        </label>
      </div>
    </div>
  );
}
