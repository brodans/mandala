import CustomSelect from './CustomSelect';
import { useState } from 'react';
import { Download, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useCallRules } from '../hooks/useCallRules';
import { downloadTextFile } from '../lib/exportReport';
import { showToast } from '../lib/toast';
import { Chip, EmptyState, SectionCard } from './ui';

export default function CallWhitelistPanel() {
  const { rules, addRule, removeRule, testNumber, exportRules, importRules } = useCallRules();
  const [pattern, setPattern] = useState('');
  const [type, setType] = useState<'allow' | 'block'>('block');
  const [note, setNote] = useState('');
  const [probe, setProbe] = useState('');

  const probeRes = probe.trim() ? testNumber(probe) : null;

  const handleAdd = () => {
    if (!addRule(pattern, type, note)) {
      showToast('Masukkan pola nomor terlebih dahulu', 'warn');
      return;
    }
    showToast(`Aturan ${type === 'allow' ? 'Izinkan' : 'Blokir'} ditambahkan`, 'success');
    setPattern('');
    setNote('');
  };

  const handleExport = () => {
    downloadTextFile('mandala-call-rules.json', exportRules(), 'application/json');
    showToast('Aturan panggilan diexport', 'success');
  };

  const handleImport = () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      try {
        const count = importRules(await f.text());
        showToast(`${count} aturan berhasil diimport`, 'success');
      } catch {
        showToast('File aturan tidak valid', 'error');
      }
    };
    inp.click();
  };

  return (
    <SectionCard
      title={`Aturan Nomor Kustom (${rules.length})`}
      icon={<ShieldCheck size={16} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn-ghost" onClick={handleExport} style={{ padding: '6px 9px' }} title="Export JSON"><Download size={13} /></button>
          <button className="btn-ghost" onClick={handleImport} style={{ padding: '6px 9px' }} title="Import JSON"><Upload size={13} /></button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input className="input" placeholder="Contoh: 021* atau +62812..." value={pattern} onChange={(e) => setPattern(e.target.value)} style={{ flex: '1 1 180px' }} />
          <CustomSelect
            value={type}
            onChange={(v) => setType(v as 'allow' | 'block')}
            options={[{value:'block',label:'Blokir'},{value:'allow',label:'Izinkan'}]}
            style={{ width: 140, flex: '0 0 140px' }}
          />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input className="input" placeholder="Catatan (mis. Spam Telemarketing)" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: '1 1 200px' }} />
          <button className="btn-primary" onClick={handleAdd} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 16px' }}>
            <Plus size={15} /> Tambah
          </button>
        </div>
      </div>

      {/* Quick number rule tester */}
      <div className="card-soft" style={{ padding: 12, marginBottom: 12 }}>
        <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--muted)', marginBottom: 6 }}>Uji Pola Nomor</div>
        <input className="input" placeholder="Ketik nomor telepon untuk uji pencocokan..." value={probe} onChange={(e) => setProbe(e.target.value)} />
        {probeRes && (
          <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: probeRes.action === 'block' ? 'var(--bad)' : probeRes.action === 'allow' ? 'var(--good)' : 'var(--muted)' }}>
            Hasil: {probeRes.action === 'block' ? `DIBLOKIR (cocok "${probeRes.matched?.pattern}")` : probeRes.action === 'allow' ? `DIIZINKAN (cocok "${probeRes.matched?.pattern}")` : 'Ikuti mode screening default'}
          </div>
        )}
      </div>

      {rules.length === 0 ? (
        <EmptyState text="Belum ada aturan nomor kustom. Gunakan wildcard * untuk prefix (contoh: 021*)." />
      ) : (
        <div style={{ display: 'grid', gap: 6, maxHeight: 260, overflow: 'auto' }}>
          {rules.map((r) => (
            <div key={r.id} className="card-soft" style={{ padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 800, fontSize: 13 }}>{r.pattern}</span>
                  <Chip tone={r.type === 'block' ? 'var(--bad)' : 'var(--good)'}>{r.type === 'block' ? 'BLOKIR' : 'IZINKAN'}</Chip>
                </div>
                {r.note && <div style={{ fontSize: 11, color: 'var(--muted2)', marginTop: 2 }}>{r.note}</div>}
              </div>
              <button onClick={() => removeRule(r.id)} style={{ color: 'var(--bad)', padding: 6 }} title="Hapus aturan">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
