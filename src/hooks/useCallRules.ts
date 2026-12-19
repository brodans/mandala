import { useEffect, useState } from 'react';
import { store } from '../lib/storage';
import { uid } from '../lib/format';

export interface CallRule {
  id: string;
  pattern: string;
  type: 'allow' | 'block';
  note: string;
  createdAt: number;
}

const RULES_KEY = 'call_custom_rules_v1';

export function useCallRules() {
  const [rules, setRules] = useState<CallRule[]>(() => store.get(RULES_KEY, []));

  useEffect(() => { store.set(RULES_KEY, rules); }, [rules]);

  const addRule = (pattern: string, type: 'allow' | 'block', note = '') => {
    const clean = pattern.trim();
    if (!clean) return false;
    setRules((prev) => [{ id: uid(), pattern: clean, type, note: note.trim(), createdAt: Date.now() }, ...prev]);
    return true;
  };

  const removeRule = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const testNumber = (phone: string): { matched: CallRule | null; action: 'allow' | 'block' | 'default' } => {
    const norm = phone.replace(/[\s\-()]/g, '');
    for (const r of rules) {
      const p = r.pattern.replace(/[\s\-()]/g, '');
      if (!p) continue;
      if (p.endsWith('*') && norm.startsWith(p.slice(0, -1))) return { matched: r, action: r.type };
      if (norm === p || norm.includes(p)) return { matched: r, action: r.type };
    }
    return { matched: null, action: 'default' };
  };

  const exportRules = () => JSON.stringify({ exportedAt: new Date().toISOString(), rules }, null, 2);

  const importRules = (raw: string): number => {
    const parsed = JSON.parse(raw);
    const list: CallRule[] = Array.isArray(parsed?.rules) ? parsed.rules : [];
    const valid = list.filter((x) => x && typeof x.pattern === 'string' && (x.type === 'allow' || x.type === 'block'));
    setRules((prev) => [...valid, ...prev].slice(0, 200));
    return valid.length;
  };

  return { rules, addRule, removeRule, testNumber, exportRules, importRules };
}
