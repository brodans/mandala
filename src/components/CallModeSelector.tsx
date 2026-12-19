interface Props {
  mode: number;
  onChange: (mode: number) => void;
}

export default function CallModeSelector({ mode, onChange }: Props) {
  const options = [
    { value: 0, title: 'Blokir Semua Panggilan', desc: 'Semua panggilan masuk akan ditolak secara otomatis.' },
    { value: 1, title: 'Blokir Nomor Tidak Dikenal / Private', desc: 'Hanya nomor tanpa identitas (private/unknown) yang ditolak.' },
  ];

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {options.map((opt) => (
        <label key={opt.value} className="card-soft" style={{ padding: 14, display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer', borderColor: mode === opt.value ? '#3b82f6' : undefined }}>
          <input type="radio" name="blockMode" checked={mode === opt.value} onChange={() => onChange(opt.value)} style={{ marginTop: 3 }} />
          <div>
            <div style={{ fontWeight: 800 }}>{opt.title}</div>
            <div style={{ fontSize: 12, color: '#8ea3c0', marginTop: 4 }}>{opt.desc}</div>
          </div>
        </label>
      ))}
    </div>
  );
}
