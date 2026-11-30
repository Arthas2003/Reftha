import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  FolderInput,
  HardDrive,
  Image as ImageIcon,
  Inbox,
  LayoutGrid,
  LogOut,
  Paperclip,
  Play,
  Plus,
  Search,
  Settings,
  Trash2,
  Upload,
  Video,
  X
} from 'lucide-react';
import type { Board, CanvasCard } from '../types';
import type { SyncStatus } from '../App';
import { useLiquidGlass } from '../utils/liquidGlass';
import { CardThumb } from './CardThumb';
import { GlassSelect } from './GlassSelect';
import {
  buildCardFromText,
  buildCardsFromFiles,
  buildImageCard,
  extractImageUrlFromHtml,
  isYouTubeInput
} from '../utils/capture';
import { formatTimestamp } from '../utils/youtube';

export const INBOX_TARGET = 'inbox';
const INBOX_DRAG_TYPE = 'application/x-reftha-inbox';
const PROFILE_KEY = 'reftha_profile_name';

interface Props {
  boards: Board[];
  inbox: CanvasCard[];
  onOpenBoard: (id: string) => void;
  onCreateBoard: (name: string, description?: string) => void;
  onCapture: (cards: CanvasCard[], target: string) => void;
  onMoveInboxItem: (itemId: string, boardId: string) => void;
  onDeleteInboxItem: (itemId: string) => void;
  onExportData: () => void;
  cloudUser?: { id: string; email?: string; name?: string } | null;
  syncStatus?: SyncStatus;
  syncError?: string | null;
  onRetrySync?: () => void;
  canUseCloud?: boolean;
  hasLocalData?: boolean;
  profileName?: string;
  onUpdateProfileName?: (name: string) => void;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
  onImportLocalToCloud?: () => void;
}

/* ---------- small shared pieces ---------- */

const glassBase =
  'border border-white/[0.08] backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_12px_32px_-14px_rgba(0,0,0,0.6)]';
const glass = `bg-[rgba(24,24,27,0.55)] ${glassBase}`;

const pill =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[13px] text-neutral-300 bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] hover:text-neutral-100 transition-colors cursor-pointer';

function lastTouched(board: Board): number {
  return board.cards.reduce((max, c) => Math.max(max, c.createdAt || 0), 0);
}

