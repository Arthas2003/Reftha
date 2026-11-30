export interface FontOption {
  name: string;
  family: string;
  isCustom?: boolean;
}

export const DEFAULT_FONTS: FontOption[] = [
  { name: 'Calibri (Body)', family: 'Calibri, "Segoe UI", sans-serif' },
  { name: 'Arial', family: 'Arial, Helvetica, sans-serif' },
  { name: 'Inter', family: 'Inter, sans-serif' },
  { name: 'Roboto', family: 'Roboto, sans-serif' },
  { name: 'Segoe UI', family: '"Segoe UI", Tahoma, sans-serif' },
  { name: 'Georgia', family: 'Georgia, serif' },
  { name: 'Times New Roman', family: '"Times New Roman", Times, serif' },
  { name: 'Playfair Display', family: '"Playfair Display", Georgia, serif' },
  { name: 'Courier New', family: '"Courier New", Courier, monospace' },
  { name: 'Caveat (Handwriting)', family: 'Caveat, cursive, sans-serif' },
  { name: 'Impact', family: 'Impact, Haettenschweiler, sans-serif' },
  { name: 'Trebuchet MS', family: '"Trebuchet MS", sans-serif' },
  { name: 'Montserrat', family: 'Montserrat, sans-serif' },
  { name: 'Verdana', family: 'Verdana, sans-serif' },
  { name: 'Tahoma', family: 'Tahoma, sans-serif' },
  { name: 'Comic Sans MS', family: '"Comic Sans MS", cursive, sans-serif' }
];

let inMemorySystemFonts: string[] | null = null;
let fontFetchPromise: Promise<string[]> | null = null;

export async function fetchSystemFonts(): Promise<string[]> {
  if (inMemorySystemFonts && inMemorySystemFonts.length > 0) {
    return inMemorySystemFonts;
  }

  if (fontFetchPromise) {
    return fontFetchPromise;
  }

  fontFetchPromise = (async () => {
    // 1. Check Electron native API via preload
    try {
      const electronAPI = (window as unknown as { electronAPI?: { getSystemFonts?: () => Promise<string[]> } }).electronAPI;
      if (electronAPI && typeof electronAPI.getSystemFonts === 'function') {
        const fonts = await electronAPI.getSystemFonts();
        if (Array.isArray(fonts) && fonts.length > 0) {
          inMemorySystemFonts = fonts;
          return fonts;
        }
      }
    } catch (err) {
      console.warn('Electron font API not available:', err);
    }

    // 2. Check Web Local Font Access API if available
    try {
      if ('queryLocalFonts' in window && typeof (window as unknown as { queryLocalFonts?: () => Promise<Array<{ family: string }>> }).queryLocalFonts === 'function') {
        const fontData = await (window as unknown as { queryLocalFonts: () => Promise<Array<{ family: string }>> }).queryLocalFonts();
        const names = Array.from(new Set(fontData.map((f) => f.family))).sort((a, b) => a.localeCompare(b));
        if (names.length > 0) {
          inMemorySystemFonts = names;
          return names;
        }
      }
    } catch {
      // Permission prompt declined or not supported
    }

    // 3. Fallback to default fonts
    const fallback = DEFAULT_FONTS.map((f) => f.name);
    inMemorySystemFonts = fallback;
    return fallback;
  })();

  return fontFetchPromise;
}
