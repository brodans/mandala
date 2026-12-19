import type { AppInfo } from '../types';

export interface FirewallProfile {
  id: string;
  name: string;
  description: string;
  matcher: (app: AppInfo) => { wifi: boolean; cell: boolean } | null;
}

const SOCIAL_KEYWORDS = ['instagram', 'facebook', 'tiktok', 'twitter', 'threads', 'snapchat', 'pinterest', 'katana', 'musically'];
const VIDEO_KEYWORDS = ['youtube', 'netflix', 'vidio', 'viu', 'disney', 'twitch', 'bilibili', 'prime'];
const CHAT_KEYWORDS = ['whatsapp', 'telegram', 'signal', 'line', 'discord', 'slack', 'teams'];
const GAME_KEYWORDS = ['mobilelegends', 'pubg', 'freefire', 'genshin', 'roblox', 'minecraft', 'supercell', 'moonton', 'garena'];

const matchAny = (app: AppInfo, keys: string[]) => {
  const hay = `${app.name} ${app.packageName}`.toLowerCase();
  return keys.some((k) => hay.includes(k));
};

export const FIREWALL_PROFILES: FirewallProfile[] = [
  {
    id: 'allow-all',
    name: 'Izinkan Semua',
    description: 'Buka kembali akses Wi-Fi & Seluler untuk semua aplikasi.',
    matcher: () => ({ wifi: false, cell: false }),
  },
  {
    id: 'block-social',
    name: 'Blokir Sosmed',
    description: 'Blokir aplikasi media sosial di Wi-Fi & Seluler.',
    matcher: (app) => (matchAny(app, SOCIAL_KEYWORDS) ? { wifi: true, cell: true } : null),
  },
  {
    id: 'saver-cell',
    name: 'Hemat Kuota',
    description: 'Blokir media sosial & streaming video hanya pada data Seluler.',
    matcher: (app) =>
      matchAny(app, [...SOCIAL_KEYWORDS, ...VIDEO_KEYWORDS]) ? { wifi: false, cell: true } : null,
  },
  {
    id: 'gaming-focus',
    name: 'Fokus Gaming',
    description: 'Blokir semua aplikasi kecuali game & chat penting pada Seluler.',
    matcher: (app) => {
      if (app.isSystem) return { wifi: false, cell: false };
      if (matchAny(app, [...GAME_KEYWORDS, ...CHAT_KEYWORDS])) return { wifi: false, cell: false };
      return { wifi: false, cell: true };
    },
  },
  {
    id: 'work-mode',
    name: 'Mode Kerja',
    description: 'Blokir game & media sosial, izinkan aplikasi produktivitas & chat.',
    matcher: (app) => (matchAny(app, [...SOCIAL_KEYWORDS, ...GAME_KEYWORDS]) ? { wifi: true, cell: true } : null),
  },
  {
    id: 'block-all-user',
    name: 'Blokir Semua User',
    description: 'Kunci seluruh aplikasi non-sistem dari internet.',
    matcher: (app) => (!app.isSystem ? { wifi: true, cell: true } : { wifi: false, cell: false }),
  },
];

export function applyFirewallProfile(apps: AppInfo[], profile: FirewallProfile): AppInfo[] {
  return apps.map((app) => {
    const res = profile.matcher(app);
    if (!res) return app;
    return { ...app, isBlockedWifi: res.wifi, isBlockedCellular: res.cell };
  });
}

export function exportFirewallRulesJson(apps: AppInfo[]): string {
  const wifi = apps.filter((a) => a.isBlockedWifi).map((a) => a.packageName);
  const cell = apps.filter((a) => a.isBlockedCellular).map((a) => a.packageName);
  return JSON.stringify({ exportedAt: new Date().toISOString(), version: 1, wifi, cell }, null, 2);
}

export function parseFirewallRulesJson(raw: string): { wifi: string[]; cell: string[] } {
  const parsed = JSON.parse(raw);
  const wifi = Array.isArray(parsed?.wifi) ? parsed.wifi.filter((x: unknown) => typeof x === 'string') : [];
  const cell = Array.isArray(parsed?.cell) ? parsed.cell.filter((x: unknown) => typeof x === 'string') : [];
  return { wifi, cell };
}
