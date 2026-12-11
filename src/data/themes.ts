export interface DocTheme {
  id: string;
  name: string;
  primary: string;
  primaryLight: string;
  border: string;
  textAccent: string;
  badgeBg: string;
}

export const DOC_THEMES: DocTheme[] = [
  {
    id: 'classic-blue',
    name: '经典蓝',
    primary: '#1d4ed8',
    primaryLight: '#eff6ff',
    border: '#bfdbfe',
    textAccent: '#1e3a8a',
    badgeBg: '#dbeafe',
  },
  {
    id: 'slate-gray',
    name: '石板灰',
    primary: '#334155',
    primaryLight: '#f8fafc',
    border: '#cbd5e1',
    textAccent: '#0f172a',
    badgeBg: '#e2e8f0',
  },
  {
    id: 'teal-cyan',
    name: '青绿色',
    primary: '#0f766e',
    primaryLight: '#f0fdfa',
    border: '#99f6e4',
    textAccent: '#134e4a',
    badgeBg: '#ccfbf1',
  },
  {
    id: 'coral-red',
    name: '珊瑚红',
    primary: '#be123c',
    primaryLight: '#fff1f2',
    border: '#fecdd3',
    textAccent: '#881337',
    badgeBg: '#ffe4e6',
  },
  {
    id: 'emerald-green',
    name: '森林绿',
    primary: '#15803d',
    primaryLight: '#f0fdf4',
    border: '#bbf7d0',
    textAccent: '#14532d',
    badgeBg: '#dcfce7',
  },
  {
    id: 'minimal-gray',
    name: '简约灰',
    primary: '#52525b',
    primaryLight: '#fafafa',
    border: '#d4d4d8',
    textAccent: '#27272a',
    badgeBg: '#f4f4f5',
  },
  {
    id: 'royal-violet',
    name: '紫罗兰',
    primary: '#6d28d9',
    primaryLight: '#f5f3ff',
    border: '#ddd6fe',
    textAccent: '#4c1d95',
    badgeBg: '#ede9fe',
  },
  {
    id: 'obsidian-black',
    name: '深邃黑',
    primary: '#111827',
    primaryLight: '#f9fafb',
    border: '#9ca3af',
    textAccent: '#030712',
    badgeBg: '#e5e7eb',
  },
  {
    id: 'amber-gold',
    name: '商务金',
    primary: '#b45309',
    primaryLight: '#fffbeb',
    border: '#fde68a',
    textAccent: '#78350f',
    badgeBg: '#fef3c7',
  },
];

export function getDocTheme(id: string): DocTheme {
  return DOC_THEMES.find((t) => t.id === id) || DOC_THEMES[0];
}
