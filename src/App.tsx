import { useEffect, useState } from 'react';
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
import AppFooterNote from './components/AppFooterNote';
import UiDialogHost from './components/UiDialogHost';
import DashboardTab from './pages/DashboardTab';
import ForceTab from './pages/ForceTab';
import CallScreenTab from './pages/CallScreenTab';
import RedialerTab from './pages/RedialerTab';
import SpeedTestTab from './pages/SpeedTestTab';
import FirewallTab from './pages/FirewallTab';
import DeviceTab from './pages/DeviceTab';
import ToolsTab from './pages/ToolsTab';
import VpnTab from './pages/VpnTab';
import LocationTab from './pages/LocationTab';
import CameraTab from './pages/CameraTab';
import ProxyPinTab from './pages/ProxyPinTab';
import LogsTab from './pages/LogsTab';

const INDEX_TO_TAB: TabId[] = ['signal', 'force', 'call', 'redial', 'speed', 'firewall', 'device', 'tools', 'logs', 'vpn', 'location', 'camera', 'proxy'];

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [tab, setTab] = useState<TabId>('signal');
  const { amoled, toggle } = useTheme();
  const [showDetail, setShowDetail] = useState(false);
  const [detailSection, setDetailSection] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const { signal } = useSignalMonitor(tab === 'signal');

  // Support Android home screen widget deep-links (tab_to_open)
  useEffect(() => {
    const pending = getPendingTab();
    if (pending >= 0 && INDEX_TO_TAB[pending]) {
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
      />

      <main style={{ flex: 1 }}>
        <div className="page-wrap">
          {tab === 'signal' && <DashboardTab signal={signal} onNavigate={setTab} onInfoClick={openDetail} />}
          {tab === 'force' && <ForceTab onInfoClick={() => openDetail(1)} />}
          {tab === 'call' && <CallScreenTab />}
          {tab === 'redial' && <RedialerTab />}
          {tab === 'speed' && <SpeedTestTab />}
          {tab === 'vpn' && <VpnTab />}
          {tab === 'location' && <LocationTab />}
          {tab === 'camera' && <CameraTab />}
          {tab === 'proxy' && <ProxyPinTab />}
          {tab === 'firewall' && <FirewallTab onInfoClick={() => openDetail(2)} />}
          {tab === 'device' && <DeviceTab />}
          {tab === 'tools' && <ToolsTab />}
          {tab === 'logs' && <LogsTab />}
          <AppFooterNote />
        </div>
      </main>

      <TabBar active={tab} onChange={setTab} />
      <ToastContainer />
      <UiDialogHost />

      {showDetail && <DetailDialog initialSection={detailSection} onClose={() => setShowDetail(false)} />}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} />}
    </div>
  );
}
