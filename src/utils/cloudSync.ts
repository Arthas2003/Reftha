import { supabase } from '../lib/supabase';
import type { Board, CanvasCard, LiquidGlassSettings } from '../types';
import { INITIAL_BOARDS } from './storage';

export const MEDIA_BUCKET = 'reftha-media';

export interface WorkspaceSnapshot {
  boards: Board[];
  inbox: CanvasCard[];
}

export interface CloudUserPreferences {
  profileName?: string;
  liquidGlassSettings?: LiquidGlassSettings;
  customPalette?: string[];
  activeBoardId?: string;
}

interface BoardRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  viewport: { x: number; y: number; zoom: number } | null;
  created_at?: string;
  updated_at?: string;
}

interface CardRow {
  id: string;
  user_id: string;
  board_id: string | null;
  type: CanvasCard['type'];
  x: number;
  y: number;
  width: number;
  height: number | null;
  data: Record<string, unknown> | null;
  created_at: number;
  updated_at?: string;
}

export function formatCloudError(err: unknown): string {
  if (!err) return 'Gagal menyinkronkan ke cloud.';
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const obj = err as { message?: string; details?: string; hint?: string; code?: string };
    const parts = [obj.message, obj.details, obj.hint].filter(Boolean);
    if (parts.length > 0) {
      return obj.code ? `[${obj.code}] ${parts.join(' — ')}` : parts.join(' — ');
    }
  }
  return 'Gagal menyinkronkan ke cloud.';
}

export function createCloudId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Remaps all board, card, and group IDs to globally unique IDs so seeding
 * starter boards or migrating localStorage never collides across user accounts.
 */
export function cloneWorkspaceWithFreshIds(
  boards: Board[],
  inbox: CanvasCard[]
): WorkspaceSnapshot {
  const groupIdMap = new Map<string, string>();
  const remapGroupId = (gid?: string) => {
    if (!gid) return undefined;
    let next = groupIdMap.get(gid);
    if (!next) {
      next = createCloudId('grp');
      groupIdMap.set(gid, next);
    }
    return next;
  };

  const remapCard = (card: CanvasCard): CanvasCard => ({
    ...card,
    id: createCloudId(card.type),
    groupId: remapGroupId(card.groupId)
  });

  return {
    boards: boards.map((b) => ({
      ...b,
      id: createCloudId('board'),
      cards: b.cards.map(remapCard)
    })),
    inbox: inbox.map(remapCard)
  };
}

function cardToRow(card: CanvasCard, userId: string, boardId: string | null): CardRow {
  const { id, type, x, y, width, height, createdAt, ...rest } = card;
  return {
    id,
    user_id: userId,
    board_id: boardId,
    type,
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
    width: Number.isFinite(width) && width > 0 ? width : 280,
    height: height !== undefined && Number.isFinite(height) ? height : null,
    data: rest as Record<string, unknown>,
    created_at: Number.isFinite(createdAt) ? Math.round(createdAt) : Date.now(),
    updated_at: new Date().toISOString()
  };
}

function rowToCard(row: CardRow): CanvasCard {
  const extra = (row.data || {}) as Record<string, unknown>;
  return {
    ...extra,
    id: row.id,
    type: row.type,
    x: Number(row.x) || 0,
    y: Number(row.y) || 0,
    width: Number(row.width) || 280,
    ...(row.height !== null && row.height !== undefined ? { height: Number(row.height) } : {}),
    createdAt: Number(row.created_at) || Date.now()
  } as CanvasCard;
}

function boardSignature(board: Board): string {
  return JSON.stringify({
    id: board.id,
    name: board.name,
    description: board.description ?? null,
    viewport: board.viewport
  });
}

function cardSignature(card: CanvasCard, boardId: string | null): string {
  return JSON.stringify({ boardId, card });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Compresses raster images in-browser (max 1600px, WebP/JPEG) before uploading to Supabase Storage
 * so free-tier storage & bandwidth stay efficient.
 */
async function compressImageDataUrl(dataUrl: string): Promise<{ blob: Blob; ext: string }> {
  if (/^data:image\/(svg\+xml|gif)/i.test(dataUrl)) {
    const blob = dataUrlToBlob(dataUrl);
    const ext = /svg/i.test(blob.type) ? 'svg' : 'gif';
    return { blob, ext };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ blob: dataUrlToBlob(dataUrl), ext: 'png' });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        canvas.toBlob(
          (webpBlob) => {
            if (webpBlob && webpBlob.size > 0) {
              resolve({ blob: webpBlob, ext: 'webp' });
            } else {
              canvas.toBlob(
                (jpegBlob) => {
                  if (jpegBlob && jpegBlob.size > 0) {
                    resolve({ blob: jpegBlob, ext: 'jpg' });
                  } else {
                    resolve({ blob: dataUrlToBlob(dataUrl), ext: 'png' });
                  }
                },
                'image/jpeg',
                0.86
              );
            }
          },
          'image/webp',
          0.86
        );
      } catch {
        resolve({ blob: dataUrlToBlob(dataUrl), ext: 'png' });
      }
    };
    img.onerror = () => resolve({ blob: dataUrlToBlob(dataUrl), ext: 'png' });
    img.src = dataUrl;
  });
}

