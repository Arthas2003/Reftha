import type { Board } from '../types';
import { parseYouTubeUrl } from './youtube';
import { resolveAllOverlaps } from './snapping';

const STORAGE_KEY = 'reftha_boards_data_v1';
const ACTIVE_BOARD_KEY = 'reftha_active_board_id';
const LIQUID_GLASS_MIGRATED_KEY = 'reftha_liquid_glass_v2_migrated';

export const INITIAL_BOARDS: Board[] = [
  {
    id: 'board-tech-broll',
    name: 'Smartphone B-Roll & Product Shoots (Bento Layout)',
    description: 'Referensi angle, lighting, dan pergerakan kamera untuk review gadget dengan tata letak Bento modern.',
    viewport: { x: 80, y: 80, zoom: 0.95 },
    cards: [
      {
        id: 'yt-1',
        type: 'youtube',
        x: 100,
        y: 80,
        width: 576,
        height: 380,
        bentoShape: '2x1',
        accentColor: 'purple',
        boxStyleMode: 'glass',
        glassOpacity: 65,
        customColor: '#8b5cf6',
        title: 'Cinematic Matte Phone Macro Push-In',
        youtubeUrl: 'https://www.youtube.com/watch?v=LXb3EKWsInQ&t=134s',
        videoId: 'LXb3EKWsInQ',
        timestamp: 134,
        customThumbnail: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?q=80&w=800&auto=format&fit=crop',
        channelName: 'Dave2D',
        shotType: 'Macro Texture Push-In',
        cameraMovement: 'Slow Motorized Slider',
        lightingMood: 'Dramatic Rim Light + Dark Backdrop',
        notes: 'Fokus ke finishing bodi belakang dan tekstur kamera bump. Pantulan cahaya tepi sangat tegas.',
        tags: ['Macro', 'Slider', 'Dave2D', 'Product B-Roll'],
        createdAt: Date.now() - 3600000 * 24
      },
      {
        id: 'img-1',
        type: 'image',
        x: 692,
        y: 80,
        width: 280,
        height: 380,
        bentoShape: '1x1',
        accentColor: 'blue',
        boxStyleMode: 'glass',
        glassOpacity: 65,
        customColor: '#3b82f6',
        title: 'Matte Titanium Texture & Bezel Lighting',
        imageUrl: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?q=80&w=1000&auto=format&fit=crop',
        palette: ['#0f172a', '#334155', '#64748b', '#94a3b8', '#38bdf8'],
        author: 'Unsplash Studio',
        notes: 'Gradasi bayangan di bezel layar sangat halus. Bagus untuk referensi poster thumbnail.',
        tags: ['Titanium', 'Lighting', 'Texture', 'Poster'],
        createdAt: Date.now() - 3600000 * 12
      },
      {
        id: 'yt-2',
        type: 'youtube',
        x: 988,
        y: 80,
        width: 360,
        height: 656,
        bentoShape: '1x2',
        accentColor: 'pink',
        boxStyleMode: 'glass',
        glassOpacity: 65,
        customColor: '#a855f7',
        title: 'Top-Down Unboxing Sequence',
        youtubeUrl: 'https://www.youtube.com/watch?v=M576WGiDBdQ&t=45s',
        videoId: 'M576WGiDBdQ',
        timestamp: 45,
        customThumbnail: 'https://images.unsplash.com/photo-1565849904461-04a58ad377e0?q=80&w=800&auto=format&fit=crop',
        channelName: 'MKBHD',
        shotType: 'Top-Down 90° Overhead',
        cameraMovement: 'Static Overhead Rig',
        lightingMood: 'High-Key Soft Diffused Light',
        notes: 'Tangan masuk dari bawah, transisi saat box dibuka sangat pas dengan ketukan sound effect.',
        tags: ['Top-Down', 'MKBHD', 'Unboxing', 'Minimalist'],
        createdAt: Date.now() - 3600000 * 18
      },
      {
        id: 'note-1',
        type: 'note',
        x: 100,
        y: 476,
        width: 576,
        height: 260,
        bentoShape: '2x1',
        accentColor: 'volt',
        boxStyleMode: 'glass',
        glassOpacity: 65,
        customColor: '#f97316',
        title: '📝 Storyboard Sequence Rencana Shoot',
        content: `1. ESTABLISHING: HP di atas alas marmer hitam, cahaya rim pelan-pelan menyala.
2. MACRO PUSH-IN: 100mm Macro lens pelan-pelan mendekat ke lensa kamera (0.5x).
3. 360 ORBIT: Turntable putar 360 derajat dengan shutter 120fps (Slow-mo).
4. HANDS-ON: Pegang dengan dua tangan, tunjukkan tipisnya bezel layar.`,
        colorTheme: 'amber',
        tags: ['Storyboard', 'Checklist', 'Production'],
        createdAt: Date.now() - 3600000 * 6
      },
      {
        id: 'color-1',
        type: 'color',
        x: 692,
        y: 476,
        width: 280,
        height: 260,
        bentoShape: '1x1',
        accentColor: 'green',
        boxStyleMode: 'glass',
        glassOpacity: 65,
        customColor: '#06b6d4',
        title: 'Palette Pencahayaan Cyberpunk Tech',
        hexColors: ['#09090b', '#1e1b4b', '#4338ca', '#06b6d4', '#f43f5e'],
        description: 'Kombinasi warna neon rim light untuk aksen sudut tajam produk gadget.',
        tags: ['Palette', 'Neon', 'Cyberpunk'],
        createdAt: Date.now() - 3600000 * 2
      }
    ]
  },
  {
    id: 'board-cinematic-portraits',
    name: 'Moody Lighting & Visual Aesthetics',
    description: 'Koleksi pencahayaan dramatis, film look, dan tone warna visual.',
    viewport: { x: 50, y: 50, zoom: 1 },
    cards: [
      {
        id: 'img-2',
        type: 'image',
        x: 100,
        y: 100,
        width: 380,
        height: 380,
        bentoShape: '1x1',
        accentColor: 'pink',
        boxStyleMode: 'glass',
        glassOpacity: 65,
        customColor: '#a855f7',
        title: 'Moody Red & Cyan Contrast',
        imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=1000&auto=format&fit=crop',
        palette: ['#0a0a0c', '#3b0764', '#701a75', '#0284c7', '#38bdf8'],
        author: 'Neon Studio',
        notes: 'Inspirasi color grading teal & orange versi modern.',
        tags: ['Lighting', 'Cinematic', 'Neon'],
        createdAt: Date.now()
      }
    ]
  }
];