function formatDate(ts: number): string {
  if (!ts) return 'Kosong';
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function typeLabel(card: CanvasCard): string {
  return { youtube: 'YouTube', image: 'Gambar', note: 'Catatan', color: 'Palet', text: 'Teks' }[card.type];
}

const Thumb = CardThumb;

interface MoveToCollectionMenuProps {
  boards: Board[];
  placeholder: string;
  align?: 'left' | 'right';
  compact?: boolean;
  onSelectBoard: (boardId: string) => void;
}

const MoveToCollectionMenu: React.FC<MoveToCollectionMenuProps> = ({
  boards,
  placeholder,
  align = 'left',
  compact = false,
  onSelectBoard
}) => (
  <GlassSelect
    value=""
    placeholder={placeholder}
    headerTitle="Pindahkan ke Koleksi"
    showCount
    align={align}
    actionArrow
    emptyText="Belum ada koleksi."
    leadingIcon={<FolderInput className="h-3.5 w-3.5 text-neutral-400" />}
    triggerClassName={
      compact ? 'mt-2.5 h-7 w-full px-2.5 rounded-full text-[12px]' : 'h-8 px-3 rounded-full text-[12px]'
    }
    menuWidthClass="w-64"
    options={boards.map((b) => ({
      value: b.id,
      label: b.name,
      sublabel: `${b.cards.length} referensi`,
      leading: (
        <div className="grid h-7 w-7 place-items-center overflow-hidden rounded-lg border border-white/10 bg-white/[0.04]">
          {b.cards[0] ? (
            <CardThumb card={b.cards[0]} className="h-full w-full" />
          ) : (
            <LayoutGrid className="h-3.5 w-3.5 text-neutral-500" />
          )}
        </div>
      )
    }))}
    onChange={onSelectBoard}
  />
);

/* ---------- homepage ---------- */

export const Homepage: React.FC<Props> = ({
  boards,
  inbox,
  onOpenBoard,
  onCreateBoard,
  onCapture,
  onMoveInboxItem,
  onDeleteInboxItem,
  onExportData,
  cloudUser = null,
  syncStatus = 'local',
  syncError = null,
  onRetrySync,
  canUseCloud = false,
  hasLocalData = false,
  profileName: profileNameProp,
  onUpdateProfileName,
  onOpenAuth,
  onSignOut,
  onImportLocalToCloud
}) => {
  const { settings, updateSettings } = useLiquidGlass();

  const [sidebarTab, setSidebarTab] = useState<'boards' | 'inbox'>('boards');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const target = INBOX_TARGET;
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [captureHover, setCaptureHover] = useState(false);
  const [newBoardOpen, setNewBoardOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardDesc, setNewBoardDesc] = useState('');
  const [previewItem, setPreviewItem] = useState<CanvasCard | null>(null);
  const [menu, setMenu] = useState<'settings' | 'account' | 'syncError' | null>(null);
  const [localProfileName, setLocalProfileName] = useState(() => localStorage.getItem(PROFILE_KEY) || 'Kreator');
  const profileName = profileNameProp ?? localProfileName;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };

  const targetName = (id: string) =>
    id === INBOX_TARGET ? 'Inbox' : boards.find((b) => b.id === id)?.name || 'koleksi';

  const sortedBoards = useMemo(
    () => [...boards].sort((a, b) => lastTouched(b) - lastTouched(a)),
    [boards]
  );
  const filteredBoards = sortedBoards.filter((b) =>
    b.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  const storageKb = useMemo(() => {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      total += k.length + (localStorage.getItem(k)?.length || 0);
    }
    return Math.round((total * 2) / 1024);
  }, [boards, inbox]);

  const draftKind = !draft.trim()
    ? null
    : isYouTubeInput(draft)
    ? 'youtube'
    : /^https?:\/\/\S+\.(png|jpe?g|webp|gif|avif)/i.test(draft.trim())
    ? 'image'
    : 'note';

  /* ---- capture flows ---- */

  const commit = (cards: CanvasCard[], dest: string) => {
    if (!cards.length) return;
    onCapture(cards, dest);
    showToast(
      `${cards.length > 1 ? `${cards.length} referensi` : 'Referensi'} disimpan ke ${targetName(dest)}`
    );
  };

  const captureText = async (text: string, dest = target) => {
    setBusy(true);
    try {
      const card = await buildCardFromText(text);
      if (card) commit([card], dest);
    } finally {
      setBusy(false);
    }
  };

  const captureFiles = async (files: FileList | File[], dest = target) => {
    setBusy(true);
    try {
      const cards = await buildCardsFromFiles(files);
      if (!cards.length) showToast('Cuma file gambar yang bisa disimpan');
      commit(cards, dest);
    } finally {
      setBusy(false);
    }
  };

  const submitDraft = async () => {
    if (!draft.trim() || busy) return;
    await captureText(draft);
    setDraft('');
  };

  const handleDataTransfer = (dt: DataTransfer, dest: string) => {
    const inboxId = dt.getData(INBOX_DRAG_TYPE);
    if (inboxId) {
      if (dest !== INBOX_TARGET) {
        onMoveInboxItem(inboxId, dest);
        showToast(`Dipindah ke ${targetName(dest)}`);
      }
      return;
    }
    if (dt.files && dt.files.length) {
      captureFiles(dt.files, dest);
      return;
    }
    const text = dt.getData('text/uri-list') || dt.getData('text/plain');
    if (text) captureText(text.split('\n')[0], dest);
  };

  const captureDataTransfer = async (dt: DataTransfer, dest = target): Promise<boolean> => {
    const files = Array.from(dt.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length) {
      await captureFiles(files, dest);
      return true;
    }
    const itemFiles: File[] = [];
    for (const item of Array.from(dt.items || [])) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) itemFiles.push(file);
      }
    }
    if (itemFiles.length) {
      await captureFiles(itemFiles, dest);
      return true;
    }
    const htmlImg = extractImageUrlFromHtml(dt.getData('text/html'));
    if (htmlImg) {
      setBusy(true);
      try {
        const card = await buildImageCard(htmlImg, 'Copied image');
        commit([card], dest);
      } finally {
        setBusy(false);
      }
      return true;
    }
    return false;
  };

  // Ctrl+V anywhere on the homepage (outside text fields) captures straight away.
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const dt = e.clipboardData;
      if (!dt) return;
      if (await captureDataTransfer(dt)) {
        e.preventDefault();
        return;
      }
      const text = dt.getData('text/plain');
      if (text.trim()) {
        e.preventDefault();
        captureText(text);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const onDraftPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (await captureDataTransfer(e.clipboardData)) {
      e.preventDefault();
    }
  };

  const createBoard = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newBoardName.trim();
    if (!name) return;
    onCreateBoard(name, newBoardDesc);
    setNewBoardName('');
    setNewBoardDesc('');
    setNewBoardOpen(false);
  };

  const saveProfile = (name: string) => {
    setLocalProfileName(name);
    if (onUpdateProfileName) {
      onUpdateProfileName(name);
    } else {
      localStorage.setItem(PROFILE_KEY, name);
    }
  };

  const dropProps = (id: string) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = e.dataTransfer.types.includes(INBOX_DRAG_TYPE) ? 'move' : 'copy';
      if (dropTarget !== id) setDropTarget(id);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDropTarget(null);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDropTarget(null);
      handleDataTransfer(e.dataTransfer, id);
    }
  });

  /* ---------- render ---------- */

  return (
    <div
      data-no-drag="true"
      data-no-zoom="true"
      className="fixed inset-0 z-30 flex flex-col bg-[#0b0b0c] text-neutral-200 select-none"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
    >
      {/* backdrop: dot grid + two very soft neutral lights so the glass has something to frost */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:22px_22px]" />
      <div className="pointer-events-none absolute -top-40 left-1/3 h-[520px] w-[720px] rounded-full bg-white/[0.035] blur-[120px]" />
      <div className="pointer-events-none absolute bottom-[-200px] right-[-100px] h-[480px] w-[560px] rounded-full bg-white/[0.025] blur-[120px]" />

      {/* top bar */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between px-5">
        <div className="flex items-center gap-2.5">
          <span className="text-[19px] font-semibold tracking-tight text-neutral-100">Reftha</span>
          {cloudUser ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (syncStatus === 'error') {
                    setMenu(menu === 'syncError' ? null : 'syncError');
                  }
                }}
                title={syncError || 'Status sinkronisasi cloud'}
                className={`inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-neutral-300 ${
                  syncStatus === 'error' ? 'hover:border-red-400/40 hover:bg-red-500/10 cursor-pointer' : ''
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    syncStatus === 'saving'
                      ? 'bg-amber-400 animate-pulse'
                      : syncStatus === 'error'
                      ? 'bg-red-400'
                      : 'bg-emerald-400'
                  }`}
                />
                {syncStatus === 'saving'
                  ? 'Menyimpan...'
                  : syncStatus === 'error'
                  ? 'Sync Error'
                  : 'Cloud'}
              </button>

              {menu === 'syncError' && syncStatus === 'error' && (
                <div className={`absolute left-0 top-8 w-80 rounded-2xl p-3.5 text-left ${glassBase} bg-[rgba(24,24,27,0.95)]`}>
                  <p className="text-[12px] font-semibold text-red-300">Detail Sync Error</p>
                  <p className="mt-1.5 break-words rounded-xl border border-red-500/20 bg-red-500/10 p-2 text-[11px] text-red-200 select-text">
                    {syncError || 'Gagal terhubung ke database Supabase.'}
                  </p>
                  {onRetrySync && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(null);
                        onRetrySync();
                      }}
                      className="mt-2.5 h-8 w-full rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-[12px] font-medium text-white transition-colors cursor-pointer"
                    >
                      Coba Sinkron Ulang
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-neutral-400">
              Lokal
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!cloudUser && canUseCloud && onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="mr-1 inline-flex h-8 items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 text-[12px] font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors cursor-pointer"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>Masuk Cloud</span>
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenu(menu === 'settings' ? null : 'settings')}
              className="grid h-9 w-9 place-items-center rounded-full text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100 transition-colors cursor-pointer"
              aria-label="Pengaturan"
              title="Pengaturan"
            >
              <Settings className="h-[18px] w-[18px]" />
            </button>
            {menu === 'settings' && (
              <div className={`absolute right-0 top-11 w-64 rounded-2xl p-4 ${glassBase} bg-[rgba(24,24,27,0.92)]`}>
                <p className="text-[13px] font-medium text-neutral-100">Tampilan</p>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      mode: settings.mode === 'liquid-glass' ? 'solid-matte' : 'liquid-glass'
                    })
                  }
                  className="relative mt-3 flex h-8 w-full items-center rounded-full border border-white/[0.08] bg-white/[0.04] p-1 cursor-pointer select-none"
                >
                  <span
                    className="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full bg-white/[0.14] border border-white/15 transition-transform duration-200"
                    style={{
                      transform:
                        settings.mode === 'liquid-glass' ? 'translateX(100%)' : 'translateX(0%)'
                    }}
                  />
                  <span
                    className={`relative z-10 flex-1 text-center text-[12px] font-medium transition-colors ${
                      settings.mode !== 'liquid-glass' ? 'text-neutral-100' : 'text-neutral-400'
                    }`}
                  >
                    Color
                  </span>
                  <span
                    className={`relative z-10 flex-1 text-center text-[12px] font-medium transition-colors ${
                      settings.mode === 'liquid-glass' ? 'text-neutral-100' : 'text-neutral-400'
                    }`}
                  >
                    Glass
                  </span>
                </button>
                <div className="mt-4 flex items-center justify-end border-t border-white/[0.06] pt-3">
                  <button type="button" onClick={onExportData} className={`${pill} h-7 text-[12px]`}>
                    <Download className="h-3.5 w-3.5" /> Backup JSON
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenu(menu === 'account' ? null : 'account')}
              className="ml-1 grid h-8 w-8 place-items-center rounded-full bg-neutral-700 text-[13px] font-semibold text-neutral-100 ring-1 ring-white/10 hover:ring-white/25 transition cursor-pointer"
              aria-label="Akun"
              title={profileName}
            >
              {profileName.trim().charAt(0).toUpperCase() || 'R'}
            </button>
            {menu === 'account' && (
              <div className={`absolute right-0 top-11 w-72 rounded-2xl p-4 ${glassBase} bg-[rgba(24,24,27,0.92)]`}>
                {cloudUser?.email && (
                  <div className="mb-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-neutral-500">Akun Cloud</p>
                    <p className="truncate text-[12px] font-medium text-neutral-200">{cloudUser.email}</p>
                  </div>
                )}
                <p className="text-[12px] text-neutral-400">Nama profil</p>
                <input
                  value={profileName}
                  onChange={(e) => saveProfile(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[13px] text-neutral-100 outline-none focus:border-white/25"
                />
                <div className="mt-4 space-y-1.5 text-[12px] text-neutral-400">
                  <div className="flex justify-between"><span>Koleksi</span><span className="text-neutral-200">{boards.length}</span></div>
                  <div className="flex justify-between">
                    <span>Total referensi</span>
                    <span className="text-neutral-200">{boards.reduce((n, b) => n + b.cards.length, 0) + inbox.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Penyimpanan</span>
                    <span className="text-neutral-200">{cloudUser ? 'Cloud (Supabase)' : `${storageKb} KB lokal`}</span>
                  </div>
                </div>

                {(cloudUser || (canUseCloud && onOpenAuth)) && (
                  <div className="mt-4 space-y-2 border-t border-white/[0.08] pt-3">
                    {cloudUser && hasLocalData && onImportLocalToCloud && (
                      <button
                        type="button"
                        onClick={() => {
                          onImportLocalToCloud();
                          setMenu(null);
                          showToast('Data lokal diimpor ke akun cloud');
                        }}
                        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] text-[12px] text-neutral-200 hover:bg-white/[0.08] transition-colors cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Impor data lokal ke cloud</span>
                      </button>
                    )}

                    {cloudUser && onSignOut ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMenu(null);
                          onSignOut();
                        }}
                        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 text-[12px] text-red-200 hover:bg-red-500/20 transition-colors cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Keluar</span>
                      </button>
                    ) : canUseCloud && onOpenAuth ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMenu(null);
                          onOpenAuth();
                        }}
                        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-[12px] font-medium text-white hover:bg-indigo-500 transition-colors cursor-pointer"
                      >
                        <Cloud className="h-3.5 w-3.5" />
                        <span>Masuk / Daftar Cloud</span>
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {menu && <div className="fixed inset-0 z-10" onClick={() => setMenu(null)} />}

      <div className="relative z-0 flex min-h-0 flex-1 gap-6 px-5 pb-5">
        {/* sidebar */}
        <aside className={`flex w-[280px] shrink-0 flex-col rounded-2xl p-3 ${glass}`}>
          <div className="grid grid-cols-2 gap-1 rounded-full border border-white/[0.06] bg-white/[0.03] p-1">
            <button
              type="button"
              onClick={() => setSidebarTab('boards')}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-full text-[13px] transition-colors cursor-pointer ${
                sidebarTab === 'boards' ? 'bg-white/[0.1] text-neutral-100' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Koleksi
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('inbox')}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-full text-[13px] transition-colors cursor-pointer ${
                sidebarTab === 'inbox' ? 'bg-white/[0.1] text-neutral-100' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <Inbox className="h-3.5 w-3.5" /> Inbox
              {inbox.length > 0 && <span className="text-[11px] text-neutral-500">{inbox.length}</span>}
            </button>
          </div>

          {sidebarTab === 'boards' ? (
            <>
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari koleksi"
                  className="h-9 w-full rounded-full border border-white/[0.06] bg-white/[0.04] pl-8 pr-3 text-[13px] text-neutral-100 placeholder:text-neutral-500 outline-none focus:border-white/20"
                />
              </div>
              <p className="mt-5 px-2 text-[12px] font-medium text-neutral-500">Terakhir diubah</p>
              <div className="mt-1.5 -mx-1 flex-1 overflow-y-auto">
                {filteredBoards.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onOpenBoard(b.id)}
                    {...dropProps(b.id)}
                    className={`group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors cursor-pointer ${
                      dropTarget === b.id ? 'bg-white/[0.1]' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <Thumb card={b.cards[0]} className="h-9 w-9 shrink-0 rounded-lg ring-1 ring-white/[0.06]" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-neutral-200">{b.name}</span>
                      <span className="block text-[11px] text-neutral-500">
                        {b.cards.length} referensi · {formatDate(lastTouched(b))}
                      </span>
                    </span>
                  </button>
                ))}
                {filteredBoards.length === 0 && (
                  <p className="px-2 py-4 text-[12px] text-neutral-500">Tidak ada koleksi dengan nama itu.</p>
                )}
              </div>
            </>
          ) : (
            <div className="mt-3 -mx-1 flex-1 overflow-y-auto">
              {inbox.length === 0 ? (
                <p className="px-2 py-4 text-[12px] leading-relaxed text-neutral-500">
                  Inbox kosong. Semua referensi sudah masuk koleksi.
                </p>
              ) : (
                inbox.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onClick={() => setPreviewItem(item)}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(INBOX_DRAG_TYPE, item.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.05] cursor-pointer"
                  >
                    <Thumb card={item} className="h-9 w-9 shrink-0 rounded-lg ring-1 ring-white/[0.06]" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] text-neutral-200">{item.title}</span>
                      <span className="block text-[11px] text-neutral-500">{typeLabel(item)}</span>
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] px-2 pt-3 text-[11px] text-neutral-500">
            <span className="flex items-center gap-1.5">
              {cloudUser ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-indigo-300" />
                  <span>
                    {syncStatus === 'saving'
                      ? 'Menyinkronkan...'
                      : syncStatus === 'error'
                      ? 'Gagal sinkron'
                      : 'Tersimpan di Cloud'}
                  </span>
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5" /> {storageKb} KB tersimpan lokal
                </>
              )}
            </span>
            <button type="button" onClick={onExportData} className="hover:text-neutral-200 cursor-pointer" title="Backup JSON">
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>

        {/* main */}
        <main className="min-w-0 flex-1 overflow-y-auto pr-1">
          <div className="mx-auto max-w-[920px] pb-16 pt-12">
            <div className="flex items-end justify-between gap-6">
              <h1 className="text-[40px] font-medium leading-[1.1] tracking-[-0.02em] text-neutral-100">
                Simpan dulu, rapikan nanti.
              </h1>
              <div className="flex shrink-0 items-center gap-2 pb-1.5">
                <button type="button" onClick={() => setNewBoardOpen(true)} className={pill}>
                  <Plus className="h-3.5 w-3.5" /> Koleksi baru
                </button>
              </div>
            </div>

            {/* capture box */}
            <div
              {...{
                onDragOver: (e: React.DragEvent) => {
                  e.preventDefault();
                  setCaptureHover(true);
                },
                onDragLeave: (e: React.DragEvent) => {
                  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setCaptureHover(false);
                },
                onDrop: (e: React.DragEvent) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setCaptureHover(false);
                  handleDataTransfer(e.dataTransfer, target);
                }
              }}
              className={`mt-7 rounded-[20px] p-4 transition-colors ${glassBase} ${
                captureHover ? '!border-white/25 bg-[rgba(40,40,44,0.6)]' : 'bg-[rgba(24,24,27,0.55)]'
              }`}
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={onDraftPaste}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    submitDraft();
                  }
                }}
                rows={3}
                placeholder={
                  captureHover
                    ? 'Lepas di sini untuk menyimpan'
                    : 'Tempel link YouTube, link gambar, atau tulis catatan. Gambar bisa langsung di-drag ke sini.'
                }
                className="w-full resize-none bg-transparent px-1 text-[15px] leading-relaxed text-neutral-100 placeholder:text-neutral-500 outline-none select-text"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="grid h-8 w-8 place-items-center rounded-full text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100 transition-colors cursor-pointer"
                    title="Pilih gambar dari komputer"
                    aria-label="Pilih gambar"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => {
                      if (e.target.files) captureFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  {(
                    [
                      ['youtube', Video, 'YouTube'],
                      ['image', ImageIcon, 'Gambar'],
                      ['note', FileText, 'Catatan']
                    ] as const
                  ).map(([kind, Icon, label]) => (
                    <span
                      key={kind}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] transition-colors ${
                        draftKind === kind
                          ? 'bg-white/[0.1] text-neutral-100'
                          : 'text-neutral-500'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={submitDraft}
                    disabled={!draft.trim() || busy}
                    className="grid h-8 w-8 place-items-center rounded-full bg-neutral-100 text-neutral-900 transition-opacity disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    aria-label="Simpan"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
            <p className="mt-2.5 px-1 text-[12px] text-neutral-500">
              Tekan <kbd className="rounded border border-white/10 px-1 text-neutral-400">Ctrl</kbd>{' '}
              <kbd className="rounded border border-white/10 px-1 text-neutral-400">V</kbd> di mana saja di halaman ini untuk
              menyimpan langsung.
            </p>

            {/* inbox */}
            <section className="mt-14">
              <div className="flex items-baseline justify-between">
                <h2 className="text-[17px] font-medium text-neutral-100">
                  Inbox <span className="ml-1 text-neutral-500">{inbox.length}</span>
                </h2>
              </div>

              {inbox.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-white/[0.08] px-5 py-8 text-center text-[13px] text-neutral-500">
                  Belum ada yang perlu disortir. Referensi yang disimpan ke Inbox muncul di sini.
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
                  {inbox.map((item) => (
                    <div
                      key={item.id}
                      draggable
                      onClick={() => setPreviewItem(item)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(INBOX_DRAG_TYPE, item.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      className={`group rounded-2xl p-2 cursor-pointer hover:border-white/[0.16] transition-colors ${glass}`}
                    >
                      <div className="relative">
                        <Thumb card={item} className="aspect-[16/10] w-full rounded-xl" />
                        {item.type === 'youtube' && (
                          <div className="pointer-events-none absolute inset-0 grid place-items-center">
                            <span className="grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white border border-white/20 backdrop-blur-sm group-hover:scale-105 transition-transform">
                              <Play className="h-4 w-4 ml-0.5 fill-current" />
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteInboxItem(item.id);
                          }}
                          className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-neutral-300 opacity-0 backdrop-blur group-hover:opacity-100 hover:text-white transition-opacity cursor-pointer"
                          aria-label="Hapus"
                          title="Hapus"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="px-1.5 pb-1 pt-2.5">
                        <p className="truncate text-[13px] font-medium text-neutral-200">{item.title}</p>
                        <p className="mt-0.5 text-[11px] text-neutral-500">{typeLabel(item)}</p>
                        <MoveToCollectionMenu
                          boards={sortedBoards}
                          placeholder="Pindahkan ke..."
                          compact
                          align="left"
                          onSelectBoard={(boardId) => {
                            onMoveInboxItem(item.id, boardId);
                            showToast(`Dipindah ke ${targetName(boardId)}`);
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* collections */}
            <section className="mt-14">
              <h2 className="text-[17px] font-medium text-neutral-100">
                Koleksi <span className="ml-1 text-neutral-500">{boards.length}</span>
              </h2>
              <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
                {sortedBoards.map((b) => {
                  const previews = b.cards.slice(0, 4);
                  const isDrop = dropTarget === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onOpenBoard(b.id)}
                      {...dropProps(b.id)}
                      className={`group rounded-2xl p-2 text-left transition-[border-color,background-color,transform] duration-200 cursor-pointer ${glassBase} ${
                        isDrop ? '!border-white/30 bg-[rgba(44,44,48,0.65)] scale-[1.01]' : 'bg-[rgba(24,24,27,0.55)] hover:!border-white/[0.14]'
                      }`}
                    >
                      <div className="grid aspect-[16/10] grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-xl">
                        {previews.length === 0 ? (
                          <div className="col-span-2 row-span-2 grid place-items-center bg-white/[0.03] text-[12px] text-neutral-500">
                            Drop referensi ke sini
                          </div>
                        ) : previews.length === 1 ? (
                          <Thumb card={previews[0]} className="col-span-2 row-span-2 h-full w-full" />
                        ) : (
                          <>
                            <Thumb card={previews[0]} className="row-span-2 h-full w-full" />
                            <Thumb card={previews[1]} className="h-full w-full" />
                            <Thumb card={previews[2]} className="h-full w-full" />
                          </>
                        )}
                      </div>
                      <div className="px-1.5 pb-1.5 pt-3">
                        <p className="truncate text-[14px] font-medium text-neutral-100">{b.name}</p>
                        <p className="mt-0.5 text-[12px] text-neutral-500">
                          {isDrop ? 'Lepas untuk menambahkan' : `${b.cards.length} referensi · ${formatDate(lastTouched(b))}`}
                        </p>
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setNewBoardOpen(true)}
                  className="grid min-h-[200px] place-items-center rounded-2xl border border-dashed border-white/[0.1] text-[13px] text-neutral-500 hover:border-white/20 hover:text-neutral-300 transition-colors cursor-pointer"
                >
                  <span className="flex flex-col items-center gap-2">
                    <Plus className="h-5 w-5" />
                    Koleksi baru
                  </span>
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>

      {/* create collection pop-up */}
      {newBoardOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setNewBoardOpen(false)}
        >
          <form
            onSubmit={createBoard}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl p-5 ${glassBase} bg-[rgba(22,22,25,0.92)]`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-medium text-neutral-100">Buat Koleksi Baru</h3>
              <button
                type="button"
                onClick={() => setNewBoardOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="mt-4 block text-[12px] text-neutral-400">
              Nama koleksi / project
              <input
                autoFocus
                required
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setNewBoardOpen(false)}
                placeholder="Misal: B-Roll Kamera, Moodboard Poster..."
                className="mt-1.5 h-10 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-[13px] text-neutral-100 placeholder:text-neutral-500 outline-none focus:border-white/30 select-text"
              />
            </label>
            <label className="mt-3 block text-[12px] text-neutral-400">
              Deskripsi singkat (opsional)
              <input
                value={newBoardDesc}
                onChange={(e) => setNewBoardDesc(e.target.value)}
                placeholder="Catatan singkat tentang referensi di koleksi ini"
                className="mt-1.5 h-10 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-[13px] text-neutral-100 placeholder:text-neutral-500 outline-none focus:border-white/30 select-text"
              />
            </label>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setNewBoardOpen(false)} className={pill}>
                Batal
              </button>
              <button
                type="submit"
                disabled={!newBoardName.trim()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-neutral-100 px-4 text-[13px] font-medium text-neutral-900 hover:bg-white transition-colors disabled:opacity-40 cursor-pointer"
              >
                Buat & Buka Kanvas
              </button>
            </div>
          </form>
        </div>
      )}

      {/* inbox preview & video player modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPreviewItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-3xl overflow-hidden rounded-2xl ${glassBase} bg-[rgba(20,20,23,0.95)]`}
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
              <div className="min-w-0 pr-4">
                <p className="truncate text-[15px] font-medium text-neutral-100">{previewItem.title}</p>
                <p className="text-[12px] text-neutral-500">
                  {typeLabel(previewItem)}
                  {previewItem.type === 'youtube' && ` · ${formatTimestamp(previewItem.timestamp)}`}
                  {previewItem.type === 'image' && previewItem.author ? ` · ${previewItem.author}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100 cursor-pointer"
                aria-label="Tutup preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              {previewItem.type === 'youtube' ? (
                <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
                  <iframe
                    src={`https://www.youtube.com/embed/${previewItem.videoId}?start=${previewItem.timestamp || 0}&autoplay=1&rel=0`}
                    title={previewItem.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full border-0"
                  />
                </div>
              ) : previewItem.type === 'image' ? (
                <div>
                  <div className="flex max-h-[60vh] items-center justify-center overflow-hidden rounded-xl bg-black/40">
                    <img
                      src={previewItem.imageUrl}
                      alt={previewItem.title}
                      referrerPolicy="no-referrer"
                      className="max-h-[60vh] w-auto object-contain"
                    />
                  </div>
                  {previewItem.palette.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="text-[12px] text-neutral-500 mr-1">Palet:</span>
                      {previewItem.palette.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(hex);
                            showToast(`Disalin ${hex}`);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-mono text-neutral-300 hover:bg-white/[0.08] cursor-pointer"
                        >
                          <span className="h-3 w-3 rounded-full border border-white/20" style={{ background: hex }} />
                          {hex}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : previewItem.type === 'color' ? (
                <div className="flex h-36 overflow-hidden rounded-xl border border-white/10">
                  {previewItem.hexColors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(c);
                        showToast(`Disalin ${c}`);
                      }}
                      className="flex flex-1 items-end justify-center p-3 text-[12px] font-mono text-white/90 cursor-pointer"
                      style={{ background: c }}
                    >
                      <span className="rounded bg-black/40 px-1.5 py-0.5">{c}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-white/[0.06] bg-white/[0.03] p-4 text-[14px] leading-relaxed text-neutral-200 whitespace-pre-wrap select-text">
                  {previewItem.type === 'note' ? previewItem.content : previewItem.text}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] px-5 py-3.5">
              <div className="flex items-center gap-2">
                {(previewItem.type === 'youtube' || (previewItem.type === 'image' && previewItem.sourceUrl)) && (
                  <a
                    href={previewItem.type === 'youtube' ? previewItem.youtubeUrl : previewItem.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={pill}
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Buka sumber
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                <MoveToCollectionMenu
                  boards={sortedBoards}
                  placeholder="Pindahkan ke koleksi…"
                  align="right"
                  onSelectBoard={(boardId) => {
                    onMoveInboxItem(previewItem.id, boardId);
                    showToast(`Dipindah ke ${targetName(boardId)}`);
                    setPreviewItem(null);
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    onDeleteInboxItem(previewItem.id);
                    setPreviewItem(null);
                  }}
                  className={pill}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* toast */}
      <div
        className={`pointer-events-none fixed bottom-6 left-1/2 z-40 -translate-x-1/2 transition-all duration-200 ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
        }`}
      >
        <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-[13px] text-neutral-100 ${glassBase} bg-[rgba(30,30,33,0.88)]`}>
          <Check className="h-3.5 w-3.5 text-neutral-400" />
          {toast}
        </div>
      </div>
    </div>
  );
};
