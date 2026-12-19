import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Code2, Copy, Download, Play, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { SectionCard, Chip, InfoNote } from './ui';
import { showAlert } from '../lib/uiDialog';
import {
  applyEnvToRequest,
  copyText,
  downloadTextFile,
  type EnvVars,
  type ProxyRequestDraft,
} from '../lib/proxyTools';
import {
  SCRIPT_TEMPLATE,
  createDefaultScript,
  normalizeScripts,
  parseProxyBundle,
  runProxyScript,
  type ProxyMockResponse,
  type ProxyRule,
  type ProxyScript,
  type ProxyScriptRun,
} from '../lib/proxyRules';

interface Props {
  scripts: ProxyScript[];
  setScripts: Dispatch<SetStateAction<ProxyScript[]>>;
  rules: ProxyRule[];
  env: EnvVars;
  req: ProxyRequestDraft;
  onApply: (request: ProxyRequestDraft, mock?: ProxyMockResponse, logs?: string[]) => void;
  onOpenRules: () => void;
}

function fieldLabel(): React.CSSProperties {
  return { fontSize: 11, fontWeight: 700, color: 'var(--muted)' };
}

export default function ProxyScriptsPanel({ scripts, setScripts, rules, env, req, onApply, onOpenRules }: Props) {
  const [selectedId, setSelectedId] = useState<string>(() => scripts[0]?.id || '');
  const [testResult, setTestResult] = useState<ProxyScriptRun | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(() => scripts.find((s) => s.id === selectedId) || scripts[0] || null, [scripts, selectedId]);
  const resolvedReq = useMemo(() => applyEnvToRequest(req, env), [req, env]);
  const usedBy = useMemo(() => {
    if (!selected) return 0;
    return rules.filter((r) => r.action === 'script' && r.scriptId === selected.id).length;
  }, [rules, selected]);

  const updateScript = (id: string, patch: Partial<ProxyScript>) => {
    setScripts((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s)));
    setTestResult(null);
  };

  const addScript = (partial?: Partial<ProxyScript>) => {
    const next = createDefaultScript(partial);
    setScripts((prev) => [next, ...prev]);
    setSelectedId(next.id);
    setTestResult(null);
  };

  const duplicate = (script: ProxyScript) => {
    const copy: ProxyScript = {
      ...script,
      id: createDefaultScript().id,
      name: `${script.name} (copy)`,
      updatedAt: Date.now(),
    };
    setScripts((prev) => [copy, ...prev]);
    setSelectedId(copy.id);
    setTestResult(null);
  };

  const remove = (script: ProxyScript) => {
    setScripts((prev) => prev.filter((s) => s.id !== script.id));
    if (selectedId === script.id) setSelectedId('');
    setTestResult(null);
  };

  const exportScripts = () => {
    const payload = { app: 'mandala-proxypin', version: 1, exportedAt: new Date().toISOString(), scripts };
    downloadTextFile(`mandala-proxipin-scripts-${Date.now()}.json`, JSON.stringify(payload, null, 2));
  };

  const importScripts = async (file: File) => {
    try {
      const parsed = parseProxyBundle(JSON.parse(await file.text()));
      const incoming = parsed.scripts ? normalizeScripts(parsed.scripts) : [];
      if (!incoming.length) throw new Error('Tidak ada script di file ini');
      setScripts((prev) => {
        const have = new Set(prev.map((s) => s.id));
        return [...incoming.filter((s) => !have.has(s.id)), ...prev].slice(0, 200);
      });
      setSelectedId(incoming[0].id);
      setTestResult(null);
      showAlert(`${incoming.length} script diimpor.`, { title: 'Import Scripts' });
    } catch (e: any) {
      showAlert(`Import gagal: ${e?.message || e}`, { title: 'Import Scripts' });
    }
  };

  const runSelected = () => {
    if (!selected) { showAlert('Pilih atau buat script dulu.', { title: 'Script Kosong' }); return; }
    setTestResult(runProxyScript(selected, resolvedReq, env));
  };

  const applyResult = () => {
    if (!testResult) return;
    if (testResult.error) { showAlert(`Script error: ${testResult.error}`, { title: 'Tidak Bisa Diterapkan' }); return; }
    onApply(testResult.request, testResult.mock, testResult.logs);
  };

  const copyResult = () => {
    if (!testResult) return;
    copyText([
      `Script: ${selected?.name || '-'}`,
      testResult.error ? `Error: ${testResult.error}` : 'OK',
      '',
      'Log:',
      ...(testResult.logs.length ? testResult.logs : ['(kosong)']),
      '',
      'Request hasil:',
      JSON.stringify(testResult.request, null, 2),
      ...(testResult.mock ? ['', `Mock ${testResult.mock.statusCode}:`, testResult.mock.headers, testResult.mock.body] : []),
    ].join('\n'));
  };

  return (
    <SectionCard
      title="Script Manager"
      icon={<Code2 size={16} color="var(--accent)" />}
      right={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-primary" onClick={() => addScript()} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Plus size={14} /> Script Baru</button>
          <button className="btn-ghost" onClick={exportScripts} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Download size={14} /> Export</button>
          <button className="btn-ghost" onClick={() => importRef.current?.click()} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Upload size={14} /> Import</button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importScripts(f).catch((err) => showAlert(String(err), { title: 'Import Scripts' }));
              e.currentTarget.value = '';
            }}
          />
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)' }}>Daftar Script ({scripts.length})</div>
          {scripts.length === 0 ? (
            <div className="card-soft" style={{ padding: 14, color: 'var(--muted)', fontSize: 12.5 }}>
              Belum ada script. Klik <b>Script Baru</b> untuk membuat script yang bisa dipanggil rule bertipe <b>Script</b>.
            </div>
          ) : scripts.map((s) => {
            const active = selected?.id === s.id;
            const usage = rules.filter((r) => r.action === 'script' && r.scriptId === s.id).length;
            return (
              <button
                key={s.id}
                onClick={() => { setSelectedId(s.id); setTestResult(null); }}
                style={{
                  textAlign: 'left',
                  padding: 10,
                  borderRadius: 12,
                  border: `1px solid ${active ? 'color-mix(in srgb, var(--accent) 45%, transparent)' : 'var(--border-subtle)'}`,
                  background: active ? 'color-mix(in srgb, var(--accent) 9%, transparent)' : 'rgba(255,255,255,0.02)',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontWeight: 800, fontSize: 12.5, color: 'var(--text)', wordBreak: 'break-word' }}>{s.name || '(tanpa nama)'}</span>
                  <Chip tone={s.enabled ? 'var(--good)' : 'var(--muted)'}>{s.enabled ? 'Aktif' : 'Nonaktif'}</Chip>
                </div>
                {s.description && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{s.description}</div>}
                <div style={{ fontSize: 10.5, color: 'var(--muted2)' }}>{s.code.split('\n').length} baris • dipakai {usage} rule</div>
              </button>
            );
          })}
          {scripts.length > 0 && (
            <button className="btn-ghost" onClick={onOpenRules} style={{ padding: '7px 10px', fontSize: 11.5 }}>Buka Rules →</button>
          )}
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {selected ? (
            <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 10 }}>
              <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))' }}>
                <label style={{ display: 'grid', gap: 5 }}>
                  <span style={fieldLabel()}>Nama Script</span>
                  <input className="input" value={selected.name} onChange={(e) => updateScript(selected.id, { name: e.target.value })} />
                </label>
                <label style={{ display: 'grid', gap: 5 }}>
                  <span style={fieldLabel()}>Deskripsi (opsional)</span>
                  <input className="input" value={selected.description || ''} onChange={(e) => updateScript(selected.id, { description: e.target.value })} placeholder="Fungsi script..." />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button className={`chip ${selected.enabled ? 'active' : ''}`} style={{ cursor: 'pointer', color: selected.enabled ? 'var(--good)' : 'var(--muted)' }} onClick={() => updateScript(selected.id, { enabled: !selected.enabled })}>
                  {selected.enabled ? 'Enabled' : 'Disabled'}
                </button>
                <Chip tone={usedBy > 0 ? 'var(--accent)' : 'var(--muted)'}>Dipakai {usedBy} rule</Chip>
                <div style={{ flex: 1 }} />
                <button className="btn-ghost" onClick={() => updateScript(selected.id, { code: SCRIPT_TEMPLATE })} style={{ padding: '6px 9px', fontSize: 11 }}><RotateCcw size={13} /> Template</button>
                <button className="btn-ghost" onClick={() => duplicate(selected)} style={{ padding: '6px 9px', fontSize: 11 }}><Copy size={13} /> Duplikat</button>
                <button className="btn-ghost" onClick={() => remove(selected)} style={{ padding: '6px 9px', fontSize: 11, color: 'var(--bad)' }}><Trash2 size={13} /> Hapus</button>
              </div>
              <label style={{ display: 'grid', gap: 5 }}>
                <span style={fieldLabel()}>Kode Script (JavaScript sinkron)</span>
                <textarea
                  className="input"
                  spellCheck={false}
                  value={selected.code}
                  onChange={(e) => updateScript(selected.id, { code: e.target.value })}
                  style={{ minHeight: 240, fontFamily: 'var(--mono)', fontSize: 12, lineHeight: 1.55 }}
                />
              </label>
              <div style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.7 }}>
                Variabel tersedia: <code>req</code> (<code>{'{ method, url, headers, body }'}</code>), <code>env</code>, dan <code>console.log/warn/error</code> yang masuk ke log hasil.
                Kembalikan <code>req</code> yang sudah diubah, atau <code>{'{ response: { statusCode, headers, body } }'}</code> untuk mock response, atau <code>{'{ request, response }'}</code> untuk keduanya.
                Script dijalankan lokal & sinkron (hindari loop tak terbatas).
              </div>
            </div>
          ) : (
            <div className="card-soft" style={{ padding: 14, color: 'var(--muted)', fontSize: 12.5 }}>
              Pilih script di kiri atau buat script baru untuk mulai mengedit.
            </div>
          )}

          <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)' }}>Test Script dengan Request Composer</div>
              <button className="btn-primary" onClick={runSelected} disabled={!selected} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Play size={13} /> Jalankan Script</button>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', fontFamily: 'var(--mono)', wordBreak: 'break-all' }}>
              {resolvedReq.method} {resolvedReq.url || '(URL kosong)'}
            </div>
            {testResult && (
              <>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Chip tone={testResult.error ? 'var(--bad)' : testResult.mock ? 'var(--accent)' : 'var(--good)'}>
                    {testResult.error ? 'Error' : testResult.mock ? `Mock ${testResult.mock.statusCode}` : 'OK'}
                  </Chip>
                  <div style={{ flex: 1 }} />
                  <button className="btn-ghost" onClick={copyResult} style={{ padding: '6px 9px', fontSize: 11 }}><Copy size={13} /> Copy Hasil</button>
                  <button className="btn-primary" onClick={applyResult} disabled={!!testResult.error} style={{ padding: '6px 10px', fontSize: 11 }}>Terapkan ke Composer</button>
                </div>
                {testResult.error && <div style={{ fontSize: 12, color: 'var(--bad)' }}>{testResult.error}</div>}
                <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldLabel()}>Log Script</span>
                    <div className="card-soft" style={{ padding: 9, minHeight: 90, maxHeight: 180, overflow: 'auto', fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--muted)', display: 'grid', gap: 3, alignContent: 'start' }}>
                      {testResult.logs.length === 0 ? '(tidak ada log)' : testResult.logs.map((l, i) => <div key={i} style={{ whiteSpace: 'pre-wrap', color: 'var(--text)' }}>{l}</div>)}
                    </div>
                  </label>
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldLabel()}>Request Hasil</span>
                    <textarea className="input" readOnly value={JSON.stringify(testResult.request, null, 2)} style={{ minHeight: 90, fontFamily: 'var(--mono)', fontSize: 11 }} />
                  </label>
                </div>
                {testResult.mock && (
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldLabel()}>Mock Response ({testResult.mock.statusCode})</span>
                    <textarea className="input" readOnly value={`Headers:\n${testResult.mock.headers || '(kosong)'}\n\nBody:\n${testResult.mock.body}`} style={{ minHeight: 100, fontFamily: 'var(--mono)', fontSize: 11 }} />
                  </label>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      <InfoNote>Script bisa dipakai oleh rule dengan action <b>Script</b>. Simpan beberapa skrip (misalnya penambah header auth, normalisasi body, atau mock response) lalu pilih di editor rule. Script dijalankan di perangkat tanpa mengirim kode ke server.</InfoNote>
    </SectionCard>
  );
}