const GLASS_PALETTE_CYCLE = ['#8b5cf6', '#3b82f6', '#a855f7', '#f97316', '#06b6d4', '#fb923c'];

export function loadBoards(): Board[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const alreadyMigrated = localStorage.getItem(LIQUID_GLASS_MIGRATED_KEY) === 'true';

    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        for (const b of parsed) {
          if (Array.isArray(b.cards)) {
            b.cards.forEach((c: any, idx: number) => {
              if (c.type === 'youtube') {
                const p = parseYouTubeUrl(c.youtubeUrl || c.videoId || '');
                if (p.videoId) {
                  c.videoId = p.videoId;
                  c.youtubeUrl = `https://www.youtube.com/watch?v=${p.videoId}&t=${c.timestamp || 0}s`;
                }
                if (c.title && c.title.includes('title=')) {
                  const m = c.title.match(/title=["']([^"']+)["']/i);
                  if (m) c.title = m[1];
                }
              }

              // Upgrade existing cards to Liquid Glass UI aesthetic on first migration
              if (!alreadyMigrated || !c.boxStyleMode) {
                c.boxStyleMode = 'glass';
                if (c.glassOpacity === undefined) c.glassOpacity = 65;
                if (!c.customColor) {
                  c.customColor = GLASS_PALETTE_CYCLE[idx % GLASS_PALETTE_CYCLE.length];
                }
              }
            });
            // Ensure no cards in board overlap each other
            b.cards = resolveAllOverlaps(b.cards);
          }
        }
        if (!alreadyMigrated) {
          localStorage.setItem(LIQUID_GLASS_MIGRATED_KEY, 'true');
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        return parsed;
      }
    }
    localStorage.setItem(LIQUID_GLASS_MIGRATED_KEY, 'true');
  } catch (err) {
    console.error('Failed to load boards from localStorage:', err);
  }
  return INITIAL_BOARDS.map((b) => ({ ...b, cards: resolveAllOverlaps(b.cards) }));
}

export function saveBoards(boards: Board[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
  } catch (err) {
    console.error('Failed to save boards to localStorage:', err);
  }
}

export function loadActiveBoardId(boards: Board[]): string {
  const saved = localStorage.getItem(ACTIVE_BOARD_KEY);
  if (saved && boards.some((b) => b.id === saved)) {
    return saved;
  }
  return boards[0]?.id || 'board-default';
}

export function saveActiveBoardId(id: string): void {
  localStorage.setItem(ACTIVE_BOARD_KEY, id);
}
