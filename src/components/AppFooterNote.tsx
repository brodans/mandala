import { APP_META } from '../lib/appMeta';

export default function AppFooterNote() {
  return (
    <div style={{ padding: '12px 4px 4px', textAlign: 'center', color: 'var(--muted2)', fontSize: 11, lineHeight: 1.6 }}>
      {APP_META.name} v{APP_META.version} · {APP_META.stack}
    </div>
  );
}
