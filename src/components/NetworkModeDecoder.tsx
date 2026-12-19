import { useState } from 'react';
import { CheckCircle2, Layers } from 'lucide-react';
import { ANDROID_NETWORK_MODES, VOLTE_CHECKLIST } from '../data/androidModes';
import { Chip, SectionCard } from './ui';

export default function NetworkModeDecoder() {
  const [filter5g, setFilter5g] = useState(false);
  const [showVolte, setShowVolte] = useState(false);

  const modes = ANDROID_NETWORK_MODES.filter((m) => (!filter5g ? true : m.techs.includes('5G')));

  return (
    <SectionCard
      title="Kamus Mode Jaringan Android & VoLTE"
      icon={<Layers size={16} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 6 }}>
          <button className={`pill-tab ${filter5g ? 'active' : ''}`} onClick={() => setFilter5g((v) => !v)}>5G</button>
          <button className={`pill-tab ${showVolte ? 'active' : ''}`} onClick={() => setShowVolte((v) => !v)}>VoLTE</button>
        </div>
      }
    >
      {showVolte ? (
        <div style={{ display: 'grid', gap: 8 }}>
          {VOLTE_CHECKLIST.map((v) => (
            <div key={v.step} className="card-soft" style={{ padding: 12, display: 'flex', gap: 10 }}>
              <CheckCircle2 size={17} color="var(--good)" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontWeight: 800, fontSize: 13 }}>{v.step}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>{v.detail}</div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 8, maxHeight: 340, overflow: 'auto', paddingRight: 2 }}>
          {modes.map((m) => (
            <div key={m.id} className="card-soft" style={{ padding: 11 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ fontWeight: 800, fontSize: 13 }}>
                  <span style={{ color: 'var(--accent)', fontFamily: 'ui-monospace, monospace', marginRight: 6 }}>#{m.id}</span>
                  {m.label}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {m.techs.map((t) => <Chip key={t}>{t}</Chip>)}
                  {!m.supportsVoiceFallback && <Chip tone="var(--warn)">Butuh VoLTE</Chip>}
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>{m.description}</div>
              <div style={{ fontSize: 11, color: 'var(--muted2)', marginTop: 2 }}>Cocok untuk: {m.recommendedFor}</div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
