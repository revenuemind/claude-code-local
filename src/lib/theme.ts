export type Theme = 'light' | 'dark';
export const THEME_COOKIE = 'rm_theme';
export const THEME_BG: Record<Theme, string> = { light: '#f3f5f7', dark: '#090a0c' };
export const themeOf = (v?: string): Theme => (v === 'light' ? 'light' : 'dark');
