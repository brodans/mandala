import React from 'react';
import { cn } from '../lib/format';

export function SectionCard({ title, icon, children, right }: { title: string; icon?: React.ReactNode; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="card" style={{ padding: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
        <div className="section-title" style={{ margin: 0 }}>{icon}{title}</div>
        {right}
      </div>
      {children}
    </div>
  );
}

export function Metric({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: string }) {
  return (
    <div className="metric">
      <div className="label">{label}</div>
      <div className="value" style={tone ? { color: tone } : undefined}>{value}</div>
      {sub ? <div className="sub">{sub}</div> : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={cn('toggle', checked && 'on')}
      onClick={() => !disabled && onChange(!checked)}
      style={{ opacity: disabled ? 0.5 : 1 }}
    />
  );
}

export function Chip({ children, tone, style }: { children: React.ReactNode; tone?: string; style?: React.CSSProperties }) {
  return (
    <span
      className="chip"
      style={{
        color: tone,
        borderColor: tone ? `color-mix(in srgb, ${tone} 40%, transparent)` : undefined,
        background: tone ? `color-mix(in srgb, ${tone} 12%, transparent)` : undefined,
        ...style,
      }}
    >
      {children}
    </span>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  return (
    <div className="progress-track">
      <div
        className="progress-fill"
        style={{
          width: `${Math.max(0, Math.min(100, value))}%`,
          background: color || 'var(--accent)',
        }}
      />
    </div>
  );
}

export function EmptyState({ text, icon }: { text: string; icon?: React.ReactNode }) {
  return (
    <div style={{ padding: 28, textAlign: 'center', color: 'var(--muted)', fontSize: 13, display:'grid', justifyItems:'center', gap: 10 }}>
      {icon ? <div style={{ width: 42, height: 42, borderRadius: 14, display:'flex', alignItems:'center', justifyContent:'center', background:'var(--surface2)', color:'var(--muted2)' }}>{icon}</div> : null}
      <div style={{ lineHeight: 1.6 }}>{text}</div>
    </div>
  );
}

export function InfoNote({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        marginTop: 14,
        padding: 14,
        borderRadius: 14,
        background: 'var(--note-bg)',
        border: '1px solid var(--note-border)',
        color: 'var(--muted)',
        fontSize: 12,
        lineHeight: 1.65,
      }}
    >
      {children}
    </div>
  );
}

export function WarnNote({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        marginTop: 14,
        padding: 12,
        borderRadius: 14,
        background: 'var(--warn-bg)',
        border: '1px solid var(--warn-border)',
        color: 'var(--warn-text)',
        fontSize: 12,
        lineHeight: 1.65,
      }}
    >
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, icon, right }: { title: string; subtitle?: string; icon?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap: 12, flexWrap:'wrap' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display:'flex', alignItems:'center', gap: 10 }}>
          {icon ? <div style={{ width: 38, height: 38, borderRadius: 12, display:'flex', alignItems:'center', justifyContent:'center', background:'color-mix(in srgb, var(--accent) 12%, transparent)', color:'var(--accent)', flexShrink:0 }}>{icon}</div> : null}
          <h2 style={{ margin: 0, fontSize: 21, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2 }}>{title}</h2>
        </div>
        {subtitle ? <p style={{ margin: icon ? '8px 0 0 48px' : '6px 0 0', fontSize: 13, color: 'var(--muted)', lineHeight: 1.6, maxWidth: 760 }}>{subtitle}</p> : null}
      </div>
      {right ? <div style={{ display:'flex', alignItems:'center', gap: 8, flexWrap:'wrap' }}>{right}</div> : null}
    </div>
  );
}

export function Row({ label, value, mono, valueColor }: { label: string; value: React.ReactNode; mono?: boolean; valueColor?: string }) {
  return (
    <div className="row-divider">
      <span style={{ color: 'var(--muted)', fontSize: 13, fontWeight: 600 }}>{label}</span>
      <span
        style={{
          color: valueColor || 'var(--text)',
          fontSize: 13,
          fontWeight: 700,
          textAlign: 'right',
          fontFamily: mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : undefined,
          wordBreak: 'break-word',
        }}
      >
        {value}
      </span>
    </div>
  );
}
