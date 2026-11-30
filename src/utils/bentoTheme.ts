import type { CardAccentColor, BoxStyleMode, LiquidGlassSettings } from '../types';
import type React from 'react';
import { DEFAULT_LIQUID_GLASS_SETTINGS } from './liquidGlass';

export interface BentoThemeConfig {
  container: string;
  header: string;
  title: string;
  subtext: string;
  badge: string;
  isLight: boolean;
  isGlass: boolean;
  baseHex: string;
  opacity: number;
  style: React.CSSProperties;
  headerStyle: React.CSSProperties;
}

export const ACCENT_COLOR_MAP: Record<CardAccentColor, string> = {
  default: '#8b5cf6', // Liquid Violet
  volt: '#f97316',    // Sunset Orange / Amber
  green: '#06b6d4',   // Cyan Depth
  blue: '#3b82f6',    // Electric Blue
  pink: '#a855f7',    // Neon Purple
  purple: '#8b5cf6'   // Royal Violet
};

export const PRESET_PALETTE = [
  { hex: '#8b5cf6', name: 'Violet Glass (01)' },
  { hex: '#3b82f6', name: 'Electric Blue (02)' },
  { hex: '#06b6d4', name: 'Cyan Depth (03)' },
  { hex: '#a855f7', name: 'Neon Purple (04)' },
  { hex: '#f97316', name: 'Sunset Orange (05)' },
  { hex: '#fb923c', name: 'Amber Motion (06)' },
  { hex: '#ec4899', name: 'Rose Magenta' },
  { hex: '#10b981', name: 'Emerald Glass' },
  { hex: '#d4ff00', name: 'Volt Cyber' },
  { hex: '#ef4444', name: 'Crimson Glow' },
  { hex: '#e2e8f0', name: 'Crystal Frost' },
  { hex: '#18181b', name: 'Obsidian Dark' }
];

export function hexToRgba(hex: string, alpha: number): string {
  let clean = (hex || '#8b5cf6').replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  const safeR = Number.isNaN(r) ? 139 : r;
  const safeG = Number.isNaN(g) ? 92 : g;
  const safeB = Number.isNaN(b) ? 246 : b;
  const clampedAlpha = Math.min(Math.max(alpha, 0), 1);
  return `rgba(${safeR}, ${safeG}, ${safeB}, ${clampedAlpha.toFixed(3)})`;
}

export function isColorLight(hex: string): boolean {
  let clean = (hex || '#8b5cf6').replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  const r = parseInt(clean.substring(0, 2), 16) || 0;
  const g = parseInt(clean.substring(2, 4), 16) || 0;
  const b = parseInt(clean.substring(4, 6), 16) || 0;
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

export interface CardStyleProps {
  accentColor?: CardAccentColor;
  boxStyleMode?: BoxStyleMode;
  glassOpacity?: number; // 0 to 100
  customColor?: string;
  colorTheme?: string;
  globalSettings?: LiquidGlassSettings;
}

export function getCardTheme(props: CardStyleProps = {}): BentoThemeConfig {
  const {
    accentColor = 'default',
    glassOpacity = 65,
    customColor,
    colorTheme,
    globalSettings = DEFAULT_LIQUID_GLASS_SETTINGS
  } = props;

  let baseHex = '#8b5cf6';
  if (customColor) {
    baseHex = customColor;
  } else if (accentColor && ACCENT_COLOR_MAP[accentColor]) {
    baseHex = ACCENT_COLOR_MAP[accentColor];
  } else if (colorTheme === 'amber') {
    baseHex = '#f97316';
  } else if (colorTheme === 'blue') {
    baseHex = '#3b82f6';
  } else if (colorTheme === 'purple') {
    baseHex = '#a855f7';
  } else if (colorTheme === 'emerald') {
    baseHex = '#10b981';
  }

  // Global App Aesthetic Mode determines whether the app renders in Liquid Glass or Solid Matte
  const isGlobalGlass = globalSettings.mode === 'liquid-glass';
  const rawOpacity = glassOpacity !== undefined ? glassOpacity : 65;
  const cardTintWeight = Math.min(Math.max(rawOpacity / 100, 0.05), 1);
  const isLightSolid = isColorLight(baseHex);

  if (isGlobalGlass) {
    const { blurRadius, tintOpacity } = globalSettings;

    // Calm neutral frosted glass. The card color only shows as a faint flat wash,
    // never as a glow, so a board full of colored cards still reads quiet.
    const t = Math.min(1, tintOpacity * (0.55 + cardTintWeight * 0.75));
    const baseAlpha = Math.min(0.88, 0.5 + t * 0.4);
    const washAlpha = 0.025 + cardTintWeight * 0.045;
    const blur = Math.round(Math.max(12, blurRadius * 1.6));
    const filterChain = `blur(${blur}px) saturate(140%)`;

    const backgroundImage = [
      `linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.015) 100%)`,
      `linear-gradient(0deg, ${hexToRgba(baseHex, washAlpha)}, ${hexToRgba(baseHex, washAlpha)})`
    ].join(', ');

    const boxShadow = [
      'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
      '0 1px 2px rgba(0, 0, 0, 0.3)',
      '0 16px 36px -16px rgba(0, 0, 0, 0.65)'
    ].join(', ');

    return {
      container: 'text-white',
      header: '',
      title: 'text-neutral-50 font-semibold tracking-tight',
      subtext: 'text-neutral-300',
      badge: 'bg-white/[0.06] text-neutral-200 border border-white/10',
      isLight: false,
      isGlass: true,
      baseHex,
      opacity: rawOpacity,
      style: {
        backgroundImage,
        backgroundColor: `rgba(22, 22, 24, ${baseAlpha.toFixed(3)})`,
        borderColor: 'rgba(255, 255, 255, 0.09)',
        borderWidth: '1px',
        backdropFilter: filterChain,
        WebkitBackdropFilter: filterChain,
        boxShadow
      },
      headerStyle: {
        background: 'rgba(255, 255, 255, 0.025)',
        borderBottomColor: 'rgba(255, 255, 255, 0.07)'
      }
    };
  }

  // Solid Matte Studio Mode (Global Solid Aesthetic)
  return {
    container: 'shadow-2xl',
    header: '',
    title: isLightSolid ? 'text-neutral-950 font-bold' : 'text-neutral-50 font-semibold',
    subtext: isLightSolid ? 'text-neutral-800' : 'text-neutral-200',
    badge: isLightSolid
      ? 'bg-black/85 text-white border border-black/40 font-bold'
      : 'bg-black/35 text-white border border-white/20',
    isLight: isLightSolid,
    isGlass: false,
    baseHex,
    opacity: rawOpacity,
    style: {
      backgroundColor: baseHex,
      backgroundImage: 'none',
      borderColor: isLightSolid ? hexToRgba('#000000', 0.2) : hexToRgba('#ffffff', 0.22),
      borderWidth: '1.5px',
      boxShadow: `0 18px 40px -12px rgba(0, 0, 0, 0.7), inset 0 1px 0 0 ${
        isLightSolid ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.18)'
      }`
    },
    headerStyle: {
      backgroundColor: hexToRgba(isLightSolid ? '#000000' : '#000000', isLightSolid ? 0.06 : 0.22),
      borderBottomColor: hexToRgba(isLightSolid ? '#000000' : '#ffffff', 0.12)
    }
  };
}

export function getBentoTheme(accent: CardAccentColor = 'default'): BentoThemeConfig {
  return getCardTheme({ accentColor: accent });
}
