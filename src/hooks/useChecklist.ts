import { useEffect, useState } from 'react';
import { store } from '../lib/storage';
import { SECURITY_CHECKLIST } from '../data/securityChecklist';

const KEY = 'security_checklist_v1';

export function useChecklist() {
  const [checked, setChecked] = useState<string[]>(() => store.get(KEY, []));

  useEffect(() => { store.set(KEY, checked); }, [checked]);

  const toggle = (id: string) => {
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const reset = () => setChecked([]);

  const score = SECURITY_CHECKLIST.reduce(
    (sum, item) => sum + (checked.includes(item.id) ? item.weight : 0),
    0
  );
  const maxScore = SECURITY_CHECKLIST.reduce((sum, item) => sum + item.weight, 0);
  const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

  return { checked, toggle, reset, score, maxScore, percent };
}
