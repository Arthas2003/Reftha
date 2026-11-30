export type CardType = 'youtube' | 'image' | 'note' | 'color' | 'text';
export type CanvasTool = 'select' | 'hand' | 'text';

export type BentoShape = 'auto' | '1x1' | '2x1' | '1x2' | '2x2' | 'custom';
export type CardAccentColor = 'default' | 'volt' | 'green' | 'blue' | 'pink' | 'purple';
export type BoxStyleMode = 'solid' | 'glass';

export type AestheticMode = 'liquid-glass' | 'solid-matte';
export type LiquidGlassPresetId = 'apple-liquid' | 'crystal-clear' | 'hyper-lens' | 'deep-frost' | 'custom';

/**
 * Global App Aesthetic Configuration inspired by dashersw/liquid-glass-js (window.glassControls)
 */
export interface LiquidGlassSettings {
  mode: AestheticMode;
  preset: LiquidGlassPresetId;
  edgeIntensity: number;  // 0 - 0.10: Refraction strength at shape edges
  rimIntensity: number;   // 0 - 0.20: Specular Fresnel rim & 3D cushion bevel intensity
  baseIntensity: number;  // 0 - 0.05: Center lens distortion strength
  edgeDistance: number;   // 0.05 - 0.50: Falloff curve width for edge refraction
  rimDistance: number;    // 0.10 - 2.00: Falloff curve for rim lighting
  cornerBoost: number;    // 0 - 0.10: Corner refraction & specular boost
  rippleEffect: number;   // 0 - 0.50: Surface liquid ripple texture simulation
  blurRadius: number;     // 1 - 24: Adaptive Gaussian blur radius (px)
  tintOpacity: number;    // 0 - 1.0: Global surface tint & gradient strength
}

export interface BaseCard {
  id: string;
  type: CardType;
  x: number;
  y: number;
  width: number;
  height?: number; // Bento height support
  bentoShape?: BentoShape;
  accentColor?: CardAccentColor;
  boxStyleMode?: BoxStyleMode;
  glassOpacity?: number; // 0 to 100
  customColor?: string; // custom hex color e.g. '#0070f3'
  groupId?: string; // Group identifier for grouped boxes
  locked?: boolean; // Whether the box/group is locked from moving/resizing
  title: string;
  tags: string[];
  createdAt: number;
}

export interface YouTubeCardData extends BaseCard {
  type: 'youtube';
  youtubeUrl: string;
  videoId: string;
  timestamp: number; // in seconds
  rawEmbedHtml?: string; // full raw iframe embed snippet if pasted
  customThumbnail?: string; // exact frame capture at timestamp
  channelName: string;
  aspectRatio?: number;
  shotType?: string; // e.g. 'Macro B-roll', 'Top-down', 'Push-in'
  cameraMovement?: string; // e.g. 'Slow Dolly', 'Orbit', 'Static'
  lightingMood?: string; // e.g. 'Moody Neon', 'Clean High-key'
  notes?: string;
}

export interface ImageCardData extends BaseCard {
  type: 'image';
  imageUrl: string;
  palette: string[]; // hex colors extracted
  aspectRatio?: number;
  sourceUrl?: string;
  author?: string;
  notes?: string;
}

export interface NoteCardData extends BaseCard {
  type: 'note';
  content: string;
  colorTheme: 'zinc' | 'amber' | 'blue' | 'purple' | 'emerald';
}

export interface ColorCardData extends BaseCard {
  type: 'color';
  hexColors: string[];
  description?: string;
}

export interface TextCardData extends BaseCard {
  type: 'text';
  text: string;
  fontFamily?: string; // e.g. 'Calibri', 'Arial', 'Georgia', etc.
  fontSize?: number; // e.g. 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 36, 48, 72
  isBold?: boolean;
  isItalic?: boolean;
  isUnderline?: boolean;
  isStrikethrough?: boolean;
  textAlign?: 'left' | 'center' | 'right';
  transparentBg?: boolean;
}

export type CanvasCard =
  | YouTubeCardData
  | ImageCardData
  | NoteCardData
  | ColorCardData
  | TextCardData;

export interface Board {
  id: string;
  name: string;
  description?: string;
  cards: CanvasCard[];
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
}

export interface LinkPreviewResult {
  imageUrl: string;
  title: string;
  author: string;
  sourceUrl: string;
}

export interface YouTubeStoryboardFrame {
  sheetDataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  cols: number;
  rows: number;
  col: number;
  row: number;
  timestamp: number;
  title: string;
  author: string;
}

declare global {
  interface Window {
    electronAPI?: {
      isElectron?: boolean;
      platform?: string;
      getSystemFonts?: () => Promise<string[]>;
      fetchLinkPreview?: (url: string) => Promise<LinkPreviewResult | null>;
      fetchYouTubeFrame?: (videoId: string, timestamp: number) => Promise<YouTubeStoryboardFrame | null>;
    };
  }
}
