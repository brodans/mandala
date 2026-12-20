import { lazy, Suspense, useEffect, useState } from 'react';
import type { TabId } from './types';
import { useTheme } from './hooks/useTheme';
import { useSignalMonitor } from './hooks/useSignalMonitor';
import { getPendingTab } from './lib/bridge';
import Splash from './components/Splash';
import TopBar from './components/TopBar';
import TabBar from './components/TabBar';
import DetailDialog from './components/DetailDialog';
import SettingsDialog from './components/SettingsDialog';
import ToastContainer from './components/ToastContainer';
import UiDialogHost from './components/UiDialogHost';
import CommandPalette from './components/CommandPalette';

const DashboardTab = lazy(() => import('./pages/DashboardTab'));
const ForceTab = lazy(() => import('./pages/ForceTab'));
const CallScreenTab = lazy(() => import('./pages/CallScreenTab'));
const RedialerTab = lazy(() => import('./pages/RedialerTab'));
const SpeedTestTab = lazy(() => import('./pages/SpeedTestTab'));
const FirewallTab = lazy(() => import('./pages/FirewallTab'));
const DeviceTab = lazy(() => import('./pages/DeviceTab'));
const VpnTab = lazy(() => import('./pages/VpnTab'));
const LocationTab = lazy(() => import('./pages/LocationTab'));
const CameraTab = lazy(() => import('./pages/CameraTab'));
const LogsTab = lazy(() => import('./pages/LogsTab'));
const MandalaSendTab = lazy(() => import('./pages/SendTab'));

const INDEX_TO_TAB: TabId[] = ['signal', 'force', 'call', 'redial', 'speed', 'firewall', 'device', 'logs', 'vpn', 'location', 'camera', 'send'];

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [tab, setTab] = useState<TabId>('signal');
  const { amoled, toggle } = useTheme();
  const [showDetail, setShowDetail] = useState(false);
  const [detailSection, setDetailSection] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const { signal } = useSignalMonitor(tab === 'signal');

  // Support Android home screen widget deep-links (tab_to_open)
  useEffect(() => {
    const sendCode = new URLSearchParams(window.location.search).get('mandalaSend');
    const pending = getPendingTab();
    if (sendCode) {
      setTab('send');
    } else if (pending >= 0 && INDEX_TO_TAB[pending]) {
      setTab(INDEX_TO_TAB[pending]);
    }
    const onOpenTab = (e: Event) => {
      const idx = (e as CustomEvent<number>).detail;
      if (typeof idx === 'number' && INDEX_TO_TAB[idx]) {
        setTab(INDEX_TO_TAB[idx]);
      }
    };
    window.addEventListener('mandala-open-tab', onOpenTab);
    return () => window.removeEventListener('mandala-open-tab', onOpenTab);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearch((v) => !v);
      } else if (e.key === '/' && !typing && !showSearch) {
        e.preventDefault();
        setShowSearch(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSearch]);

  const openDetail = (section = 0) => {
    setDetailSection(section);
    setShowDetail(true);
  };

  if (showSplash) return <Splash onDone={() => setShowSplash(false)} />;

  return (
    <div className="app-shell">
      <TopBar
        amoled={amoled}
        onToggleTheme={toggle}
        onOpenDetail={() => openDetail(0)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenSearch={() => setShowSearch(true)}
      />

      <main style={{ flex: 1 }}>
        <div className="page-wrap">
          <Suspense fallback={<div role="status" className="muted">Memuat menu...</div>}>
            {tab === 'signal' && <DashboardTab signal={signal} onNavigate={setTab} onInfoClick={openDetail} />}
            {tab === 'force' && <ForceTab onInfoClick={() => openDetail(1)} />}
            {tab === 'call' && <CallScreenTab />}
            {tab === 'redial' && <RedialerTab />}
            {tab === 'speed' && <SpeedTestTab />}
            {tab === 'vpn' && <VpnTab />}
            {tab === 'location' && <LocationTab />}
            {tab === 'camera' && <CameraTab />}
            {tab === 'firewall' && <FirewallTab onInfoClick={() => openDetail(2)} />}
            {tab === 'device' && <DeviceTab />}
            {tab === 'logs' && <LogsTab />}
            {tab === 'send' && <MandalaSendTab />}
          </Suspense>
        </div>
      </main>

      <TabBar active={tab} onChange={setTab} />
      <ToastContainer />
      <UiDialogHost />

      {showDetail && <DetailDialog initialSection={detailSection} onClose={() => setShowDetail(false)} />}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} />}
      <CommandPalette
        open={showSearch}
        onClose={() => setShowSearch(false)}
        onSelectTab={setTab}
        onOpenSettings={() => setShowSettings(true)}
        amoled={amoled}
        onToggleTheme={toggle}
      />
    </div>
  );
}
