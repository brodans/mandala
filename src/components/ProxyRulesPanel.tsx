import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Copy, Download, Play, Plus, Trash2, Upload, Wand2 } from 'lucide-react';
import { SectionCard, Chip, InfoNote } from './ui';
import CustomSelect from './CustomSelect';
import { showAlert } from '../lib/uiDialog';
import {
  applyEnvToRequest,
  copyText,
  downloadTextFile,
  missingEnvVars,
  type EnvVars,
  type ProxyRequestDraft,
} from '../lib/proxyTools';
import {
  PROXY_RULE_PRESETS,
  RULE_ACTIONS,
  RULE_MATCH_TYPES,
  RULE_METHODS,
  createDefaultRule,
  evaluateRules,
  normalizeScripts,
  parseProxyBundle,
  ruleSummary,
  summarizeRules,
  validateRule,
  type ProxyMatchedRule,
  type ProxyMockResponse,
  type ProxyRule,
  type ProxyRuleAction,
  type ProxyRuleMatchType,
  type ProxyRuleMethod,
  type ProxyRuleResult,
  type ProxyScript,
} from '../lib/proxyRules';

interface Props {
  rules: ProxyRule[];
  setRules: Dispatch<SetStateAction<ProxyRule[]>>;
  scripts: ProxyScript[];
  setScripts: Dispatch<SetStateAction<ProxyScript[]>>;
  env: EnvVars;
  req: ProxyRequestDraft;
  onApply: (request: ProxyRequestDraft, mock?: ProxyMockResponse, logs?: string[]) => void;
  onOpenScripts: () => void;
}

const actionTone = (action: ProxyRuleAction): string => {
  if (action === 'block') return 'var(--bad)';
  if (action === 'mock' || action === 'redirect') return 'var(--accent)';
  if (action === 'delay') return 'var(--warn)';
  if (action === 'script') return '#a78bfa';
  return 'var(--good)';
};

function fieldStyle(): React.CSSProperties {
  return { fontSize: 11, fontWeight: 700, color: 'var(--muted)' };
}

