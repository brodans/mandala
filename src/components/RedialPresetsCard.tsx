import { useState } from 'react';
import { Bookmark, Plus, Trash2 } from 'lucide-react';
import type { RedialPreset } from '../hooks/useRedialPresets';
import { showToast } from '../lib/toast';
import { Chip, EmptyState, SectionCard } from './ui';

interface Props {
  presets: RedialPreset[];
  currentNumber: string;
  currentDelay: number;
  currentRing: number;
  currentMax: number;
  onApply: (p: RedialPreset) => void;
  onAdd: (p: Omit<RedialPreset, 'id'>) => void;
  onRemove: (id: string) => void;
}

export default function RedialPresetsCard({ presets, currentNumber, currentDelay, currentRing, currentMax, onApply, onAdd, onRemove }: Props) {
  const [label, setLabel] = useState('');

  const handleSave = () => {
    const clean = label.trim() || (currentNumber ? `Target ${currentNumber}` : 'Preset Baru');
    onAdd({ label: clean, number: currentNumber, delay: currentDelay, ring: currentRing, maxRetries: currentMax });
    setLabel('');
    showToast(`Preset "${clean}" disimpan`, 'success');
  };

  return (
    <SectionCard title={`Preset Cepat (${presets.length})`} icon={<Bookmark size={16} color="var(--accent)" />}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <input className="input" placeholder="Nama preset (mis. Kantor, CS Bank)" value={label} onChange={(e) => setLabel(e.target.value)} style={{ flex: '1 1 180px' }} />
        <button className="btn-ghost" onClick={handleSave} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Plus size={14} /> Simpan Saat Ini
        </button>
      </div>

      {presets.length === 0 ? (
        <EmptyState text="Belum ada preset tersimpan." />
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {presets.map((p) => (
            <div key={p.id} className="card-soft" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <button onClick={() => { onApply(p); showToast(`Preset "${p.label}" diterapkan`, 'info'); }} style={{ textAlign: 'left', flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 13.5, color: 'var(--text)' }}>{p.label}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2, fontFamily: 'ui-monospace, monospace' }}>
                  {p.number || '(Nomor manual)'}
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6 }}>
                  <Chip>Delay {p.delay}s</Chip>
                  <Chip>Ring {p.ring}s</Chip>
                  <Chip>Max {p.maxRetries}×</Chip>
                </div>
              </button>
              <button onClick={() => onRemove(p.id)} style={{ color: 'var(--bad)', padding: 6 }} title="Hapus preset">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
