import React, { useState, useRef, useEffect, useMemo } from 'react';
import type { TextCardData, BentoShape, CardAccentColor, BoxStyleMode } from '../../types';
import {
  Trash2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Eye,
  EyeOff,
  ChevronDown,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Search,
  Laptop,
  Star,
  Check,
  X
} from 'lucide-react';
import {
  BentoCardControls,
  CardHeaderStyleButtons,
  LiquidGlassOverlay
} from './BentoCardControls';
import { getCardTheme } from '../../utils/bentoTheme';
import { useLiquidGlass } from '../../utils/liquidGlass';
import { DEFAULT_FONTS, fetchSystemFonts } from '../../utils/fonts';

interface Props {
  card: TextCardData;
  onUpdate: (updated: TextCardData) => void;
  onDelete: (id: string) => void;
  isSelected?: boolean;
  autoFocusText?: boolean;
}

export const WORD_FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

export const TextCard: React.FC<Props> = ({
  card,
  onUpdate,
  onDelete,
  isSelected,
  autoFocusText
}) => {
  const { settings, getSurfaceStyle } = useLiquidGlass();
  const [text, setText] = useState(card.text);
  const [isHovered, setIsHovered] = useState(false);

  // Font Selection & System Fonts State
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  const [isFontMenuOpen, setIsFontMenuOpen] = useState(false);
  const [fontSearchQuery, setFontSearchQuery] = useState('');
  const [fontTab, setFontTab] = useState<'all' | 'default' | 'laptop'>('all');

  // Font Size State
  const [isSizeMenuOpen, setIsSizeMenuOpen] = useState(false);
  const [sizeInputValue, setSizeInputValue] = useState<string>(String(card.fontSize || 16));

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fontMenuRef = useRef<HTMLDivElement>(null);
  const sizeMenuRef = useRef<HTMLDivElement>(null);
  const fontSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(card.text);
  }, [card.text]);

  useEffect(() => {
    setSizeInputValue(String(card.fontSize || 16));
  }, [card.fontSize]);

  // Load system fonts from laptop (Windows registry / Electron API)
  useEffect(() => {
    fetchSystemFonts().then((fonts) => {
      setSystemFonts(fonts);
    });
  }, []);

  useEffect(() => {
    if (autoFocusText && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [autoFocusText]);

  // Reliably close menus when clicking outside (Capture phase so stopPropagation never blocks it) or pressing Escape
  useEffect(() => {
    if (!isFontMenuOpen && !isSizeMenuOpen) return;

    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (isFontMenuOpen && fontMenuRef.current && !fontMenuRef.current.contains(target)) {
        setIsFontMenuOpen(false);
      }
      if (isSizeMenuOpen && sizeMenuRef.current && !sizeMenuRef.current.contains(target)) {
        setIsSizeMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFontMenuOpen(false);
        setIsSizeMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDownOutside, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDownOutside, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isFontMenuOpen, isSizeMenuOpen]);

  const isTransparent = card.transparentBg ?? false;

  const theme = getCardTheme({
    accentColor: card.accentColor,
    boxStyleMode: card.boxStyleMode || 'glass',
    glassOpacity: card.glassOpacity ?? 65,
    customColor: card.customColor,
    globalSettings: settings
  });

  const handleBlur = () => {
    if (text !== card.text) {
      onUpdate({
        ...card,
        text,
        title: text.trim().split('\n')[0]?.slice(0, 40) || 'Canvas Text'
      });
    }
  };

  const handleSelectShape = (
    shape: BentoShape,
    dimensions?: { width: number; height: number }
  ) => {
    onUpdate({
      ...card,
      bentoShape: shape,
      width: dimensions ? dimensions.width : card.width,
      height: dimensions ? dimensions.height : undefined
    });
  };

  const handleUpdateStyle = (updates: {
    boxStyleMode: BoxStyleMode;
    glassOpacity: number;
    customColor: string;
    accentColor: CardAccentColor;
  }) => {
    onUpdate({
      ...card,
      ...updates
    });
  };

  const currentFontSize = card.fontSize || 16;
  const currentFontFamily = card.fontFamily || 'Calibri, "Segoe UI", sans-serif';

  // Get current font display name
  const currentFontDisplayName = useMemo(() => {
    const matchDefault = DEFAULT_FONTS.find(
      (f) =>
        f.family.toLowerCase() === currentFontFamily.toLowerCase() ||
        f.name.toLowerCase() === currentFontFamily.toLowerCase()
    );
    if (matchDefault) return matchDefault.name;
    return currentFontFamily.split(',')[0].replace(/['"]/g, '').trim();
  }, [currentFontFamily]);

  // Filter default fonts
  const filteredDefaultFonts = useMemo(() => {
    if (!fontSearchQuery.trim()) return DEFAULT_FONTS;
    const q = fontSearchQuery.toLowerCase();
    return DEFAULT_FONTS.filter(
      (f) => f.name.toLowerCase().includes(q) || f.family.toLowerCase().includes(q)
    );
  }, [fontSearchQuery]);

  // Filter laptop/system fonts
  const filteredSystemFonts = useMemo(() => {
    if (!fontSearchQuery.trim()) return systemFonts;
    const q = fontSearchQuery.toLowerCase();
    return systemFonts.filter((f) => f.toLowerCase().includes(q));
  }, [systemFonts, fontSearchQuery]);

  const handleSelectFont = (fontFamily: string) => {
    onUpdate({ ...card, fontFamily });
    setFontSearchQuery('');
    setIsFontMenuOpen(false);
  };

  const handleCustomFontSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (fontSearchQuery.trim()) {
      handleSelectFont(fontSearchQuery.trim());
    }
  };

  const handleSizeInputCommit = () => {
    const parsed = parseInt(sizeInputValue, 10);
    if (!isNaN(parsed) && parsed >= 6 && parsed <= 144) {
      onUpdate({ ...card, fontSize: parsed });
    } else {
      setSizeInputValue(String(currentFontSize));
    }
    setIsSizeMenuOpen(false);
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`group relative flex flex-col rounded-3xl transition-none ${
        isTransparent
          ? isSelected || isHovered
            ? 'border border-dashed border-white/35 bg-white/[0.02]'
            : 'border border-transparent bg-transparent'
          : `border ${theme.container}`
      } ${isSelected ? 'ring-2 ring-indigo-400' : ''}`}
      style={{
        width: card.width || 360,
        height: card.height ? card.height : undefined,
        minHeight: 120,
        ...(isTransparent ? {} : theme.style)
      }}
    >
      {/* Liquid Glass Specular Rim & Bloom */}
      {!isTransparent && (
        <LiquidGlassOverlay
          isGlass={theme.isGlass}
          baseHex={theme.baseHex}
          opacity={theme.opacity}
        />
      )}

      {/* Floating Bento Controls */}
      <BentoCardControls
        currentShape={card.bentoShape}
        onSelectShape={handleSelectShape}
        showControls={isHovered || isSelected}
        locked={card.locked}
      />

      {/* Word-Style Formatting Ribbon Toolbar Header */}
      <div
        className={`relative z-30 flex flex-col gap-1.5 px-3 py-2 border-b rounded-t-3xl handle ${
          card.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        } shrink-0 ${
          isTransparent
            ? isHovered || isSelected
              ? 'opacity-100 bg-neutral-900/95 border-white/15 backdrop-blur-xl'
              : 'opacity-0 pointer-events-none border-transparent'
            : theme.header
        }`}
        style={isTransparent ? undefined : theme.headerStyle}
      >
        {/* Row 1: Searchable Font Picker + Font Size Combobox + Actions */}
        <div className="flex items-center justify-between gap-1.5 w-full">
          <div className="flex items-center gap-1.5 min-w-0" data-no-drag="true" data-no-zoom="true">
            {/* 1. Searchable Font Combobox (Toggle open/close on click) */}
            <div ref={fontMenuRef} className="relative" data-no-drag="true" data-no-zoom="true">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsFontMenuOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setIsSizeMenuOpen(false);
                      setTimeout(() => fontSearchInputRef.current?.focus(), 40);
                    }
                    return next;
                  });
                }}
                className={`flex items-center justify-between gap-1 h-6 px-2 rounded-md bg-black/45 border transition-colors cursor-pointer ${
                  isFontMenuOpen
                    ? 'border-indigo-400 ring-1 ring-indigo-400/50'
                    : 'border-white/25 hover:border-white/45'
                } min-w-[130px] max-w-[160px]`}
                title="Klik untuk membuka / menutup pilihan font"
              >
                <span
                  className="truncate text-[11px] font-medium text-neutral-100"
                  style={{ fontFamily: currentFontFamily }}
                >
                  {currentFontDisplayName}
                </span>
                <ChevronDown
                  className={`w-3 h-3 text-neutral-300 shrink-0 transition-transform duration-150 ${
                    isFontMenuOpen ? 'rotate-180 text-indigo-300' : ''
                  }`}
                />
              </button>

              {/* Searchable Font Dropdown Menu */}
              {isFontMenuOpen && (
                <div
                  data-no-drag="true"
                  data-no-zoom="true"
                  style={getSurfaceStyle({ elevated: true, tintHex: theme.baseHex })}
                  className="absolute left-0 top-full mt-1.5 w-64 max-h-80 rounded-2xl border p-2.5 z-50 flex flex-col gap-1.5 overscroll-contain shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  onWheel={(e) => e.stopPropagation()}
                >
                  {/* Top Header Row inside Dropdown with Close Button */}
                  <div className="flex items-center justify-between px-1 pb-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-300">
                      Pilih Font Teks
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsFontMenuOpen(false);
                      }}
                      className="p-0.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                      title="Tutup daftar font (Esc)"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Search Input Box */}
                  <form onSubmit={handleCustomFontSubmit} className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      ref={fontSearchInputRef}
                      type="text"
                      placeholder="Ketik nama font..."
                      value={fontSearchQuery}
                      onChange={(e) => setFontSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setIsFontMenuOpen(false);
                        }
                      }}
                      className="w-full pl-8 pr-7 py-1 rounded-lg bg-black/50 border border-white/20 text-xs text-white placeholder:text-neutral-400 focus:outline-none focus:border-indigo-400"
                    />
                    {fontSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setFontSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 hover:text-white cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </form>

                  {/* Filter Tabs: All, Default, Laptop */}
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/45 border border-white/15 text-[10px] font-medium">
                    <button
                      type="button"
                      onClick={() => setFontTab('all')}
                      className={`flex-1 py-0.5 rounded text-center transition-colors cursor-pointer ${
                        fontTab === 'all'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-neutral-300 hover:text-white'
                      }`}
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontTab('default')}
                      className={`flex-1 py-0.5 rounded text-center transition-colors cursor-pointer ${
                        fontTab === 'default'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-neutral-300 hover:text-white'
                      }`}
                    >
                      Default ({filteredDefaultFonts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontTab('laptop')}
                      className={`flex-1 py-0.5 rounded text-center transition-colors cursor-pointer ${
                        fontTab === 'laptop'
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-neutral-300 hover:text-white'
                      }`}
                    >
                      Laptop ({filteredSystemFonts.length})
                    </button>
                  </div>

                  {/* Font List Scrollable Area */}
                  <div
                    data-no-drag="true"
                    data-no-zoom="true"
                    className="overflow-y-auto max-h-52 flex flex-col gap-1 pr-1 custom-scrollbar overscroll-contain"
                    onWheel={(e) => e.stopPropagation()}
                  >
                    {/* Section 1: Default Fonts */}
                    {(fontTab === 'all' || fontTab === 'default') && filteredDefaultFonts.length > 0 && (
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-neutral-300">
                          <Star className="w-2.5 h-2.5 text-amber-400" />
                          <span>Font Pilihan / Default</span>
                        </div>
                        {filteredDefaultFonts.map((f) => {
                          const isCur =
                            currentFontFamily.toLowerCase() === f.family.toLowerCase() ||
                            currentFontFamily.toLowerCase() === f.name.toLowerCase();
                          return (
                            <button
                              key={f.name}
                              type="button"
                              onClick={() => handleSelectFont(f.family)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-colors ${
                                isCur
                                  ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                                  : 'text-neutral-100 hover:bg-white/15'
                              }`}
                            >
                              <span style={{ fontFamily: f.family }} className="truncate">
                                {f.name}
                              </span>
                              {isCur && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Section 2: Laptop Installed Fonts */}
                    {(fontTab === 'all' || fontTab === 'laptop') && filteredSystemFonts.length > 0 && (
                      <div className="space-y-0.5 pt-1 border-t border-white/10">
                        <div className="flex items-center gap-1 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-neutral-300">
                          <Laptop className="w-2.5 h-2.5 text-cyan-400" />
                          <span>Font Terinstall di Laptop ({filteredSystemFonts.length})</span>
                        </div>
                        {filteredSystemFonts.map((fontName) => {
                          const isCur = currentFontDisplayName.toLowerCase() === fontName.toLowerCase();
                          return (
                            <button
                              key={fontName}
                              type="button"
                              onClick={() => handleSelectFont(`"${fontName}", sans-serif`)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-colors ${
                                isCur
                                  ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                                  : 'text-neutral-100 hover:bg-white/15'
                              }`}
                            >
                              <span style={{ fontFamily: `"${fontName}", sans-serif` }} className="truncate">
                                {fontName}
                              </span>
                              {isCur && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Custom Typed Font Apply Button if not found in list */}
                    {fontSearchQuery.trim() &&
                      filteredDefaultFonts.length === 0 &&
                      filteredSystemFonts.length === 0 && (
                        <div className="p-2 text-center text-xs text-neutral-300">
                          <p className="text-[11px] mb-1.5">Font tidak ada di daftar</p>
                          <button
                            type="button"
                            onClick={() => handleSelectFont(`"${fontSearchQuery.trim()}", sans-serif`)}
                            className="w-full px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            Gunakan Font "{fontSearchQuery.trim()}"
                          </button>
                        </div>
                      )}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Word-Style Font Size Combobox (8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72) */}
            <div ref={sizeMenuRef} className="relative flex items-center" data-no-drag="true" data-no-zoom="true">
              <div className="flex items-center h-6 rounded-md bg-black/45 border border-white/25 overflow-hidden focus-within:border-indigo-400">
                <input
                  type="text"
                  value={sizeInputValue}
                  onChange={(e) => setSizeInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSizeInputCommit();
                    if (e.key === 'Escape') setIsSizeMenuOpen(false);
                  }}
                  onBlur={handleSizeInputCommit}
                  className="w-8 h-full px-1 text-center bg-transparent text-[11px] font-mono text-white focus:outline-none"
                  title="Ukuran Font (Ketik angka lalu tekan Enter)"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsSizeMenuOpen((prev) => !prev);
                    setIsFontMenuOpen(false);
                  }}
                  className="h-full px-1 hover:bg-white/15 border-l border-white/20 text-neutral-300 hover:text-white cursor-pointer"
                  title="Pilih Ukuran Font"
                >
                  <ChevronDown
                    className={`w-2.5 h-2.5 transition-transform duration-150 ${
                      isSizeMenuOpen ? 'rotate-180 text-indigo-300' : ''
                    }`}
                  />
                </button>
              </div>

              {isSizeMenuOpen && (
                <div
                  data-no-drag="true"
                  data-no-zoom="true"
                  style={getSurfaceStyle({ elevated: true, tintHex: theme.baseHex })}
                  className="absolute left-0 top-full mt-1.5 w-16 max-h-52 overflow-y-auto rounded-xl border p-1 z-50 flex flex-col gap-0.5 overscroll-contain shadow-2xl custom-scrollbar"
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  onWheel={(e) => e.stopPropagation()}
                >
                  {WORD_FONT_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        onUpdate({ ...card, fontSize: sz });
                        setSizeInputValue(String(sz));
                        setIsSizeMenuOpen(false);
                      }}
                      className={`px-2 py-1 rounded text-center font-mono text-xs cursor-pointer transition-colors ${
                        currentFontSize === sz
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-neutral-100 hover:bg-white/15'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Header Buttons: Transparent, Color Picker & Delete */}
          <div className="flex items-center gap-1 shrink-0" data-no-drag="true">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdate({ ...card, transparentBg: !isTransparent });
              }}
              className="p-1 rounded-lg text-white/75 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              title={isTransparent ? 'Tampilkan Kotak Background' : 'Mode Teks Transparan'}
            >
              {isTransparent ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-indigo-300" />}
            </button>

            <CardHeaderStyleButtons
              currentAccent={card.accentColor}
              boxStyleMode={card.boxStyleMode || 'glass'}
              glassOpacity={card.glassOpacity ?? 65}
              customColor={card.customColor}
              onUpdateStyle={handleUpdateStyle}
            />

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(card.id);
              }}
              className="p-1 rounded-lg opacity-60 hover:opacity-100 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              title="Hapus Teks"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Row 2: Word Formatting Controls (Bold, Italic, Underline, Strikethrough) & Alignment */}
        <div
          className="flex items-center justify-between gap-1 w-full pt-1 border-t border-white/15"
          data-no-drag="true"
        >
          {/* Bold, Italic, Underline, Strikethrough (Word Style) */}
          <div className="flex items-center gap-0.5 bg-black/40 border border-white/20 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => onUpdate({ ...card, isBold: !card.isBold })}
              className={`p-1 rounded transition-colors cursor-pointer ${
                card.isBold ? 'bg-white text-neutral-950 font-black shadow-sm' : 'text-neutral-200 hover:text-white'
              }`}
              title="Tebal (Bold)"
            >
              <Bold className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => onUpdate({ ...card, isItalic: !card.isItalic })}
              className={`p-1 rounded transition-colors cursor-pointer ${
                card.isItalic ? 'bg-white text-neutral-950 shadow-sm' : 'text-neutral-200 hover:text-white'
              }`}
              title="Miring (Italic)"
            >
              <Italic className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => onUpdate({ ...card, isUnderline: !card.isUnderline })}
              className={`p-1 rounded transition-colors cursor-pointer ${
                card.isUnderline ? 'bg-white text-neutral-950 shadow-sm' : 'text-neutral-200 hover:text-white'
              }`}
              title="Garis Bawah (Underline)"
            >
              <Underline className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => onUpdate({ ...card, isStrikethrough: !card.isStrikethrough })}
              className={`p-1 rounded transition-colors cursor-pointer ${
                card.isStrikethrough ? 'bg-white text-neutral-950 shadow-sm' : 'text-neutral-200 hover:text-white'
              }`}
              title="Coret (Strikethrough)"
            >
              <Strikethrough className="w-3 h-3" />
            </button>
          </div>

          {/* Text Alignment (Left, Center, Right) */}
          <div className="flex items-center gap-0.5 bg-black/40 border border-white/20 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => onUpdate({ ...card, textAlign: 'left' })}
              className={`p-1 rounded transition-colors cursor-pointer ${
                (card.textAlign || 'left') === 'left' ? 'bg-white/25 text-white' : 'text-neutral-300 hover:text-white'
              }`}
              title="Rata Kiri"
            >
              <AlignLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ ...card, textAlign: 'center' })}
              className={`p-1 rounded transition-colors cursor-pointer ${
                card.textAlign === 'center' ? 'bg-white/25 text-white' : 'text-neutral-300 hover:text-white'
              }`}
              title="Rata Tengah"
            >
              <AlignCenter className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ ...card, textAlign: 'right' })}
              className={`p-1 rounded transition-colors cursor-pointer ${
                card.textAlign === 'right' ? 'bg-white/25 text-white' : 'text-neutral-300 hover:text-white'
              }`}
              title="Rata Kanan"
            >
              <AlignRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Text Body */}
      <div className="relative z-10 p-3.5 flex-1 flex flex-col rounded-b-3xl overflow-hidden">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={handleBlur}
          onWheel={(e) => e.stopPropagation()}
          placeholder="Ketik teks di sini..."
          style={{
            fontFamily: currentFontFamily,
            fontSize: `${currentFontSize}px`,
            lineHeight: currentFontSize <= 14 ? '1.5' : currentFontSize <= 24 ? '1.3' : '1.15',
            fontWeight: card.isBold ? '700' : '400',
            fontStyle: card.isItalic ? 'italic' : 'normal',
            textDecoration:
              [card.isUnderline ? 'underline' : '', card.isStrikethrough ? 'line-through' : '']
                .filter(Boolean)
                .join(' ') || 'none',
            textAlign: card.textAlign || 'left',
            color: isTransparent ? card.customColor || '#ffffff' : undefined
          }}
          className={`w-full flex-1 bg-transparent border-0 focus:outline-none resize-none placeholder:text-white/30 ${
            isTransparent ? 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]' : theme.title
          }`}
        />
      </div>
    </div>
  );
};