export default function ProxyRulesPanel({ rules, setRules, scripts, setScripts, env, req, onApply, onOpenScripts }: Props) {
  const importRef = useRef<HTMLInputElement | null>(null);
  const [testReq, setTestReq] = useState<ProxyRequestDraft>({ ...req });
  const [testResult, setTestResult] = useState<ProxyRuleResult | null>(null);

  const summary = useMemo(() => summarizeRules(rules), [rules]);
  const testMissing = useMemo(() => missingEnvVars(testReq, env), [testReq, env]);

  const updateRule = (id: string, patch: Partial<ProxyRule>) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRule = (partial?: Partial<ProxyRule>) => {
    const next = createDefaultRule(partial);
    setRules((prev) => [next, ...prev]);
  };

  const addPreset = (presetId: string) => {
    const preset = PROXY_RULE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    addRule({ ...preset.rule, name: preset.rule.name || preset.label });
  };

  const moveRule = (index: number, dir: -1 | 1) => {
    setRules((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const duplicateRule = (rule: ProxyRule) => {
    const copy: ProxyRule = { ...rule, id: createDefaultRule().id, name: `${rule.name} (copy)`, createdAt: Date.now() };
    setRules((prev) => [copy, ...prev]);
  };

  const toggleMethod = (rule: ProxyRule, method: ProxyRuleMethod) => {
    let next: ProxyRuleMethod[];
    if (method === 'ANY') {
      next = ['ANY'];
    } else {
      const cur = (rule.methods || ['ANY']).filter((m) => m !== 'ANY');
      next = cur.includes(method) ? cur.filter((m) => m !== method) : [...cur, method];
      if (!next.length) next = ['ANY'];
    }
    updateRule(rule.id, { methods: next });
  };

  const exportBundle = () => {
    const payload = {
      app: 'mandala-proxypin',
      version: 1,
      exportedAt: new Date().toISOString(),
      rules,
      scripts,
    };
    downloadTextFile(`mandala-proxipin-rules-${Date.now()}.json`, JSON.stringify(payload, null, 2));
  };

  const importBundle = async (file: File) => {
    try {
      const parsed = parseProxyBundle(JSON.parse(await file.text()));
      const newRules = parsed.rules ?? [];
      const newScripts = parsed.scripts ? normalizeScripts(parsed.scripts) : [];
      if (newRules.length) {
        setRules((prev) => {
          const have = new Set(prev.map((r) => r.id));
          return [...newRules.filter((r) => !have.has(r.id)), ...prev].slice(0, 500);
        });
      }
      if (newScripts.length) {
        setScripts((prev) => {
          const have = new Set(prev.map((s) => s.id));
          return [...newScripts.filter((s) => !have.has(s.id)), ...prev].slice(0, 200);
        });
      }
      showAlert(`Import selesai: ${newRules.length} rule, ${newScripts.length} script ditambahkan (duplikat ID dilewati).`, { title: 'Import Rules' });
    } catch (e: any) {
      showAlert(`Import gagal: ${e?.message || e}`, { title: 'Import Rules' });
    }
  };

  const simulate = () => {
    const resolved = applyEnvToRequest(testReq, env);
    setTestResult(evaluateRules(rules, scripts, env, resolved));
  };

  const applyResult = () => {
    if (!testResult) return;
    if (testResult.blocked && !testResult.mock) {
      showAlert('Request diblokir oleh rule; tidak ada request yang bisa diterapkan. Nonaktifkan rule block untuk menguji lanjut.', { title: 'Request Diblokir' });
      return;
    }
    onApply(testResult.request, testResult.mock, testResult.logs);
  };

  const copyTestOutput = () => {
    if (!testResult) return;
    const parts = [
      `Matched: ${testResult.matched.length}${testResult.blocked ? ' • BLOCKED' : ''}${testResult.mock ? ` • MOCK ${testResult.mock.statusCode}` : ''}${testResult.delayMs ? ` • DELAY ${testResult.delayMs}ms` : ''}`,
      '',
      'Request hasil:',
      JSON.stringify(testResult.request, null, 2),
      ...(testResult.mock ? ['', `Mock Response (${testResult.mock.statusCode}):`, testResult.mock.headers, testResult.mock.body] : []),
      '',
      'Log:',
      ...testResult.logs,
      ...testResult.notes,
    ];
    copyText(parts.join('\n'));
  };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <SectionCard
        title="Rules / Rewrite Manager"
        icon={<Wand2 size={16} color="var(--accent)" />}
        right={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="input"
              value=""
              onChange={(e) => { addPreset(e.target.value); }}
              style={{ width: 'auto', minWidth: 150, padding: '7px 10px', fontSize: 11.5 }}
              aria-label="Tambah dari preset"
            >
              <option value="">+ Preset rule...</option>
              {PROXY_RULE_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <button className="btn-primary" onClick={() => addRule()} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={14} /> Tambah Rule
            </button>
            <button className="btn-ghost" onClick={exportBundle} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Download size={14} /> Export
            </button>
            <button className="btn-ghost" onClick={() => importRef.current?.click()} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Upload size={14} /> Import
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importBundle(f).catch((err) => showAlert(String(err), { title: 'Import Rules' }));
                e.currentTarget.value = '';
              }}
            />
          </div>
        }
      >
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip tone="var(--accent)">{summary.total} rule</Chip>
            <Chip tone="var(--good)">{summary.enabled} aktif</Chip>
            {summary.invalid > 0 && <Chip tone="var(--warn)">{summary.invalid} perlu perbaikan</Chip>}
            {Object.entries(summary.byAction).map(([action, count]) => (
              <Chip key={action} tone="var(--muted)">{action}: {count}</Chip>
            ))}
          </div>

          {rules.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: 13, padding: 12 }}>
              Belum ada rule. Tambahkan rule baru atau pilih preset untuk mulai filter, redirect, rewrite header/body, mock response, delay, atau script.
            </div>
          ) : rules.map((r, idx) => {
            const issues = validateRule(r);
            const action = RULE_ACTIONS.find((a) => a.value === r.action);
            const activeScript = scripts.find((s) => s.id === r.scriptId);
            return (
              <div key={r.id} className="card-soft" style={{ padding: 12, display: 'grid', gap: 9, borderColor: r.enabled === false ? 'var(--border-subtle)' : `color-mix(in srgb, ${actionTone(r.action)} 35%, transparent)` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0, flex: '1 1 200px' }}>
                    <Chip tone={r.enabled === false ? 'var(--muted)' : actionTone(r.action)}>#{idx + 1} {action?.label || r.action}</Chip>
                    <input
                      className="input"
                      value={r.name}
                      onChange={(e) => updateRule(r.id, { name: e.target.value })}
                      placeholder="Nama rule"
                      style={{ minWidth: 0, flex: 1, fontSize: 12.5, fontWeight: 700 }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button className={`chip ${r.enabled !== false ? 'active' : ''}`} style={{ cursor: 'pointer', color: r.enabled !== false ? 'var(--good)' : 'var(--muted)' }} onClick={() => updateRule(r.id, { enabled: r.enabled === false })}>
                      {r.enabled !== false ? 'Enabled' : 'Disabled'}
                    </button>
                    <button className="btn-ghost" style={{ padding: '5px 7px' }} title="Naikkan prioritas" disabled={idx === 0} onClick={() => moveRule(idx, -1)}><ArrowUp size={13} /></button>
                    <button className="btn-ghost" style={{ padding: '5px 7px' }} title="Turunkan prioritas" disabled={idx === rules.length - 1} onClick={() => moveRule(idx, 1)}><ArrowDown size={13} /></button>
                    <button className="btn-ghost" style={{ padding: '5px 7px' }} title="Duplikat rule" onClick={() => duplicateRule(r)}><Copy size={13} /></button>
                    <button className="btn-ghost" style={{ padding: '5px 7px', color: 'var(--bad)' }} title="Hapus rule" onClick={() => setRules((prev) => prev.filter((x) => x.id !== r.id))}><Trash2 size={13} /></button>
                  </div>
                </div>

                <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))' }}>
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldStyle()}>Tipe Match</span>
                    <CustomSelect
                      value={r.matchType}
                      onChange={(v) => updateRule(r.id, { matchType: v as ProxyRuleMatchType })}
                      options={RULE_MATCH_TYPES.map((m) => ({ value: m.value, label: m.label }))}
                    />
                  </label>
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldStyle()}>Pola Match</span>
                    <input
                      className="input"
                      value={r.match}
                      onChange={(e) => updateRule(r.id, { match: e.target.value })}
                      placeholder={r.matchType === 'domain' ? 'example.com' : r.matchType === 'regex' ? '^https://api\\.' : r.matchType === 'wildcard' ? '*://*.example.com/*' : r.matchType === 'exact' ? 'https://example.com/path' : 'teks di URL'}
                      style={{ fontFamily: 'var(--mono)', fontSize: 12 }}
                    />
                  </label>
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldStyle()}>Action</span>
                    <CustomSelect
                      value={r.action}
                      onChange={(v) => updateRule(r.id, { action: v as ProxyRuleAction })}
                      options={RULE_ACTIONS.map((a) => ({ value: a.value, label: a.label }))}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ ...fieldStyle(), marginRight: 2 }}>Method:</span>
                  {RULE_METHODS.map((m) => {
                    const active = m === 'ANY' ? (!r.methods.length || r.methods.includes('ANY')) : (r.methods.includes(m) && !r.methods.includes('ANY'));
                    return (
                      <button
                        key={m}
                        className="chip"
                        onClick={() => toggleMethod(r, m)}
                        style={{ cursor: 'pointer', padding: '3px 8px', fontSize: 10.5, color: active ? 'var(--accent)' : 'var(--muted)', borderColor: active ? 'color-mix(in srgb, var(--accent) 45%, transparent)' : undefined }}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>

                {r.action === 'redirect' && (
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldStyle()}>URL Tujuan (mendukung $1/$2 untuk regex & wildcard)</span>
                    <input className="input" value={r.replacement || ''} onChange={(e) => updateRule(r.id, { replacement: e.target.value })} placeholder="https://target.example/path" style={{ fontFamily: 'var(--mono)', fontSize: 12 }} />
                  </label>
                )}

                {r.action === 'rewrite-header' && (
                  <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))' }}>
                    <label style={{ display: 'grid', gap: 5 }}>
                      <span style={fieldStyle()}>Nama Header</span>
                      <input className="input" value={r.headerName || ''} onChange={(e) => updateRule(r.id, { headerName: e.target.value })} placeholder="Authorization / X-Debug" style={{ fontFamily: 'var(--mono)', fontSize: 12 }} />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                      <span style={fieldStyle()}>Nilai Header (kosong = hapus header)</span>
                      <input className="input" value={r.headerValue || ''} onChange={(e) => updateRule(r.id, { headerValue: e.target.value })} placeholder="Bearer {{token}}" style={{ fontFamily: 'var(--mono)', fontSize: 12 }} />
                    </label>
                  </div>
                )}

                {r.action === 'rewrite-body' && (
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldStyle()}>Teks Pengganti (regex memakai flag gi; jika bukan regex, semua kemunculan pola diganti)</span>
                    <textarea className="input" value={r.replacement || ''} onChange={(e) => updateRule(r.id, { replacement: e.target.value })} placeholder="replacement" style={{ minHeight: 60, fontFamily: 'var(--mono)', fontSize: 12 }} />
                  </label>
                )}

                {r.action === 'mock' && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <label style={{ display: 'grid', gap: 5, maxWidth: 150 }}>
                      <span style={fieldStyle()}>Status Code</span>
                      <input className="input" type="number" min={100} max={599} value={r.statusCode ?? 200} onChange={(e) => updateRule(r.id, { statusCode: Number(e.target.value || 200) })} />
                    </label>
                    <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
                      <label style={{ display: 'grid', gap: 5 }}>
                        <span style={fieldStyle()}>Response Headers (JSON)</span>
                        <textarea
                          className="input"
                          value={r.responseHeaders || ''}
                          onChange={(e) => updateRule(r.id, { responseHeaders: e.target.value })}
                          placeholder={'{\n  "Content-Type": "application/json"\n}'}
                          style={{ minHeight: 74, fontFamily: 'var(--mono)', fontSize: 11.5 }}
                        />
                      </label>
                      <label style={{ display: 'grid', gap: 5 }}>
                        <span style={fieldStyle()}>Response Body</span>
                        <textarea
                          className="input"
                          value={r.responseBody || ''}
                          onChange={(e) => updateRule(r.id, { responseBody: e.target.value })}
                          placeholder='{"ok": true}'
                          style={{ minHeight: 74, fontFamily: 'var(--mono)', fontSize: 11.5 }}
                        />
                      </label>
                    </div>
                  </div>
                )}

                {r.action === 'delay' && (
                  <label style={{ display: 'grid', gap: 5, maxWidth: 180 }}>
                    <span style={fieldStyle()}>Delay (ms)</span>
                    <input className="input" type="number" min={0} step={100} value={r.delayMs ?? 0} onChange={(e) => updateRule(r.id, { delayMs: Number(e.target.value || 0) })} />
                  </label>
                )}

                {r.action === 'script' && (
                  <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'end' }}>
                    <label style={{ display: 'grid', gap: 5 }}>
                      <span style={fieldStyle()}>Script ({activeScript ? `aktif: ${activeScript.name}` : scripts.length ? 'belum dipilih' : 'belum ada script'})</span>
                      <CustomSelect
                        value={r.scriptId || ''}
                        onChange={(v) => updateRule(r.id, { scriptId: v })}
                        placeholder={scripts.length ? 'Pilih script...' : 'Belum ada script'}
                        options={scripts.map((s) => ({ value: s.id, label: `${s.name}${s.enabled ? '' : ' (nonaktif)'}` }))}
                      />
                    </label>
                    <button className="btn-ghost" onClick={onOpenScripts} style={{ padding: '8px 10px', fontSize: 11.5 }}>Kelola Script</button>
                  </div>
                )}

                <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'minmax(0, 1fr)' }}>
                  <input
                    className="input"
                    value={r.note || ''}
                    onChange={(e) => updateRule(r.id, { note: e.target.value })}
                    placeholder="Catatan rule (opsional)"
                    style={{ fontSize: 11.5 }}
                  />
                </div>

                {issues.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', fontSize: 11.5, color: 'var(--warn)' }}>
                    <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{issues.join(' ')}</span>
                  </div>
                )}
                <div style={{ fontSize: 10.5, color: 'var(--muted2)', fontFamily: 'var(--mono)' }}>{ruleSummary(r)}</div>
              </div>
            );
          })}
          <InfoNote>Rule dievaluasi berurutan dari atas ke bawah. Rule <b>Block</b> atau <b>Mock</b> menghentikan evaluasi. gunakan tombol panah untuk mengatur prioritas. Eksekusi intercept traffic nyata tetap membutuhkan engine proxy native; manager ini menjalankan simulasi/rewrite yang sama secara lokal.</InfoNote>
        </div>
      </SectionCard>

      <SectionCard
        title="Rule Tester / Simulasi"
        icon={<Play size={16} color="var(--accent)" />}
        right={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn-ghost" onClick={() => { setTestReq({ ...req }); setTestResult(null); }} style={{ padding: '7px 10px', fontSize: 11.5 }}>Muat dari Composer</button>
            <button className="btn-primary" onClick={simulate} style={{ padding: '7px 10px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Play size={13} /> Simulasikan</button>
          </div>
        }
      >
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: '130px minmax(0, 1fr)' }}>
            <CustomSelect value={testReq.method} onChange={(v) => setTestReq((r) => ({ ...r, method: v }))} options={['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => ({ value: m, label: m }))} />
            <input className="input" value={testReq.url} onChange={(e) => setTestReq((r) => ({ ...r, url: e.target.value }))} placeholder="https://api.example.com/v1/item?id=1" style={{ fontFamily: 'var(--mono)', fontSize: 12 }} />
          </div>
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={fieldStyle()}>Headers (JSON)</span>
              <textarea className="input" value={testReq.headers} onChange={(e) => setTestReq((r) => ({ ...r, headers: e.target.value }))} style={{ minHeight: 70, fontFamily: 'var(--mono)', fontSize: 11.5 }} />
            </label>
            <label style={{ display: 'grid', gap: 5 }}>
              <span style={fieldStyle()}>Body</span>
              <textarea className="input" value={testReq.body} onChange={(e) => setTestReq((r) => ({ ...r, body: e.target.value }))} placeholder="(kosong)" style={{ minHeight: 70, fontFamily: 'var(--mono)', fontSize: 11.5 }} />
            </label>
          </div>
          {testMissing.length > 0 && (
            <div style={{ fontSize: 11.5, color: 'var(--warn)' }}>Variabel env belum terdefinisi: {testMissing.map((v) => `{{${v}}}`).join(', ')}</div>
          )}

          {testResult && (
            <div className="card-soft" style={{ padding: 12, display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <Chip tone={testResult.blocked ? 'var(--bad)' : testResult.matched.length ? 'var(--good)' : 'var(--muted)'}>
                  {testResult.blocked ? 'BLOCKED' : testResult.matched.length ? `${testResult.matched.length} rule cocok` : 'Tidak ada rule cocok'}
                </Chip>
                {testResult.mock && <Chip tone="var(--accent)">Mock {testResult.mock.statusCode}</Chip>}
                {testResult.delayMs > 0 && <Chip tone="var(--warn)">Delay +{testResult.delayMs} ms</Chip>}
                <div style={{ flex: 1 }} />
                <button className="btn-ghost" onClick={copyTestOutput} style={{ padding: '6px 9px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}><Copy size={13} /> Copy Hasil</button>
                <button className="btn-primary" onClick={applyResult} disabled={testResult.blocked && !testResult.mock} style={{ padding: '6px 10px', fontSize: 11.5 }}>Terapkan ke Composer</button>
              </div>

              {testResult.matched.length > 0 && (
                <div style={{ display: 'grid', gap: 5 }}>
                  {testResult.matched.map((m: ProxyMatchedRule, i) => (
                    <div key={`${m.ruleId}-${i}`} style={{ fontSize: 11.5, color: 'var(--muted)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ color: actionTone(m.action), fontWeight: 700 }}>{m.action}</span>
                      <span style={{ color: 'var(--text)', fontWeight: 700 }}>{m.name}</span>
                      <span style={{ fontFamily: 'var(--mono)' }}>{m.detail}</span>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))' }}>
                <label style={{ display: 'grid', gap: 5 }}>
                  <span style={fieldStyle()}>Request Hasil</span>
                  <textarea className="input" readOnly value={JSON.stringify(testResult.request, null, 2)} style={{ minHeight: 130, fontFamily: 'var(--mono)', fontSize: 11.5 }} />
                </label>
                {testResult.mock ? (
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldStyle()}>Mock Response ({testResult.mock.statusCode})</span>
                    <textarea
                      className="input"
                      readOnly
                      value={`Headers:\n${testResult.mock.headers || '(kosong)'}\n\nBody:\n${testResult.mock.body}`}
                      style={{ minHeight: 130, fontFamily: 'var(--mono)', fontSize: 11.5 }}
                    />
                  </label>
                ) : (
                  <label style={{ display: 'grid', gap: 5 }}>
                    <span style={fieldStyle()}>Catatan</span>
                    <div className="card-soft" style={{ padding: 10, fontSize: 11.5, color: 'var(--muted)', minHeight: 130, maxHeight: 220, overflow: 'auto', display: 'grid', gap: 4, alignContent: 'start' }}>
                      {testResult.notes.length === 0 ? <span>(tidak ada catatan tambahan)</span> : testResult.notes.map((n, i) => <div key={i}>{n}</div>)}
                    </div>
                  </label>
                )}
              </div>

              <div className="card-soft" style={{ padding: 10, maxHeight: 180, overflow: 'auto', fontFamily: 'var(--mono)', fontSize: 11, lineHeight: 1.65 }}>
                {testResult.logs.length === 0 ? <span style={{ color: 'var(--muted)' }}>Log simulasi kosong.</span> : testResult.logs.map((l, i) => <div key={i} style={{ whiteSpace: 'pre-wrap', color: 'var(--text)' }}>{l}</div>)}
              </div>
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
