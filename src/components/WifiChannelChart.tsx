import { useMemo } from 'react';
import { Sparkles, Wifi } from 'lucide-react';
import type { WifiNetwork } from '../types';
import { analyzeWifiChannelScores, getWifiSecurityGrade } from '../data/wifiChannels';
import { Chip, ProgressBar, SectionCard } from './ui';

export default function WifiChannelChart({ networks }: { networks: WifiNetwork[] }) {
  const analysis = useMemo(() => analyzeWifiChannelScores(networks), [networks]);
  const securitySummary = useMemo(() => {
    let wpa3 = 0; let wpa2 = 0; let open = 0;
    for (const n of networks) {
      const g = getWifiSecurityGrade(n.security);
      if (g.score >= 100) wpa3++;
      else if (g.score >= 80) wpa2++;
      else if (g.score <= 15) open++;
    }
    return { wpa3, wpa2, open };
  }, [networks]);

  if (!networks.length) return null;

  return (
    <SectionCard
      title="Rekomendasi Channel & Keamanan Wi-Fi"
      icon={<Sparkles size={16} color="var(--accent)" />}
      right={<Chip tone="var(--good)">{networks.length} AP</Chip>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10, marginBottom: 14 }}>
        <div className="signal-hero-card" style={{ padding: 14 }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.5 }}>CHANNEL TERBAIK 2.4 GHz</div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
            <span style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)' }}>CH {analysis.best24.channel}</span>
            <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--good)' }}>Skor {analysis.best24.score}/100</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>{analysis.best24.reason}</div>
        </div>

        <div className="signal-hero-card" style={{ padding: 14 }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', letterSpacing: 0.5 }}>CHANNEL TERBAIK 5 GHz</div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
            <span style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)' }}>CH {analysis.best5.channel}</span>
            <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--good)' }}>Skor {analysis.best5.score}/100</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>{analysis.best5.reason}</div>
        </div>
      </div>

      {/* 2.4 GHz congestion bars */}
      <div className="card-soft" style={{ padding: 14, marginBottom: 12 }}>
        <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Wifi size={14} color="var(--accent)" /> Kualitas Kanal Non-Overlapping 2.4 GHz
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {analysis.scores24.map((s) => (
            <div key={s.channel}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ fontWeight: 800 }}>Channel {s.channel} <span style={{ color: 'var(--muted)', fontWeight: 600 }}>({s.overlappingAps} AP overlap)</span></span>
                <span style={{ fontWeight: 800, color: s.score >= 70 ? 'var(--good)' : s.score >= 40 ? 'var(--warn)' : 'var(--bad)' }}>{s.score}%</span>
              </div>
              <ProgressBar value={s.score} color={s.score >= 70 ? 'var(--good)' : s.score >= 40 ? 'var(--warn)' : 'var(--bad)'} />
            </div>
          ))}
        </div>
      </div>

      {/* 5 GHz scores */}
      <div className="card-soft" style={{ padding: 14, marginBottom: 12 }}>
        <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text)', marginBottom: 10 }}>Skor Kebersihan Kanal 5 GHz (Non-DFS)</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: 8 }}>
          {analysis.scores5.map((s) => (
            <div key={s.channel} style={{ padding: 8, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
              <div style={{ fontSize: 12, fontWeight: 900 }}>CH {s.channel}</div>
              <div style={{ fontSize: 14, fontWeight: 900, color: s.score >= 75 ? 'var(--good)' : s.score >= 45 ? 'var(--warn)' : 'var(--bad)', marginTop: 2 }}>
                {s.score}%
              </div>
              <div style={{ fontSize: 10, color: 'var(--muted2)' }}>{s.overlappingAps} AP</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Chip tone="var(--good)">WPA3: {securitySummary.wpa3}</Chip>
        <Chip tone="#84cc16">WPA2: {securitySummary.wpa2}</Chip>
        <Chip tone={securitySummary.open > 0 ? 'var(--bad)' : 'var(--muted)'}>Terbuka / Rentan: {securitySummary.open}</Chip>
      </div>
    </SectionCard>
  );
}