async function uploadDataUrlToBucket(
  dataUrl: string,
  userId: string,
  cardId: string,
  slot: 'img' | 'thumb'
): Promise<string | null> {
  if (!supabase || !dataUrl.startsWith('data:image/')) return null;

  try {
    const { blob, ext } = await compressImageDataUrl(dataUrl);
    const path = `${userId}/${cardId}-${slot}.${ext}`;
    const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
      contentType: blob.type || `image/${ext}`,
      upsert: true,
      cacheControl: '31536000'
    });
    if (error) {
      console.warn('Supabase storage upload failed:', error.message);
      return null;
    }
    const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path);
    return data?.publicUrl || null;
  } catch (err) {
    console.warn('Storage upload error:', err);
    return null;
  }
}

function extractStoragePathFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
}

async function prepareCardMediaForCloud(
  card: CanvasCard,
  userId: string
): Promise<{ card: CanvasCard; modified: boolean }> {
  if (card.type === 'image' && card.imageUrl?.startsWith('data:image/')) {
    const uploadedUrl = await uploadDataUrlToBucket(card.imageUrl, userId, card.id, 'img');
    if (uploadedUrl) {
      return { card: { ...card, imageUrl: uploadedUrl }, modified: true };
    }
  }

  if (card.type === 'youtube' && card.customThumbnail?.startsWith('data:image/')) {
    const uploadedUrl = await uploadDataUrlToBucket(card.customThumbnail, userId, card.id, 'thumb');
    if (uploadedUrl) {
      return { card: { ...card, customThumbnail: uploadedUrl }, modified: true };
    }
  }

  return { card, modified: false };
}

export async function loadCloudWorkspace(userId: string): Promise<{
  boards: Board[];
  inbox: CanvasCard[];
  isEmptyAccount: boolean;
}> {
  if (!supabase) {
    return { boards: [], inbox: [], isEmptyAccount: true };
  }

  const [boardsRes, cardsRes] = await Promise.all([
    supabase.from('boards').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    supabase.from('cards').select('*').eq('user_id', userId).order('created_at', { ascending: false })
  ]);

  if (boardsRes.error) throw boardsRes.error;
  if (cardsRes.error) throw cardsRes.error;

  const boardRows = (boardsRes.data || []) as BoardRow[];
  const cardRows = (cardsRes.data || []) as CardRow[];

  if (boardRows.length === 0 && cardRows.length === 0) {
    return { boards: [], inbox: [], isEmptyAccount: true };
  }

  const cardsByBoard = new Map<string, CanvasCard[]>();
  const inbox: CanvasCard[] = [];

  for (const row of cardRows) {
    const card = rowToCard(row);
    if (row.board_id) {
      const arr = cardsByBoard.get(row.board_id) || [];
      arr.push(card);
      cardsByBoard.set(row.board_id, arr);
    } else {
      inbox.push(card);
    }
  }

  const boards: Board[] = boardRows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description || undefined,
    viewport: row.viewport || { x: 80, y: 80, zoom: 0.95 },
    cards: cardsByBoard.get(row.id) || []
  }));

  return { boards, inbox, isEmptyAccount: false };
}

export async function seedInitialCloudWorkspace(userId: string): Promise<WorkspaceSnapshot> {
  const seeded = cloneWorkspaceWithFreshIds(INITIAL_BOARDS, []);
  await syncWorkspaceDiff(userId, { boards: [], inbox: [] }, seeded);
  return seeded;
}

