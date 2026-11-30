import React, { useState, useEffect } from 'react';
import type { BoxStyleMode, CardAccentColor } from '../../types';
import { PRESET_PALETTE, isColorLight, ACCENT_COLOR_MAP, hexToRgba } from '../../utils/bentoTheme';
import { useLiquidGlass } from '../../utils/liquidGlass';
import { CardAnchoredPopover } from './CardAnchoredPopover';
import { GlassColorPicker } from './GlassColorPicker';
import { Check, X, Sparkles, Pipette, Sliders, Plus, Trash2, ChevronDown } from 'lucide-react';

const CUSTOM_PALETTE_KEY = 'reftha_custom_palette_v1';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  currentMode?: BoxStyleMode;
  currentOpacity?: number;
  currentColor?: string;
  currentAccent?: CardAccentColor;
  align?: 'center' | 'right';
  onChange: (updates: {
    boxStyleMode: BoxStyleMode;
    glassOpacity: number;
    customColor: string;
    accentColor: CardAccentColor;
  }) => void;
}

export const CardColorPickerMenu: React.FC<Props> = ({
  isOpen,
  onClose,
  anchorRef,
  currentMode = 'glass',
  currentOpacity = 65,
  currentColor,
  currentAccent = 'default',
  align = 'center',
  onChange
}) => {
  const { settings, updateSettings, getSurfaceStyle } = useLiquidGlass();

  const [customColors, setCustomColors] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_PALETTE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [addFeedback, setAddFeedback] = useState(false);
  const [showCustomPicker, setShowCustomPicker] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_PALETTE_KEY, JSON.stringify(customColors));
    } catch (e) {
      console.error('Failed to save custom palette:', e);
    }
  }, [customColors]);

  if (!isOpen) return null;

  const selectedHex =
    currentColor || (currentAccent && ACCENT_COLOR_MAP[currentAccent]) || '#8b5cf6';
  const mode: BoxStyleMode = settings.mode === 'liquid-glass' ? 'glass' : (currentMode || 'solid');
  const opacity = currentOpacity !== undefined ? currentOpacity : 65;

  const handleGlobalModeChange = (newMode: 'liquid-glass' | 'solid-matte') => {
    updateSettings({ mode: newMode });
    onChange({
      boxStyleMode: newMode === 'liquid-glass' ? 'glass' : 'solid',
      glassOpacity: opacity,
      customColor: selectedHex,
      accentColor: currentAccent
    });
  };

  const handleOpacityChange = (newOpacity: number) => {
    onChange({
      boxStyleMode: mode,
      glassOpacity: newOpacity,
      customColor: selectedHex,
      accentColor: currentAccent
    });
  };

  const handleColorSelect = (hex: string) => {
    let matchedAccent: CardAccentColor = 'default';
    for (const [key, val] of Object.entries(ACCENT_COLOR_MAP)) {
      if (val.toLowerCase() === hex.toLowerCase()) {
        matchedAccent = key as CardAccentColor;
        break;
      }
    }
    onChange({
      boxStyleMode: mode,
      glassOpacity: opacity,
      customColor: hex,
      accentColor: matchedAccent
    });
  };

  const handleAddCustomColor = () => {
    const formattedHex = selectedHex.toUpperCase();
    if (!customColors.includes(formattedHex)) {
      setCustomColors((prev) => [...prev, formattedHex]);
      setAddFeedback(true);
      setTimeout(() => setAddFeedback(false), 1500);
    }
  };

  const handleRemoveCustomColor = (hexToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCustomColors((prev) => prev.filter((c) => c !== hexToRemove));
  };

  return (
    <CardAnchoredPopover
      isOpen={isOpen}
      anchorRef={anchorRef}
      align={align}
      offset={align === 'right' ? 8 : 10}
      onDismiss={onClose}
      className="w-80 max-w-[calc(100vw-24px)] rounded-2xl p-4 text-neutral-100 select-none pointer-events-auto border shadow-2xl"
      style={getSurfaceStyle({ elevated: true, tintHex: selectedHex })}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/15">
        <div className="flex items-center gap-2">
          <div
            className="w-5 h-5 rounded-full flex items-center justify-center border border-white/40 shadow-sm"
            style={{ backgroundColor: selectedHex }}
          >
            <Sparkles className="w-3 h-3 text-white drop-shadow" />
          </div>
          <span className="text-xs font-bold tracking-wider text-white uppercase">
            Warna Kartu & Estetika
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-neutral-300 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
          title="Tutup (Esc)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-3.5">
        {/* 1. Global App Aesthetic Segmented Toggle */}
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-300 block">
            Estetika Aplikasi (Global)
          </span>
          <div className="relative flex p-1 bg-black/50 rounded-xl border border-white/15 select-none shadow-inner">
            <div
              className="absolute top-1 bottom-1 rounded-lg transition-all duration-200 shadow-lg"
              style={{
                left: settings.mode === 'solid-matte' ? '4px' : 'calc(50% + 2px)',
                width: 'calc(50% - 6px)',
                background:
                  settings.mode === 'liquid-glass'
                    ? `linear-gradient(135deg, ${hexToRgba(selectedHex, 0.9)}, rgba(99, 102, 241, 0.85))`
                    : '#3f3f46',
                boxShadow:
                  settings.mode === 'liquid-glass'
                    ? `inset 0 1px 1px rgba(255,255,255,0.45), 0 0 14px ${hexToRgba(selectedHex, 0.5)}`
                    : 'inset 0 1px 1px rgba(255,255,255,0.2)'
              }}
            />
            <button
              type="button"
              onClick={() => handleGlobalModeChange('solid-matte')}
              className={`relative z-10 flex-1 py-1.5 text-xs font-bold text-center transition-colors cursor-pointer ${
                settings.mode === 'solid-matte' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              Solid Matte
            </button>
            <button
              type="button"
              onClick={() => handleGlobalModeChange('liquid-glass')}
              className={`relative z-10 flex-1 py-1.5 text-xs font-bold text-center transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                settings.mode === 'liquid-glass' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Liquid Glass</span>
            </button>
          </div>
        </div>

        {/* 2. Card Tint Intensity (0% - 100%) */}
        {settings.mode === 'liquid-glass' && (
          <div className="space-y-1.5 p-2.5 rounded-xl bg-white/[0.05] border border-white/15">
            <div className="flex justify-between items-center text-xs">
              <span className="text-[11px] font-semibold text-neutral-200 flex items-center gap-1.5">
                <Sliders className="w-3 h-3 text-indigo-300" />
                <span>Intensitas Tinta Kartu</span>
              </span>
              <span
                className="font-mono font-bold text-white px-2 py-0.5 rounded-md border text-[11px]"
                style={{
                  backgroundColor: hexToRgba(selectedHex, 0.28),
                  borderColor: hexToRgba(selectedHex, 0.6)
                }}
              >
                {opacity}%
              </span>
            </div>

            <input
              type="range"
              min="0"
              max="100"
              value={opacity}
              onChange={(e) => handleOpacityChange(Number(e.target.value))}
              className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-indigo-400"
              style={{
                background: `linear-gradient(90deg, rgba(255,255,255,0.08) 0%, ${selectedHex} 100%)`
              }}
            />

            <div className="flex justify-between items-center pt-0.5">
              {[0, 25, 50, 75, 100].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleOpacityChange(val)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                    opacity === val
                      ? 'bg-white/20 text-white font-bold border border-white/30'
                      : 'text-neutral-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 3. Color Palette Swatches */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-200">
            <span>Warna Aksen Kartu</span>
            <span className="text-[10px] text-neutral-400 font-mono">
              {PRESET_PALETTE.length + customColors.length} Shades
            </span>
          </div>

          <div className="grid grid-cols-6 gap-2">
            {/* Presets */}
            {PRESET_PALETTE.map((p) => {
              const isSelected = selectedHex.toLowerCase() === p.hex.toLowerCase();
              const light = isColorLight(p.hex);
              return (
                <button
                  key={p.hex}
                  type="button"
                  onClick={() => handleColorSelect(p.hex)}
                  title={p.name}
                  className={`w-8 h-8 rounded-full transition-transform duration-150 flex items-center justify-center hover:scale-110 cursor-pointer ${
                    isSelected ? 'scale-110 ring-2 ring-white shadow-lg' : 'hover:ring-1 hover:ring-white/60'
                  }`}
                  style={{
                    background: `radial-gradient(circle at 30% 30%, rgba(255,255,255,0.55), ${p.hex} 65%)`,
                    boxShadow: isSelected
                      ? `0 0 14px ${p.hex}, inset 0 1px 2px rgba(255,255,255,0.6)`
                      : `0 2px 6px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.4)`
                  }}
                >
                  {isSelected && (
                    <Check
                      className={`w-3.5 h-3.5 stroke-[3] ${
                        light ? 'text-neutral-950' : 'text-white drop-shadow'
                      }`}
                    />
                  )}
                </button>
              );
            })}

            {/* User Custom Saved Colors */}
            {customColors.map((hex) => {
              const isSelected = selectedHex.toLowerCase() === hex.toLowerCase();
              const light = isColorLight(hex);
              return (
                <div key={hex} className="relative group/custom">
                  <button
                    type="button"
                    onClick={() => handleColorSelect(hex)}
                    title={`Custom: ${hex}`}
                    className={`w-8 h-8 rounded-full transition-transform duration-150 flex items-center justify-center hover:scale-110 cursor-pointer ${
                      isSelected ? 'scale-110 ring-2 ring-white shadow-lg' : 'hover:ring-1 hover:ring-white/60'
                    }`}
                    style={{
                      background: `radial-gradient(circle at 30% 30%, rgba(255,255,255,0.55), ${hex} 65%)`,
                      boxShadow: isSelected
                        ? `0 0 14px ${hex}, inset 0 1px 2px rgba(255,255,255,0.6)`
                        : `0 2px 6px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.4)`
                    }}
                  >
                    {isSelected && (
                      <Check
                        className={`w-3.5 h-3.5 stroke-[3] ${
                          light ? 'text-neutral-950' : 'text-white drop-shadow'
                        }`}
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleRemoveCustomColor(hex, e)}
                    className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-red-600 text-white flex items-center justify-center opacity-0 group-hover/custom:opacity-100 transition-opacity shadow cursor-pointer"
                    title="Hapus dari palet"
                  >
                    <Trash2 className="w-2 h-2" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Custom Color Input & Add to Palette Button */}
          <div className="pt-2 border-t border-white/10 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-neutral-300 flex items-center gap-1.5">
                <Pipette className="w-3.5 h-3.5 text-indigo-300" />
                <span>Custom Hex:</span>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomPicker((prev) => !prev)}
                  aria-expanded={showCustomPicker}
                  title="Buka / tutup pemilih warna custom"
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border cursor-pointer transition-colors ${
                    showCustomPicker
                      ? 'bg-white/20 border-white/35'
                      : 'bg-white/10 hover:bg-white/15 border-white/20'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/35 shadow-sm"
                    style={{ backgroundColor: selectedHex.startsWith('#') ? selectedHex : '#8b5cf6' }}
                  />
                  <span className="font-mono text-[10px] text-white font-bold uppercase">
                    {selectedHex}
                  </span>
                  <ChevronDown
                    className={`w-3 h-3 text-neutral-300 transition-transform duration-150 ${
                      showCustomPicker ? 'rotate-180 text-white' : ''
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={handleAddCustomColor}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer border ${
                    addFeedback
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-500 border-indigo-400/60 text-white shadow-md'
                  }`}
                  title="Simpan ke palet"
                >
                  {addFeedback ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Tersimpan!</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" />
                      <span>Simpan</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {showCustomPicker && (
              <GlassColorPicker
                value={selectedHex.startsWith('#') ? selectedHex : '#8b5cf6'}
                onChange={handleColorSelect}
              />
            )}
          </div>
        </div>
      </div>
    </CardAnchoredPopover>
  );
};
