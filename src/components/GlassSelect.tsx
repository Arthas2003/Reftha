import React, { useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { useLiquidGlass } from '../utils/liquidGlass';
import { CardAnchoredPopover } from './cards/CardAnchoredPopover';

export interface GlassSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  leading?: React.ReactNode;
}

interface GlassSelectProps {
  value: string;
  options: GlassSelectOption[];
  placeholder?: string;
  headerTitle?: string;
  showCount?: boolean;
  align?: 'left' | 'center' | 'right';
  leadingIcon?: React.ReactNode;
  trailingBadge?: React.ReactNode;
  triggerClassName?: string;
  menuWidthClass?: string;
  emptyText?: string;
  actionArrow?: boolean;
  onChange: (value: string) => void;
}

/**
 * Reusable Reftha-styled Liquid Glass dropdown menu rendered in a portal
 * to replace harsh native OS <select> menus across the app.
 */
export const GlassSelect: React.FC<GlassSelectProps> = ({
  value,
  options,
  placeholder = 'Pilih...',
  headerTitle,
  showCount = false,
  align = 'left',
  leadingIcon,
  trailingBadge,
  triggerClassName = 'h-8 w-full px-3 rounded-xl text-xs',
  menuWidthClass = 'w-60',
  emptyText = 'Belum ada pilihan.',
  actionArrow = false,
  onChange
}) => {
  const { getSurfaceStyle } = useLiquidGlass();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selected = options.find((opt) => opt.value === value);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        className={`flex items-center justify-between gap-2 border transition-colors cursor-pointer ${triggerClassName} ${
          open
            ? 'border-white/25 bg-white/[0.1] text-neutral-100'
            : 'border-white/[0.09] bg-white/[0.04] text-neutral-200 hover:bg-white/[0.08] hover:border-white/[0.18] hover:text-white'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {leadingIcon && <span className="shrink-0 flex items-center">{leadingIcon}</span>}
          <span className={`truncate ${selected ? 'text-neutral-100' : 'text-neutral-400'}`}>
            {selected ? selected.label : placeholder}
          </span>
          {trailingBadge && <span className="shrink-0">{trailingBadge}</span>}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-neutral-100' : ''
          }`}
        />
      </button>

      <CardAnchoredPopover
        isOpen={open}
        anchorRef={triggerRef}
        align={align}
        offset={6}
        onDismiss={() => setOpen(false)}
        style={getSurfaceStyle({ elevated: true })}
        className={`${menuWidthClass} max-w-[calc(100vw-24px)] rounded-2xl border p-1.5 text-neutral-100 shadow-2xl select-none`}
      >
        {headerTitle && (
          <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-white/[0.08]">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
              {headerTitle}
            </span>
            {showCount && (
              <span className="text-[10px] font-mono text-neutral-500">{options.length}</span>
            )}
          </div>
        )}

        {options.length === 0 ? (
          <div className="px-3 py-4 text-center text-[12px] text-neutral-500">{emptyText}</div>
        ) : (
          <div className="max-h-64 overflow-y-auto space-y-0.5 pr-0.5 custom-scrollbar">
            {options.map((opt) => {
              const isSelected = Boolean(value) && opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    onChange(opt.value);
                  }}
                  className={`group/opt flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white/[0.12] text-white'
                      : 'text-neutral-200 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {opt.leading && <span className="shrink-0">{opt.leading}</span>}

                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[12px] ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                      {opt.label}
                    </p>
                    {opt.sublabel && (
                      <p className="text-[10px] text-neutral-400 truncate">{opt.sublabel}</p>
                    )}
                  </div>

                  {isSelected ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                  ) : actionArrow ? (
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-neutral-400 opacity-0 -translate-x-0.5 group-hover/opt:opacity-100 group-hover/opt:translate-x-0 transition-all" />
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </CardAnchoredPopover>
    </>
  );
};