export async function syncWorkspaceDiff(
  userId: string,
  prev: WorkspaceSnapshot,
  next: WorkspaceSnapshot
): Promise<{ uploadedMediaCards: Map<string, CanvasCard> }> {
  const uploadedMediaCards = new Map<string, CanvasCard>();
  if (!supabase) return { uploadedMediaCards };

  const prevBoardMap = new Map(prev.boards.map((b) => [b.id, b]));
  const nextBoardMap = new Map(next.boards.map((b) => [b.id, b]));

  const boardsToUpsert: BoardRow[] = [];
  for (const b of next.boards) {
    const oldB = prevBoardMap.get(b.id);
    if (!oldB || boardSignature(oldB) !== boardSignature(b)) {
      boardsToUpsert.push({
        id: b.id,
        user_id: userId,
        name: b.name,
        description: b.description ?? null,
        viewport: b.viewport,
        updated_at: new Date().toISOString()
      });
    }
  }

  const boardIdsToDelete = prev.boards
    .filter((b) => !nextBoardMap.has(b.id))
    .map((b) => b.id);

  const prevCardEntries = new Map<string, { boardId: string | null; card: CanvasCard }>();
  for (const b of prev.boards) {
    for (const c of b.cards) prevCardEntries.set(c.id, { boardId: b.id, card: c });
  }
  for (const c of prev.inbox) {
    prevCardEntries.set(c.id, { boardId: null, card: c });
  }

  const nextCardEntries = new Map<string, { boardId: string | null; card: CanvasCard }>();
  for (const b of next.boards) {
    for (const c of b.cards) nextCardEntries.set(c.id, { boardId: b.id, card: c });
  }
  for (const c of next.inbox) {
    nextCardEntries.set(c.id, { boardId: null, card: c });
  }

  const changedCards: Array<{ boardId: string | null; card: CanvasCard }> = [];
  for (const [id, entry] of nextCardEntries.entries()) {
    const oldEntry = prevCardEntries.get(id);
    if (!oldEntry || cardSignature(oldEntry.card, oldEntry.boardId) !== cardSignature(entry.card, entry.boardId)) {
      changedCards.push(entry);
    }
  }

  const cardIdsToDelete: string[] = [];
  const storagePathsToDelete: string[] = [];
  for (const [id, oldEntry] of prevCardEntries.entries()) {
    if (!nextCardEntries.has(id)) {
      cardIdsToDelete.push(id);
      if (oldEntry.card.type === 'image') {
        const p = extractStoragePathFromUrl(oldEntry.card.imageUrl);
        if (p) storagePathsToDelete.push(p);
      } else if (oldEntry.card.type === 'youtube') {
        const p = extractStoragePathFromUrl(oldEntry.card.customThumbnail);
        if (p) storagePathsToDelete.push(p);
      }
    }
  }

  if (boardsToUpsert.length > 0) {
    const { error } = await supabase.from('boards').upsert(boardsToUpsert, { onConflict: 'id' });
    if (error) throw error;
  }

  if (changedCards.length > 0) {
    const preparedRows = await Promise.all(
      changedCards.map(async ({ boardId, card }) => {
        const prepared = await prepareCardMediaForCloud(card, userId);
        if (prepared.modified) {
          uploadedMediaCards.set(prepared.card.id, prepared.card);
        }
        return cardToRow(prepared.card, userId, boardId);
      })
    );

    const { error } = await supabase.from('cards').upsert(preparedRows, { onConflict: 'id' });
    if (error) throw error;
  }

  if (cardIdsToDelete.length > 0) {
    const { error } = await supabase
      .from('cards')
      .delete()
      .eq('user_id', userId)
      .in('id', cardIdsToDelete);
    if (error) throw error;
  }

  if (boardIdsToDelete.length > 0) {
    const { error } = await supabase
      .from('boards')
      .delete()
      .eq('user_id', userId)
      .in('id', boardIdsToDelete);
    if (error) throw error;
  }

  if (storagePathsToDelete.length > 0) {
    await supabase.storage.from(MEDIA_BUCKET).remove(storagePathsToDelete);
  }

  return { uploadedMediaCards };
}

export async function loadCloudPreferences(userId: string): Promise<CloudUserPreferences | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('user_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return {
    profileName: typeof data.profile_name === 'string' ? data.profile_name : undefined,
    liquidGlassSettings: (data.liquid_glass_settings as LiquidGlassSettings) || undefined,
    customPalette: Array.isArray(data.custom_palette) ? (data.custom_palette as string[]) : undefined,
    activeBoardId: typeof data.active_board_id === 'string' ? data.active_board_id : undefined
  };
}

export async function saveCloudPreferences(
  userId: string,
  prefs: CloudUserPreferences
): Promise<void> {
  if (!supabase) return;
  const payload: Record<string, unknown> = {
    user_id: userId,
    updated_at: new Date().toISOString()
  };
  if (prefs.profileName !== undefined) payload.profile_name = prefs.profileName;
  if (prefs.liquidGlassSettings !== undefined) payload.liquid_glass_settings = prefs.liquidGlassSettings;
  if (prefs.customPalette !== undefined) payload.custom_palette = prefs.customPalette;
  if (prefs.activeBoardId !== undefined) payload.active_board_id = prefs.activeBoardId;

  await supabase.from('user_preferences').upsert(payload, { onConflict: 'user_id' });
}
