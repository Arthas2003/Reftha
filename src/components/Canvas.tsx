import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import type {
  CanvasCard,
  CanvasTool,
  YouTubeCardData,
  ImageCardData,
  NoteCardData,
  ColorCardData,
  TextCardData
} from '../types';
import { YouTubeCard } from './cards/YouTubeCard';
import { ImageCard } from './cards/ImageCard';
import { NoteCard } from './cards/NoteCard';
import { ColorSwatchCard } from './cards/ColorSwatchCard';
import { TextCard } from './cards/TextCard';
import { buildCardFromText, buildImageCard, extractImageUrlFromHtml } from '../utils/capture';
import { createCloudId } from '../utils/cloudSync';
import {
  calculateDragSnap,
  calculateResizeSnap,
  calculateAspectLockedResizeSnap,
  resolveCardShapeChange,
  resolveAllOverlaps,
  doCardsOverlap,
  BENTO_GAP,
  type SnapLine,
  type ResizeHandle,
  type AspectLockSpec
} from '../utils/snapping';
import { NotesSidePanel } from './NotesSidePanel';
import { ImageViewerModal, type ImageViewerTarget } from './ImageViewerModal';
import { Group, Ungroup, Lock, Unlock, Trash2, Layers, Check, StickyNote } from 'lucide-react';
import { useLiquidGlass } from '../utils/liquidGlass';

interface Props {
  cards: CanvasCard[];
  onUpdateCard: (card: CanvasCard) => void;
  onUpdateCards?: (cards: CanvasCard[]) => void;
  onDeleteCard: (id: string) => void;
  onDeleteCards?: (ids: string[]) => void;
  onAddCard: (card: CanvasCard) => void;
  onPushUndoSnapshot?: (snapshotCards?: CanvasCard[]) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  viewport: { x: number; y: number; zoom: number };
  onViewportChange: (vp: { x: number; y: number; zoom: number }) => void;
  searchQuery: string;
  activeTool: CanvasTool;
  onSelectTool: (tool: CanvasTool) => void;
}

const getCardWidth = (card: CanvasCard): number => card.width || 280;

const getCardHeight = (card: CanvasCard): number => {
  if (card.height && card.height > 0) return card.height;
  if (card.bentoShape === '1x1') return 280;
  if (card.bentoShape === '2x1') return 280;
  if (card.bentoShape === '1x2') return 576;
  if (card.bentoShape === '2x2') return 576;
  switch (card.type) {
    case 'youtube':
      return 360;
    case 'image':
      return 280;
    case 'note':
      return 220;
    case 'color':
      return 180;
    case 'text':
      return 140;
    default:
      return 280;
  }
};

export const Canvas: React.FC<Props> = ({
  cards,
  onUpdateCard,
  onUpdateCards,
  onDeleteCard,
  onDeleteCards,
  onAddCard,
  onPushUndoSnapshot,
  onUndo,
  onRedo,
  viewport,
  onViewportChange,
  searchQuery,
  activeTool,
  onSelectTool
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { getSurfaceStyle } = useLiquidGlass();

  // Snapshot taken before drag or resize begins (to record single clean undo state upon mouse up)
  const interactionSnapshotRef = useRef<CanvasCard[] | null>(null);

  // Snapshot of cards at start of resize for elastic multi-box pushing & resizing
  const initialCardsSnapshotRef = useRef<Map<string, CanvasCard>>(new Map());

  // Snapshot of initial card positions when dragging one or multiple cards
  const dragInitialPositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const dragSessionRef = useRef<{
    cardId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  // Canvas Panning State
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [isSpacePressed, setIsSpacePressed] = useState(false);

  // Multi-Card Selection & Dragging State
  const [selectedCardIds, setSelectedCardIds] = useState<Set<string>>(new Set());
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  // Marquee / Drag Selection Box State (in Screen Coordinates for 100% pixel-perfect cursor tracking)
  const [isMarqueeSelecting, setIsMarqueeSelecting] = useState(false);
  const [marqueeStartScreen, setMarqueeStartScreen] = useState({ x: 0, y: 0 });
  const [marqueeCurrentScreen, setMarqueeCurrentScreen] = useState({ x: 0, y: 0 });

  // Right-Click Context Menu State
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  // Card Note Popover & Right-Side Notes Drawer & Image Viewer State
  const [notePopoverCardId, setNotePopoverCardId] = useState<string | null>(null);
  const [sideNoteCardId, setSideNoteCardId] = useState<string | null>(null);
  const [imageViewerTarget, setImageViewerTarget] = useState<ImageViewerTarget | null>(null);

  // Newly created text card ID for auto-focusing
  const [newlyCreatedTextId, setNewlyCreatedTextId] = useState<string | null>(null);

  // Card Freeform / Aspect-Locked Resizing State
  const [resizingCardId, setResizingCardId] = useState<string | null>(null);
  const [resizeHandle, setResizeHandle] = useState<ResizeHandle | null>(null);
  const [resizeStart, setResizeStart] = useState<{
    mouseX: number;
    mouseY: number;
    initialX: number;
    initialY: number;
    initialWidth: number;
    initialHeight: number;
    lockedMediaAspect?: AspectLockSpec;
  }>({ mouseX: 0, mouseY: 0, initialX: 0, initialY: 0, initialWidth: 0, initialHeight: 0 });

  // Magnetic Snapping Guide Lines
  const [snapLines, setSnapLines] = useState<SnapLine[]>([]);

  // Helper: Expand a set of card IDs to include all members of their groups
  const expandWithGroups = useCallback(
    (ids: Iterable<string>): Set<string> => {
      const result = new Set<string>(ids);
      const groupIds = new Set<string>();
      for (const id of result) {
        const c = cards.find((card) => card.id === id);
        if (c?.groupId) {
          groupIds.add(c.groupId);
        }
      }
      if (groupIds.size > 0) {
        for (const c of cards) {
          if (c.groupId && groupIds.has(c.groupId)) {
            result.add(c.id);
          }
        }
      }
      return result;
    },
    [cards]
  );

  // Compute group bounding boxes for visual rendering on canvas
  const groupBoundsList = useMemo(() => {
    const groups = new Map<string, CanvasCard[]>();
    for (const c of cards) {
      if (c.groupId) {
        const arr = groups.get(c.groupId) || [];
        arr.push(c);
        groups.set(c.groupId, arr);
      }
    }

    const list: Array<{
      groupId: string;
      x: number;
      y: number;
      width: number;
      height: number;
      count: number;
      locked: boolean;
      isSelected: boolean;
    }> = [];

    for (const [groupId, members] of groups.entries()) {
      if (members.length === 0) continue;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let allLocked = true;
      let anySelected = false;

      for (const m of members) {
        const w = getCardWidth(m);
        const h = getCardHeight(m);
        if (m.x < minX) minX = m.x;
        if (m.y < minY) minY = m.y;
        if (m.x + w > maxX) maxX = m.x + w;
        if (m.y + h > maxY) maxY = m.y + h;
        if (!m.locked) allLocked = false;
        if (selectedCardIds.has(m.id)) anySelected = true;
      }

      const pad = 14;
      list.push({
        groupId,
        x: minX - pad,
        y: minY - pad,
        width: maxX - minX + pad * 2,
        height: maxY - minY + pad * 2,
        count: members.length,
        locked: allLocked,
        isSelected: anySelected
      });
    }

    return list;
  }, [cards, selectedCardIds]);

  // Unified multi-selection outer bounding box (hidden when selection is a single group, since groupBoundsList already renders the group frame)
  const multiSelectionBounds = useMemo(() => {
    if (selectedCardIds.size <= 1) return null;

    const selectedList = cards.filter((c) => selectedCardIds.has(c.id));
    if (selectedList.length <= 1) return null;

    // If all selected cards belong to the exact same group, let groupBoundsList render the single unified frame (prevents double-box / trailing box artifact)
    const firstGroupId = selectedList[0].groupId;
    if (firstGroupId && selectedList.every((c) => c.groupId === firstGroupId)) {
      return null;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const c of selectedList) {
      const w = getCardWidth(c);
      const h = getCardHeight(c);
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x + w > maxX) maxX = c.x + w;
      if (c.y + h > maxY) maxY = c.y + h;
    }

    if (minX === Infinity) return null;
    const pad = 12;
    return {
      x: minX - pad,
      y: minY - pad,
      width: maxX - minX + pad * 2,
      height: maxY - minY + pad * 2,
      count: selectedList.length
    };
  }, [cards, selectedCardIds]);

  // Actions: Group, Ungroup, Lock/Unlock, Delete Selected
  const selectedCards = useMemo(
    () => cards.filter((c) => selectedCardIds.has(c.id)),
    [cards, selectedCardIds]
  );

  const canGroup = useMemo(() => {
    if (selectedCards.length < 2) return false;
    const firstGroup = selectedCards[0].groupId;
    if (!firstGroup) return true;
    const allSameGroup = selectedCards.every((c) => c.groupId === firstGroup);
    return !allSameGroup;
  }, [selectedCards]);

  const canUngroup = useMemo(
    () => selectedCards.some((c) => Boolean(c.groupId)),
    [selectedCards]
  );

  const isSelectionLocked = useMemo(
    () => selectedCards.length > 0 && selectedCards.every((c) => Boolean(c.locked)),
    [selectedCards]
  );

  const handleGroupSelected = useCallback(() => {
    if (selectedCards.length < 2 || !onUpdateCards) return;
    onPushUndoSnapshot?.(cards);
    const newGroupId = createCloudId('grp');
    const updated = selectedCards.map((c) => ({ ...c, groupId: newGroupId }));
    onUpdateCards(updated);
    setContextMenu(null);
  }, [selectedCards, onUpdateCards, onPushUndoSnapshot, cards]);

  const handleUngroupSelected = useCallback(() => {
    if (!canUngroup || !onUpdateCards) return;
    onPushUndoSnapshot?.(cards);
    const targetGroupIds = new Set(
      selectedCards.map((c) => c.groupId).filter((g): g is string => Boolean(g))
    );
    const updated = cards
      .filter((c) => selectedCardIds.has(c.id) || (c.groupId && targetGroupIds.has(c.groupId)))
      .map((c) => ({ ...c, groupId: undefined }));
    onUpdateCards(updated);
    setContextMenu(null);
  }, [canUngroup, selectedCards, selectedCardIds, cards, onUpdateCards, onPushUndoSnapshot]);

  const handleToggleLockSelected = useCallback(() => {
    if (selectedCards.length === 0 || !onUpdateCards) return;
    onPushUndoSnapshot?.(cards);
    const nextLocked = !isSelectionLocked;
    const expandedIds = expandWithGroups(selectedCardIds);
    const updated = cards
      .filter((c) => expandedIds.has(c.id))
      .map((c) => ({ ...c, locked: nextLocked }));
    onUpdateCards(updated);
    setContextMenu(null);
  }, [selectedCards, isSelectionLocked, selectedCardIds, expandWithGroups, cards, onUpdateCards, onPushUndoSnapshot]);

  const handleDeleteSelected = useCallback(() => {
    const unlockedIds = selectedCards.filter((c) => !c.locked).map((c) => c.id);
    if (unlockedIds.length === 0) return;
    onPushUndoSnapshot?.(cards);
    if (onDeleteCards) {
      onDeleteCards(unlockedIds);
    } else {
      unlockedIds.forEach((id) => onDeleteCard(id));
    }
    setSelectedCardIds(new Set());
    setContextMenu(null);
  }, [selectedCards, onDeleteCards, onDeleteCard, onPushUndoSnapshot, cards]);

  // Keyboard shortcuts for tools (V, H, T), Spacebar pan, Group (Ctrl+G), Ungroup (Ctrl+Shift+G), Lock (Ctrl+L)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if (e.key === 'Escape') {
        setContextMenu(null);
        if (!isTyping) {
          setSelectedCardIds(new Set());
          onSelectTool('select');
        }
        return;
      }

      if (isTyping) return;

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setIsSpacePressed(true);
        return;
      }

      // Undo: Ctrl+Z / Cmd+Z (without Shift)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!isTyping) {
          e.preventDefault();
          onUndo?.();
          return;
        }
      }

      // Redo: Ctrl+Y / Cmd+Y or Ctrl+Shift+Z / Cmd+Shift+Z
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        if (!isTyping) {
          e.preventDefault();
          onRedo?.();
          return;
        }
      }

      // Group: Ctrl+G / Cmd+G, Ungroup: Ctrl+Shift+G
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          handleUngroupSelected();
        } else {
          handleGroupSelected();
        }
        return;
      }

      // Lock / Unlock: Ctrl+L / Cmd+L
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleToggleLockSelected();
        return;
      }

      // Delete selected cards: 'Delete' or 'Backspace'
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isTyping) {
        if (selectedCardIds.size > 0) {
          e.preventDefault();
          handleDeleteSelected();
          return;
        }
      }

      // Tool shortcuts
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key.toLowerCase() === 'v') {
          onSelectTool('select');
        } else if (e.key.toLowerCase() === 'h') {
          onSelectTool('hand');
        } else if (e.key.toLowerCase() === 't') {
          onSelectTool('text');
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    onSelectTool,
    onUndo,
    onRedo,
    handleGroupSelected,
    handleUngroupSelected,
    handleToggleLockSelected,
    handleDeleteSelected,
    selectedCardIds.size
  ]);

  // Convert client screen coordinates to canvas coordinates with 100% precision
  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      return {
        x: (clientX - viewport.x) / viewport.zoom,
        y: (clientY - viewport.y) / viewport.zoom
      };
    },
    [viewport]
  );

  // Right-Click Context Menu Handler
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const target = e.target as HTMLElement;
    const cardElement = target.closest('[data-card-id]');
    const groupElement = target.closest('[data-group-id]');

    if (cardElement) {
      const cardId = cardElement.getAttribute('data-card-id');
      if (cardId) {
        if (!selectedCardIds.has(cardId)) {
          setSelectedCardIds(expandWithGroups([cardId]));
        }
        setContextMenu({ x: e.clientX, y: e.clientY });
        return;
      }
    }

    if (groupElement) {
      const groupId = groupElement.getAttribute('data-group-id');
      if (groupId) {
        const groupMemberIds = cards.filter((c) => c.groupId === groupId).map((c) => c.id);
        setSelectedCardIds(new Set(groupMemberIds));
        setContextMenu({ x: e.clientX, y: e.clientY });
        return;
      }
    }

    if (selectedCardIds.size > 0) {
      setContextMenu({ x: e.clientX, y: e.clientY });
    } else {
      setContextMenu(null);
    }
  };

  // Mouse Down (Handles Handtool Pan vs Text Creation vs Resize vs Card/Group Drag vs Marquee Selection)
  const handleMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;

    // Close context menu if clicking outside it
    if (!target.closest('[data-context-menu]')) {
      setContextMenu(null);
    } else {
      return;
    }

    // Middle mouse button OR Handtool OR holding Spacebar -> Pan the canvas immediately
    const isHandMode = activeTool === 'hand' || isSpacePressed || e.button === 1;
    if (isHandMode && (e.button === 0 || e.button === 1)) {
      e.preventDefault();
      setIsPanning(true);
      setPanStart({ x: e.clientX - viewport.x, y: e.clientY - viewport.y });
      return;
    }

    // Ignore right-click in mouseDown (handled by onContextMenu)
    if (e.button !== 0) return;

    // 0. If Text Tool is active, clicking on canvas creates a new Text Card at cursor position
    if (activeTool === 'text') {
      onPushUndoSnapshot?.(cards);
      const pos = screenToCanvas(e.clientX, e.clientY);
      const newTextId = createCloudId('text');
      const newTextCard: TextCardData = {
        id: newTextId,
        type: 'text',
        x: Math.round(pos.x - 40),
        y: Math.round(pos.y - 24),
        width: 360,
        height: 160,
        bentoShape: 'custom',
        accentColor: 'default',
        boxStyleMode: 'glass',
        glassOpacity: 65,
        customColor: '#8b5cf6',
        title: 'Canvas Text',
        text: 'Teks Baru',
        fontFamily: 'Calibri, "Segoe UI", sans-serif',
        fontSize: 16,
        isBold: false,
        isItalic: false,
        isUnderline: false,
        isStrikethrough: false,
        textAlign: 'left',
        transparentBg: false,
        tags: ['Text'],
        createdAt: Date.now()
      };
      onAddCard(newTextCard);
      setSelectedCardIds(new Set([newTextId]));
      setNewlyCreatedTextId(newTextId);
      onSelectTool('select');
      return;
    }

    // 1. Check if user clicked a resize handle
    const resizeHandleEl = target.closest('[data-resize-handle]') as HTMLElement | null;
    const cardElement = target.closest('[data-card-id]');

    if (resizeHandleEl && cardElement) {
      e.stopPropagation();
      const cardId = cardElement.getAttribute('data-card-id');
      const card = cards.find((c) => c.id === cardId);
      if (card && !card.locked) {
        interactionSnapshotRef.current = cards.map((c) => ({ ...c }));
        setSelectedCardIds(expandWithGroups([card.id]));
        setResizingCardId(card.id);
        const handleType = (resizeHandleEl.getAttribute('data-resize-handle') || 'se') as ResizeHandle;
        setResizeHandle(handleType);

        const cardEl = cardElement as HTMLElement;
        const domW = cardEl.offsetWidth || getCardWidth(card);
        const domH = cardEl.offsetHeight || getCardHeight(card);

        let lockedMediaAspect: AspectLockSpec | undefined;
        if (card.type === 'image' || card.type === 'youtube') {
          const mediaEl = cardEl.querySelector('[data-media-box="true"]') as HTMLElement | null;
          const mediaAttr = mediaEl?.getAttribute('data-media-aspect');
          const parsedAttr = mediaAttr ? Number(mediaAttr) : NaN;
          const ratio =
            card.aspectRatio ||
            (Number.isFinite(parsedAttr) && parsedAttr > 0 ? parsedAttr : undefined) ||
            (card.type === 'youtube' ? 16 / 9 : domW / Math.max(domH, 1));
          const hPad = mediaEl && mediaEl.offsetWidth > 0 ? domW - mediaEl.offsetWidth : 24;
          const vChrome =
            mediaEl && mediaEl.offsetHeight > 0
              ? domH - mediaEl.offsetHeight
              : card.type === 'youtube'
              ? 186
              : 152;
          lockedMediaAspect = { ratio, hPad, vChrome };
        }

        setResizeStart({
          mouseX: e.clientX,
          mouseY: e.clientY,
          initialX: card.x,
          initialY: card.y,
          initialWidth: domW,
          initialHeight: domH,
          lockedMediaAspect
        });

        const snapshot = new Map<string, CanvasCard>();
        cards.forEach((c) => {
          snapshot.set(c.id, {
            ...c,
            width: getCardWidth(c),
            height: getCardHeight(c)
          });
        });
        initialCardsSnapshotRef.current = snapshot;
        return;
      }
    }

    // 1.5 Check if clicking an interactive control (button, slider, color menu, link, input) inside a card
    const interactiveEl = target.closest('button, input, textarea, select, a, label, [data-no-drag]');
    if (interactiveEl && cardElement) {
      const cardId = cardElement.getAttribute('data-card-id');
      if (cardId && !selectedCardIds.has(cardId)) {
        setSelectedCardIds(expandWithGroups([cardId]));
      }
      return;
    }

    // 2. Check if clicking a Group Frame header/border
    const groupElement = target.closest('[data-group-id]');
    if (groupElement && !cardElement) {
      const groupId = groupElement.getAttribute('data-group-id');
      if (groupId) {
        const groupMembers = cards.filter((c) => c.groupId === groupId);
        if (groupMembers.length > 0) {
          const memberIds = new Set(groupMembers.map((c) => c.id));
          setSelectedCardIds(memberIds);
          const primary = groupMembers.find((c) => !c.locked);
          if (primary) {
            interactionSnapshotRef.current = cards.map((c) => ({ ...c }));
            const initPos = new Map<string, { x: number; y: number }>();
            groupMembers.forEach((c) => {
              if (!c.locked) {
                initPos.set(c.id, { x: c.x, y: c.y });
              }
            });
            dragInitialPositionsRef.current = initPos;
            const offsetX = e.clientX - (primary.x * viewport.zoom + viewport.x);
            const offsetY = e.clientY - (primary.y * viewport.zoom + viewport.y);
            dragSessionRef.current = { cardId: primary.id, offsetX, offsetY };
            setDraggingCardId(primary.id);
            setDragOffset({ x: offsetX, y: offsetY });
          }
          return;
        }
      }
    }

    // 3. Check if clicking inside a card (handle or card body)
    if (cardElement) {
      const cardId = cardElement.getAttribute('data-card-id');
      const card = cards.find((c) => c.id === cardId);
      if (card) {
        let nextSelection: Set<string>;
        const cardGroupIds = expandWithGroups([card.id]);

        if (e.shiftKey) {
          nextSelection = new Set(selectedCardIds);
          if (nextSelection.has(card.id)) {
            cardGroupIds.forEach((id) => nextSelection.delete(id));
          } else {
            cardGroupIds.forEach((id) => nextSelection.add(id));
          }
          setSelectedCardIds(nextSelection);
        } else if (selectedCardIds.has(card.id)) {
          nextSelection = expandWithGroups(selectedCardIds);
          setSelectedCardIds(nextSelection);
        } else {
          nextSelection = cardGroupIds;
          setSelectedCardIds(nextSelection);
        }

        // Start dragging if card is not locked (either via .handle or anywhere on card in select mode)
        const handleElement = target.closest('.handle');
        if (!card.locked && (handleElement || activeTool === 'select')) {
          interactionSnapshotRef.current = cards.map((c) => ({ ...c }));
          const initPos = new Map<string, { x: number; y: number }>();
          cards.forEach((c) => {
            if (nextSelection.has(c.id) && !c.locked) {
              initPos.set(c.id, { x: c.x, y: c.y });
            }
          });
          dragInitialPositionsRef.current = initPos;
          const offsetX = e.clientX - (card.x * viewport.zoom + viewport.x);
          const offsetY = e.clientY - (card.y * viewport.zoom + viewport.y);
          dragSessionRef.current = { cardId: card.id, offsetX, offsetY };
          setDraggingCardId(card.id);
          setDragOffset({ x: offsetX, y: offsetY });
        }
        return;
      }
    }

    // 4. Clicked on empty canvas in Select ('Cursor') mode -> Start Marquee Drag Selection Box!
    if (activeTool === 'select') {
      if (!e.shiftKey) {
        setSelectedCardIds(new Set());
      }
      setIsMarqueeSelecting(true);
      setMarqueeStartScreen({ x: e.clientX, y: e.clientY });
      setMarqueeCurrentScreen({ x: e.clientX, y: e.clientY });
    }
  };

  // High-performance RAF throttle for 120fps smooth drag, resize & marquee selection
  const rafRef = useRef<number | null>(null);
  const pendingMousePos = useRef<{ clientX: number; clientY: number } | null>(null);

  const processMouseMove = useCallback(() => {
    if (!pendingMousePos.current) return;
    const { clientX, clientY } = pendingMousePos.current;

    if (resizingCardId && resizeHandle) {
      const card = cards.find((c) => c.id === resizingCardId);
      if (card && !card.locked) {
        const dx = (clientX - resizeStart.mouseX) / viewport.zoom;
        const dy = (clientY - resizeStart.mouseY) / viewport.zoom;

        const hasW = resizeHandle.includes('w');
        const hasE = resizeHandle.includes('e');
        const hasN = resizeHandle.includes('n');
        const hasS = resizeHandle.includes('s');

        const activeInit = {
          id: card.id,
          x: resizeStart.initialX,
          y: resizeStart.initialY,
          width: resizeStart.initialWidth,
          height: resizeStart.initialHeight
        };

        const BENTO_GAP = 16;
        const MIN_CARD_WIDTH = 180;
        const MIN_CARD_HEIGHT = 110;

        const findCascadeLevels = (
          activeId: string,
          direction: 'east' | 'west' | 'south' | 'north',
          tolerance = 36
        ): string[][] => {
          const levels: string[][] = [];
          const visited = new Set<string>([activeId]);
          let currentLevel = [activeId];

          while (currentLevel.length > 0) {
            const nextLevel: string[] = [];

            for (const curId of currentLevel) {
              const curCard = initialCardsSnapshotRef.current.get(curId);
              if (!curCard) continue;

              const curW = curCard.width || 280;
              const curH = curCard.height || 280;

              for (const [otherId, otherCard] of initialCardsSnapshotRef.current.entries()) {
                if (visited.has(otherId) || otherCard.locked) continue;
                const otherW = otherCard.width || 280;
                const otherH = otherCard.height || 280;

                let isAdj = false;
                if (direction === 'east') {
                  const vOverlap =
                    Math.min(curCard.y + curH, otherCard.y + otherH) - Math.max(curCard.y, otherCard.y);
                  if (vOverlap > 0 && Math.abs(otherCard.x - (curCard.x + curW + BENTO_GAP)) <= tolerance) {
                    isAdj = true;
                  }
                } else if (direction === 'west') {
                  const vOverlap =
                    Math.min(curCard.y + curH, otherCard.y + otherH) - Math.max(curCard.y, otherCard.y);
                  if (vOverlap > 0 && Math.abs(curCard.x - (otherCard.x + otherW + BENTO_GAP)) <= tolerance) {
                    isAdj = true;
                  }
                } else if (direction === 'south') {
                  const hOverlap =
                    Math.min(curCard.x + curW, otherCard.x + otherW) - Math.max(curCard.x, otherCard.x);
                  if (hOverlap > 0 && Math.abs(otherCard.y - (curCard.y + curH + BENTO_GAP)) <= tolerance) {
                    isAdj = true;
                  }
                } else if (direction === 'north') {
                  const hOverlap =
                    Math.min(curCard.x + curW, otherCard.x + otherW) - Math.max(curCard.x, otherCard.x);
                  if (hOverlap > 0 && Math.abs(curCard.y - (otherCard.y + otherH + BENTO_GAP)) <= tolerance) {
                    isAdj = true;
                  }
                }

                if (isAdj) {
                  visited.add(otherId);
                  nextLevel.push(otherId);
                }
              }
            }

            if (nextLevel.length > 0) {
              levels.push(nextLevel);
              currentLevel = nextLevel;
            } else {
              break;
            }
          }

          return levels;
        };

        const lockedSpec = resizeStart.lockedMediaAspect;
        const mayPushE = hasE || (Boolean(lockedSpec) && !hasW);
        const mayPushS = hasS || (Boolean(lockedSpec) && !hasN);

        const preEastLevels = mayPushE ? findCascadeLevels(card.id, 'east') : [];
        const preWestLevels = hasW ? findCascadeLevels(card.id, 'west') : [];
        const preSouthLevels = mayPushS ? findCascadeLevels(card.id, 'south') : [];
        const preNorthLevels = hasN ? findCascadeLevels(card.id, 'north') : [];

        const allCascadedCardIds = new Set<string>();
        [...preEastLevels, ...preWestLevels, ...preSouthLevels, ...preNorthLevels].forEach((lvl) => {
          lvl.forEach((id) => allCascadedCardIds.add(id));
        });

        const snapTargets = cards
          .filter((c) => c.id !== card.id && !allCascadedCardIds.has(c.id))
          .map((c) => ({
            id: c.id,
            x: c.x,
            y: c.y,
            width: getCardWidth(c),
            height: getCardHeight(c)
          }));

        const snapped = lockedSpec
          ? calculateAspectLockedResizeSnap(
              activeInit,
              snapTargets,
              lockedSpec,
              resizeHandle,
              dx,
              dy,
              undefined,
              card.type === 'youtube' ? 260 : 220,
              MIN_CARD_HEIGHT
            )
          : calculateResizeSnap(
              activeInit,
              snapTargets,
              resizeHandle,
              dx,
              dy,
              undefined,
              MIN_CARD_WIDTH,
              MIN_CARD_HEIGHT
            );

        const effHasE = hasE || (Boolean(lockedSpec) && !hasW && snapped.width > activeInit.width);
        const effHasW = hasW;
        const effHasS = hasS || (Boolean(lockedSpec) && !hasN && snapped.height > activeInit.height);
        const effHasN = hasN;

        const eastLevels = effHasE ? preEastLevels : [];
        const westLevels = effHasW ? preWestLevels : [];
        const southLevels = effHasS ? preSouthLevels : [];
        const northLevels = effHasN ? preNorthLevels : [];

        const updatedAdjacentCards = new Map<string, CanvasCard>();
        const elasticGapGuides: SnapLine[] = [];

        if (effHasE && eastLevels.length > 0) {
          const numLevels = eastLevels.length;
          let currentLeft = snapped.x + snapped.width + BENTO_GAP;

          for (let lvl = 0; lvl < numLevels; lvl++) {
            const levelCardIds = eastLevels[lvl];
            let maxWInLevel = 0;

            for (const adjId of levelCardIds) {
              const initCard = initialCardsSnapshotRef.current.get(adjId);
              if (!initCard || initCard.locked) continue;
              const cardW = initCard.width || 280;
              if (cardW > maxWInLevel) maxWInLevel = cardW;

              const cur: CanvasCard = updatedAdjacentCards.get(adjId) || { ...initCard };
              cur.x = Math.round(currentLeft);
              cur.width = cardW;
              updatedAdjacentCards.set(adjId, cur);

              const prevCard = lvl === 0 ? snapped : updatedAdjacentCards.get(eastLevels[lvl - 1][0]);
              if (prevCard) {
                const pRight = prevCard.x + prevCard.width;
                const oLeft = cur.x;
                const overlapStart = Math.max(prevCard.y, cur.y);
                const overlapEnd = Math.min(
                  prevCard.y + (prevCard.height || 280),
                  cur.y + (cur.height || 280)
                );
                const overlapH = Math.max(overlapEnd - overlapStart, 40);
                const midY = (overlapStart + overlapEnd) / 2;
                elasticGapGuides.push({
                  id: `elastic-gap-e-${adjId}`,
                  type: 'vertical',
                  kind: 'gap',
                  position: (pRight + oLeft) / 2,
                  from: midY - Math.min(overlapH * 0.45, 45),
                  to: midY + Math.min(overlapH * 0.45, 45),
                  gapStart: pRight,
                  gapEnd: oLeft,
                  gapSize: BENTO_GAP,
                  label: `${BENTO_GAP}`,
                  isGap: true
                });
              }
            }

            currentLeft = currentLeft + (maxWInLevel || MIN_CARD_WIDTH) + BENTO_GAP;
          }
        }

        if (effHasW && westLevels.length > 0) {
          const numLevels = westLevels.length;
          let currentRight = snapped.x - BENTO_GAP;

          for (let lvl = 0; lvl < numLevels; lvl++) {
            const levelCardIds = westLevels[lvl];
            let maxWInLevel = 0;

            for (const adjId of levelCardIds) {
              const initCard = initialCardsSnapshotRef.current.get(adjId);
              if (!initCard || initCard.locked) continue;
              const cardW = initCard.width || 280;
              if (cardW > maxWInLevel) maxWInLevel = cardW;

              const cur: CanvasCard = updatedAdjacentCards.get(adjId) || { ...initCard };
              cur.x = Math.round(currentRight - cardW);
              cur.width = cardW;
              updatedAdjacentCards.set(adjId, cur);

              const nextCard = lvl === 0 ? snapped : updatedAdjacentCards.get(westLevels[lvl - 1][0]);
              if (nextCard) {
                const pRight = cur.x + cur.width;
                const oLeft = nextCard.x;
                const overlapStart = Math.max(cur.y, nextCard.y);
                const overlapEnd = Math.min(
                  cur.y + (cur.height || 280),
                  nextCard.y + (nextCard.height || 280)
                );
                const overlapH = Math.max(overlapEnd - overlapStart, 40);
                const midY = (overlapStart + overlapEnd) / 2;
                elasticGapGuides.push({
                  id: `elastic-gap-w-${adjId}`,
                  type: 'vertical',
                  kind: 'gap',
                  position: (pRight + oLeft) / 2,
                  from: midY - Math.min(overlapH * 0.45, 45),
                  to: midY + Math.min(overlapH * 0.45, 45),
                  gapStart: pRight,
                  gapEnd: oLeft,
                  gapSize: BENTO_GAP,
                  label: `${BENTO_GAP}`,
                  isGap: true
                });
              }
            }

            currentRight = currentRight - (maxWInLevel || MIN_CARD_WIDTH) - BENTO_GAP;
          }
        }

        if (effHasS && southLevels.length > 0) {
          const numLevels = southLevels.length;
          let currentTop = snapped.y + snapped.height + BENTO_GAP;

          for (let lvl = 0; lvl < numLevels; lvl++) {
            const levelCardIds = southLevels[lvl];
            let maxHInLevel = 0;

            for (const adjId of levelCardIds) {
              const initCard = initialCardsSnapshotRef.current.get(adjId);
              if (!initCard || initCard.locked) continue;
              const cardH = initCard.height || 280;
              if (cardH > maxHInLevel) maxHInLevel = cardH;

              const cur: CanvasCard = updatedAdjacentCards.get(adjId) || { ...initCard };
              cur.y = Math.round(currentTop);
              cur.height = cardH;
              updatedAdjacentCards.set(adjId, cur);

              const prevCard = lvl === 0 ? snapped : updatedAdjacentCards.get(southLevels[lvl - 1][0]);
              if (prevCard) {
                const pBottom = prevCard.y + (prevCard.height || 280);
                const oTop = cur.y;
                const overlapStart = Math.max(prevCard.x, cur.x);
                const overlapEnd = Math.min(
                  prevCard.x + (prevCard.width || 280),
                  cur.x + (cur.width || 280)
                );
                const overlapW = Math.max(overlapEnd - overlapStart, 40);
                const midX = (overlapStart + overlapEnd) / 2;
                elasticGapGuides.push({
                  id: `elastic-gap-s-${adjId}`,
                  type: 'horizontal',
                  kind: 'gap',
                  position: (pBottom + oTop) / 2,
                  from: midX - Math.min(overlapW * 0.45, 45),
                  to: midX + Math.min(overlapW * 0.45, 45),
                  gapStart: pBottom,
                  gapEnd: oTop,
                  gapSize: BENTO_GAP,
                  label: `${BENTO_GAP}`,
                  isGap: true
                });
              }
            }

            currentTop = currentTop + (maxHInLevel || MIN_CARD_HEIGHT) + BENTO_GAP;
          }
        }

        if (effHasN && northLevels.length > 0) {
          const numLevels = northLevels.length;
          let currentBottom = snapped.y - BENTO_GAP;

          for (let lvl = 0; lvl < numLevels; lvl++) {
            const levelCardIds = northLevels[lvl];
            let maxHInLevel = 0;

            for (const adjId of levelCardIds) {
              const initCard = initialCardsSnapshotRef.current.get(adjId);
              if (!initCard || initCard.locked) continue;
              const cardH = initCard.height || 280;
              if (cardH > maxHInLevel) maxHInLevel = cardH;

              const cur: CanvasCard = updatedAdjacentCards.get(adjId) || { ...initCard };
              cur.y = Math.round(currentBottom - cardH);
              cur.height = cardH;
              updatedAdjacentCards.set(adjId, cur);

              const nextCard = lvl === 0 ? snapped : updatedAdjacentCards.get(northLevels[lvl - 1][0]);
              if (nextCard) {
                const pBottom = cur.y + (cur.height || 280);
                const oTop = nextCard.y;
                const overlapStart = Math.max(cur.x, nextCard.x);
                const overlapEnd = Math.min(
                  cur.x + (cur.width || 280),
                  nextCard.x + (nextCard.width || 280)
                );
                const overlapW = Math.max(overlapEnd - overlapStart, 40);
                const midX = (overlapStart + overlapEnd) / 2;
                elasticGapGuides.push({
                  id: `elastic-gap-n-${adjId}`,
                  type: 'horizontal',
                  kind: 'gap',
                  position: (pBottom + oTop) / 2,
                  from: midX - Math.min(overlapW * 0.45, 45),
                  to: midX + Math.min(overlapW * 0.45, 45),
                  gapStart: pBottom,
                  gapEnd: oTop,
                  gapSize: BENTO_GAP,
                  label: `${BENTO_GAP}`,
                  isGap: true
                });
              }
            }

            currentBottom = currentBottom - (maxHInLevel || MIN_CARD_HEIGHT) - BENTO_GAP;
          }
        }

        const activeUpdated: CanvasCard =
          lockedSpec && (card.type === 'image' || card.type === 'youtube')
            ? {
                ...card,
                x: snapped.x,
                y: snapped.y,
                width: snapped.width,
                height: snapped.height,
                aspectRatio: lockedSpec.ratio,
                bentoShape: 'custom'
              }
            : {
                ...card,
                x: snapped.x,
                y: snapped.y,
                width: snapped.width,
                height: snapped.height,
                bentoShape: 'custom'
              };

        for (const other of cards) {
          if (other.id === card.id || other.locked || updatedAdjacentCards.has(other.id)) continue;
          const otherBounds = {
            id: other.id,
            x: other.x,
            y: other.y,
            width: getCardWidth(other),
            height: getCardHeight(other)
          };

          if (doCardsOverlap(activeUpdated, otherBounds, BENTO_GAP)) {
            const pushed: CanvasCard = { ...other };
            if (effHasE && other.x >= activeInit.x) {
              pushed.x = Math.round(activeUpdated.x + activeUpdated.width + BENTO_GAP);
            } else if (effHasS && other.y >= activeInit.y) {
              pushed.y = Math.round(activeUpdated.y + (activeUpdated.height || 280) + BENTO_GAP);
            } else if (effHasW && other.x <= activeInit.x) {
              pushed.x = Math.round(activeUpdated.x - getCardWidth(other) - BENTO_GAP);
            } else if (effHasN && other.y <= activeInit.y) {
              pushed.y = Math.round(activeUpdated.y - getCardHeight(other) - BENTO_GAP);
            }
            updatedAdjacentCards.set(other.id, pushed);
          }
        }

        if (onUpdateCards) {
          onUpdateCards([activeUpdated, ...Array.from(updatedAdjacentCards.values())]);
        } else {
          onUpdateCard(activeUpdated);
        }

        const filteredSnapLines = snapped.snapLines.filter((l) => l.kind === 'align');
        setSnapLines([...filteredSnapLines, ...elasticGapGuides]);
      }
    } else if (draggingCardId || dragSessionRef.current) {
      const activeDragId = dragSessionRef.current?.cardId || draggingCardId;
      const activeOffsetX = dragSessionRef.current ? dragSessionRef.current.offsetX : dragOffset.x;
      const activeOffsetY = dragSessionRef.current ? dragSessionRef.current.offsetY : dragOffset.y;
      const primaryCard = cards.find((c) => c.id === activeDragId);
      if (primaryCard && !primaryCard.locked) {
        const rawX = (clientX - activeOffsetX - viewport.x) / viewport.zoom;
        const rawY = (clientY - activeOffsetY - viewport.y) / viewport.zoom;

        const cardW = getCardWidth(primaryCard);
        const cardH = getCardHeight(primaryCard);

        const movingIds = new Set(dragInitialPositionsRef.current.keys());
        if (movingIds.size === 0) movingIds.add(primaryCard.id);

        const otherRects = cards
          .filter((c) => !movingIds.has(c.id))
          .map((c) => ({
            id: c.id,
            x: c.x,
            y: c.y,
            width: getCardWidth(c),
            height: getCardHeight(c)
          }));

        const snapped = calculateDragSnap(
          { id: primaryCard.id, x: rawX, y: rawY, width: cardW, height: cardH },
          otherRects
        );

        const primaryInit = dragInitialPositionsRef.current.get(primaryCard.id) || {
          x: primaryCard.x,
          y: primaryCard.y
        };
        const deltaX = snapped.x - primaryInit.x;
        const deltaY = snapped.y - primaryInit.y;

        if (movingIds.size > 1 && onUpdateCards) {
          const updatedBatch: CanvasCard[] = [];
          for (const c of cards) {
            if (movingIds.has(c.id) && !c.locked) {
              const init = dragInitialPositionsRef.current.get(c.id);
              if (init) {
                updatedBatch.push({
                  ...c,
                  x: Math.round(init.x + deltaX),
                  y: Math.round(init.y + deltaY)
                });
              }
            }
          }
          onUpdateCards(updatedBatch);
        } else {
          onUpdateCard({
            ...primaryCard,
            x: snapped.x,
            y: snapped.y
          });
        }
        setSnapLines(snapped.snapLines);
      }
    } else if (isMarqueeSelecting) {
      setMarqueeCurrentScreen({ x: clientX, y: clientY });

      const minCanvasX = (Math.min(marqueeStartScreen.x, clientX) - viewport.x) / viewport.zoom;
      const maxCanvasX = (Math.max(marqueeStartScreen.x, clientX) - viewport.x) / viewport.zoom;
      const minCanvasY = (Math.min(marqueeStartScreen.y, clientY) - viewport.y) / viewport.zoom;
      const maxCanvasY = (Math.max(marqueeStartScreen.y, clientY) - viewport.y) / viewport.zoom;

      const hitIds: string[] = [];
      for (const c of cards) {
        const cW = getCardWidth(c);
        const cH = getCardHeight(c);
        const intersects =
          c.x < maxCanvasX && c.x + cW > minCanvasX && c.y < maxCanvasY && c.y + cH > minCanvasY;
        if (intersects) {
          hitIds.push(c.id);
        }
      }
      setSelectedCardIds(expandWithGroups(hitIds));
    } else if (isPanning) {
      onViewportChange({
        ...viewport,
        x: clientX - panStart.x,
        y: clientY - panStart.y
      });
    }
  }, [
    resizingCardId,
    resizeHandle,
    resizeStart,
    draggingCardId,
    isMarqueeSelecting,
    marqueeStartScreen,
    isPanning,
    dragOffset,
    viewport,
    panStart,
    cards,
    screenToCanvas,
    expandWithGroups,
    onUpdateCard,
    onUpdateCards,
    onViewportChange
  ]);

  // Keep latest processMouseMove in a ref so requestAnimationFrame never runs a 1-frame stale closure
  const processMouseMoveRef = useRef(processMouseMove);
  processMouseMoveRef.current = processMouseMove;

  // Mouse Move throttled by RequestAnimationFrame
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    pendingMousePos.current = { clientX: e.clientX, clientY: e.clientY };
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        processMouseMoveRef.current();
        rafRef.current = null;
      });
    }
  }, []);

  // Mouse Up with RAF flush & cleanup + Final Anti-Overlap Guarantee
  const handleMouseUp = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pendingMousePos.current) {
      processMouseMoveRef.current();
      pendingMousePos.current = null;
    }

    const wasInteractingId = dragSessionRef.current?.cardId || draggingCardId || resizingCardId;
    const wasMultiDragging = dragInitialPositionsRef.current.size > 1;

    dragSessionRef.current = null;
    setIsPanning(false);
    setDraggingCardId(null);
    setResizingCardId(null);
    setResizeHandle(null);
    setIsMarqueeSelecting(false);
    setSnapLines([]);
    initialCardsSnapshotRef.current.clear();
    dragInitialPositionsRef.current.clear();

    // Record single clean undo snapshot if cards actually moved or resized
    if (wasInteractingId && interactionSnapshotRef.current) {
      const beforeMap = new Map(interactionSnapshotRef.current.map((c) => [c.id, c]));
      let hasChanged = false;
      for (const cur of cards) {
        const prev = beforeMap.get(cur.id);
        if (
          !prev ||
          prev.x !== cur.x ||
          prev.y !== cur.y ||
          prev.width !== cur.width ||
          prev.height !== cur.height
        ) {
          hasChanged = true;
          break;
        }
      }
      if (hasChanged && onPushUndoSnapshot) {
        onPushUndoSnapshot(interactionSnapshotRef.current);
      }
    }
    interactionSnapshotRef.current = null;

    // Final anti-overlap safety pass when moving a single unlocked card or resizing
    if (wasInteractingId && !wasMultiDragging) {
      const activeCard = cards.find((c) => c.id === wasInteractingId);
      if (activeCard && !(activeCard.type === 'text' && (activeCard as TextCardData).transparentBg)) {
        const resolved = resolveAllOverlaps(cards, wasInteractingId, BENTO_GAP);
        if (onUpdateCards) {
          onUpdateCards(resolved);
        }
      }
    }
  }, [draggingCardId, resizingCardId, cards, onUpdateCards, onPushUndoSnapshot]);

  // Silent height sync from ResizeObserver (keeps card.height accurate without triggering cascade loops)
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const resizingCardIdRef = useRef(resizingCardId);
  resizingCardIdRef.current = resizingCardId;

  const handleSilentSyncHeight = useCallback(
    (cardId: string, measuredHeight: number) => {
      if (resizingCardIdRef.current === cardId) return;
      const target = cardsRef.current.find((c) => c.id === cardId);
      if (!target) return;
      if (Math.abs((target.height || 0) - measuredHeight) > 2) {
        onUpdateCard({ ...target, height: measuredHeight });
      }
    },
    [onUpdateCard]
  );

  const handleUpdateCardNotes = useCallback(
    (cardId: string, nextNotes: string) => {
      const target = cardsRef.current.find((c) => c.id === cardId);
      if (!target || (target.type !== 'image' && target.type !== 'youtube')) return;
      if ((target.notes || '') === nextNotes) return;
      onUpdateCard({ ...target, notes: nextNotes });
    },
    [onUpdateCard]
  );

  const sideNoteCard = useMemo(() => {
    if (!sideNoteCardId) return null;
    const found = cards.find((c) => c.id === sideNoteCardId);
    if (!found || (found.type !== 'image' && found.type !== 'youtube')) return null;
    return found as ImageCardData | YouTubeCardData;
  }, [cards, sideNoteCardId]);

  // Card update handler with automatic collision resolution on shape changes
  const handleCardUpdate = useCallback(
    (updatedCard: CanvasCard) => {
      const prev = cards.find((c) => c.id === updatedCard.id);
      if (prev) {
        const prevW = getCardWidth(prev);
        const prevH = getCardHeight(prev);
        const nextW = getCardWidth(updatedCard);
        const nextH = getCardHeight(updatedCard);

        if (
          prevW !== nextW ||
          prevH !== nextH ||
          prev.x !== updatedCard.x ||
          prev.y !== updatedCard.y
        ) {
          const resolved = resolveCardShapeChange(prev, updatedCard, cards, BENTO_GAP);
          if (onUpdateCards) {
            onUpdateCards(resolved);
          } else {
            onUpdateCard(updatedCard);
          }
          return;
        }
      }
      onUpdateCard(updatedCard);
    },
    [cards, onUpdateCard, onUpdateCards]
  );

  // Clean RAF on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // Mouse Wheel (Zoom towards cursor) — strictly ignores all dropdowns, popups, inputs, and scrollable containers
  const handleWheel = (e: React.WheelEvent) => {
    let el = e.target as HTMLElement | null;
    while (el && el !== containerRef.current) {
      if (
        el.hasAttribute('data-no-zoom') ||
        el.hasAttribute('data-no-drag') ||
        el.hasAttribute('data-context-menu') ||
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT'
      ) {
        return;
      }
      const computed = window.getComputedStyle(el);
      const overflowY = computed.overflowY;
      const overflowX = computed.overflowX;
      if (
        overflowY === 'auto' ||
        overflowY === 'scroll' ||
        overflowX === 'auto' ||
        overflowX === 'scroll'
      ) {
        return;
      }
      el = el.parentElement;
    }

    if (e.ctrlKey || e.metaKey || !e.shiftKey) {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
      const newZoom = Math.min(Math.max(viewport.zoom * zoomFactor, 0.25), 3);

      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const newX = cursorX - (cursorX - viewport.x) * (newZoom / viewport.zoom);
      const newY = cursorY - (cursorY - viewport.y) * (newZoom / viewport.zoom);

      onViewportChange({ x: newX, y: newY, zoom: newZoom });
    }
  };

  // Support Drag and Drop files directly from Desktop / Explorer
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const dropX = (e.clientX - rect.left - viewport.x) / viewport.zoom;
    const dropY = (e.clientY - rect.top - viewport.y) / viewport.zoom;

    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (files.length > 0) {
      for (const file of files) {
        const reader = new FileReader();
        reader.onload = async (event) => {
          const dataUrl = event.target?.result as string;
          const built = await buildImageCard(dataUrl, file.name.replace(/\.[^/.]+$/, ''), {
            author: 'Dropped File'
          });
          onAddCard({
            ...built,
            x: Math.round(dropX),
            y: Math.round(dropY)
          });
        };
        reader.readAsDataURL(file);
      }
      return;
    }

    const htmlImgUrl = extractImageUrlFromHtml(e.dataTransfer.getData('text/html') || '');
    const droppedUrl = (
      e.dataTransfer.getData('text/uri-list') ||
      e.dataTransfer.getData('text/plain') ||
      ''
    )
      .split(/\r?\n/)
      .find((line) => line.trim() && !line.trim().startsWith('#'))
      ?.trim();

    if (droppedUrl && /^(?:https?:\/\/|data:image\/)|<iframe/i.test(droppedUrl)) {
      const built = await buildCardFromText(droppedUrl);
      if (built) {
        onAddCard({ ...built, x: Math.round(dropX), y: Math.round(dropY) });
        return;
      }
    }

    if (htmlImgUrl) {
      const built = await buildImageCard(htmlImgUrl, 'Dropped Image Reference', {
        sourceUrl: droppedUrl || undefined,
        author: 'Web Drop'
      });
      onAddCard({ ...built, x: Math.round(dropX), y: Math.round(dropY) });
    }
  };

  // Clipboard Paste (Ctrl+V) listener for images and URLs (including YouTube with timestamp)
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

      const items = e.clipboardData?.items;
      const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'));
      let handledImage = false;

      if (files.length > 0) {
        handledImage = true;
        for (const file of files) {
          const reader = new FileReader();
          reader.onload = async (event) => {
            const dataUrl = event.target?.result as string;
            const built = await buildImageCard(dataUrl, 'Pasted Image Reference', { author: 'Clipboard' });
            const centerX = (-viewport.x + window.innerWidth / 2) / viewport.zoom - (built.width || 300) / 2;
            const centerY = (-viewport.y + window.innerHeight / 2) / viewport.zoom - (built.height || 300) / 2;
            onAddCard({ ...built, x: Math.round(centerX), y: Math.round(centerY) });
          };
          reader.readAsDataURL(file);
        }
      } else if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.indexOf('image') !== -1) {
            const blob = items[i].getAsFile();
            if (blob) {
              handledImage = true;
              const reader = new FileReader();
              reader.onload = async (event) => {
                const dataUrl = event.target?.result as string;
                const built = await buildImageCard(dataUrl, 'Pasted Image Reference', { author: 'Clipboard' });
                const centerX = (-viewport.x + window.innerWidth / 2) / viewport.zoom - (built.width || 300) / 2;
                const centerY = (-viewport.y + window.innerHeight / 2) / viewport.zoom - (built.height || 300) / 2;
                onAddCard({ ...built, x: Math.round(centerX), y: Math.round(centerY) });
              };
              reader.readAsDataURL(blob);
            }
          }
        }
      }

      if (!handledImage) {
        const htmlImgUrl = extractImageUrlFromHtml(e.clipboardData?.getData('text/html') || '');
        if (htmlImgUrl) {
          const built = await buildImageCard(htmlImgUrl, 'Pasted Image Reference', { author: 'Clipboard' });
          const centerX = (-viewport.x + window.innerWidth / 2) / viewport.zoom - (built.width || 300) / 2;
          const centerY = (-viewport.y + window.innerHeight / 2) / viewport.zoom - (built.height || 300) / 2;
          onAddCard({ ...built, x: Math.round(centerX), y: Math.round(centerY) });
          return;
        }

        const pastedText = (
          e.clipboardData?.getData('text/plain') ||
          e.clipboardData?.getData('text/uri-list') ||
          ''
        ).trim();
        if (pastedText && /^(?:https?:\/\/|data:image\/)|<iframe/i.test(pastedText)) {
          const built = await buildCardFromText(pastedText);
          if (built) {
            const centerX = (-viewport.x + window.innerWidth / 2) / viewport.zoom - (built.width || 300) / 2;
            const centerY = (-viewport.y + window.innerHeight / 2) / viewport.zoom - (built.height || 300) / 2;
            onAddCard({ ...built, x: Math.round(centerX), y: Math.round(centerY) });
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [viewport, onAddCard]);

  // Search Filter matching check
  const isCardMatching = (card: CanvasCard): boolean => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    if (card.title.toLowerCase().includes(q)) return true;
    if (card.tags?.some((t) => t.toLowerCase().includes(q))) return true;

    if (card.type === 'youtube') {
      const yt = card as YouTubeCardData;
      if (yt.channelName.toLowerCase().includes(q)) return true;
      if (yt.shotType?.toLowerCase().includes(q)) return true;
      if (yt.cameraMovement?.toLowerCase().includes(q)) return true;
      if (yt.lightingMood?.toLowerCase().includes(q)) return true;
      if (yt.notes?.toLowerCase().includes(q)) return true;
    } else if (card.type === 'image') {
      const img = card as ImageCardData;
      if (img.author?.toLowerCase().includes(q)) return true;
      if (img.notes?.toLowerCase().includes(q)) return true;
    } else if (card.type === 'note') {
      const note = card as NoteCardData;
      if (note.content.toLowerCase().includes(q)) return true;
    } else if (card.type === 'text') {
      const txt = card as TextCardData;
      if (txt.text.toLowerCase().includes(q)) return true;
    }
    return false;
  };

  const getCursorStyle = () => {
    if (resizeHandle === 'se') return 'cursor-se-resize';
    if (resizeHandle === 'sw') return 'cursor-sw-resize';
    if (resizeHandle === 'ne') return 'cursor-ne-resize';
    if (resizeHandle === 'nw') return 'cursor-nw-resize';
    if (resizeHandle === 's') return 'cursor-s-resize';
    if (resizeHandle === 'n') return 'cursor-n-resize';
    if (resizeHandle === 'e') return 'cursor-e-resize';
    if (resizeHandle === 'w') return 'cursor-w-resize';
    if (isPanning) return 'cursor-grabbing';
    if (activeTool === 'hand' || isSpacePressed) return 'cursor-grab';
    if (activeTool === 'text') return 'cursor-text';
    if (isMarqueeSelecting) return 'cursor-crosshair';
    return 'cursor-default';
  };

  const marqueeScreenRect = isMarqueeSelecting
    ? {
        x: Math.min(marqueeStartScreen.x, marqueeCurrentScreen.x),
        y: Math.min(marqueeStartScreen.y, marqueeCurrentScreen.y),
        width: Math.abs(marqueeCurrentScreen.x - marqueeStartScreen.x),
        height: Math.abs(marqueeCurrentScreen.y - marqueeStartScreen.y)
      }
    : null;

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onContextMenu={handleContextMenu}
      onWheel={handleWheel}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className={`fixed inset-0 canvas-grid overflow-hidden bg-[#0b0b0c] ${getCursorStyle()} ${
        draggingCardId || resizingCardId || isPanning || isMarqueeSelecting || activeTool === 'hand' || isSpacePressed
          ? 'pointer-events-none-iframes'
          : ''
      }`}
    >
      {/* Very soft neutral ambient light so glass cards have something to frost */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-40 left-1/4 w-[720px] h-[520px] rounded-full blur-[130px] bg-white/[0.035]" />
        <div className="absolute -bottom-48 right-0 w-[600px] h-[480px] rounded-full blur-[130px] bg-white/[0.025]" />
      </div>

      {/* Marquee Drag Selection Box - Screen coordinates for 100% exact cursor vertex precision */}
      {marqueeScreenRect && (
        <div
          className="pointer-events-none fixed z-50 rounded-lg border-2 border-indigo-400 bg-indigo-500/15 shadow-[0_0_20px_rgba(99,102,241,0.35)]"
          style={{
            left: marqueeScreenRect.x,
            top: marqueeScreenRect.y,
            width: marqueeScreenRect.width,
            height: marqueeScreenRect.height
          }}
        />
      )}

      {/* Transformed Canvas Plane */}
      <div
        className="absolute top-0 left-0 origin-top-left will-change-transform"
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`
        }}
      >
        {/* Group Bounding Frames (Single unified frame for grouped cards — zero lag, zero duplicate box) */}
        {groupBoundsList.map((grp) => (
          <div
            key={grp.groupId}
            data-group-id={grp.groupId}
            style={{
              transform: `translate3d(${grp.x}px, ${grp.y}px, 0)`,
              width: grp.width,
              height: grp.height,
              willChange: 'transform',
              transition: 'none'
            }}
            className={`absolute rounded-[32px] border-2 transition-none z-0 ${
              grp.locked
                ? 'border-amber-400/50 bg-amber-500/[0.03] cursor-default'
                : grp.isSelected
                ? 'border-indigo-400/85 bg-indigo-500/[0.06] cursor-grab active:cursor-grabbing shadow-[0_0_24px_rgba(99,102,241,0.2)]'
                : 'border-dashed border-white/25 bg-white/[0.02] hover:border-white/40 cursor-grab active:cursor-grabbing'
            }`}
          >
            <div
              data-no-drag="true"
              onMouseDown={(e) => e.stopPropagation()}
              className={`absolute -top-8 left-4 flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border shadow-lg backdrop-blur-md transition-none ${
                grp.locked
                  ? 'bg-amber-500/90 text-neutral-950 border-amber-300'
                  : grp.isSelected
                  ? 'bg-indigo-600 text-white border-indigo-300'
                  : 'bg-neutral-900/90 text-neutral-300 border-white/15'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Grup ({grp.count} Box)</span>
              {grp.locked && (
                <>
                  <span>•</span>
                  <Lock className="w-3 h-3" />
                  <span>Terkunci</span>
                </>
              )}
              {grp.isSelected && (
                <>
                  <span className="opacity-40">•</span>
                  <button
                    type="button"
                    onClick={handleUngroupSelected}
                    className="px-2 py-0.5 rounded-full bg-white/20 hover:bg-white/35 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Pisahkan Grup (Ctrl+Shift+G)"
                  >
                    <Ungroup className="w-3 h-3" />
                    <span>Ungroup</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleLockSelected}
                    className="px-2 py-0.5 rounded-full bg-white/20 hover:bg-white/35 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Kunci atau Buka Kunci Grup (Ctrl+L)"
                  >
                    {grp.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    <span>{grp.locked ? 'Unlock' : 'Lock'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ))}


        {/* Magnetic Snapping & Figma-Style Smart Guides */}
        {snapLines.length > 0 && (
          <svg
            className="absolute inset-0 pointer-events-none z-50 overflow-visible"
            style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }}
          >
            <defs>
              <filter id="snap-bar-glow" x="-100%" y="-100%" width="300%" height="300%">
                <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#ffffff" floodOpacity="0.8" />
                <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#000000" floodOpacity="0.6" />
              </filter>
            </defs>
            {snapLines.map((line) => {
              if (line.kind === 'align') {
                if (line.type === 'vertical') {
                  return (
                    <line
                      key={line.id}
                      x1={line.position}
                      y1={line.from}
                      x2={line.position}
                      y2={line.to}
                      stroke="#ffffff"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                      strokeOpacity="0.85"
                      filter="drop-shadow(0 0 2px rgba(0, 0, 0, 0.9))"
                    />
                  );
                } else {
                  return (
                    <line
                      key={line.id}
                      x1={line.from}
                      y1={line.position}
                      x2={line.to}
                      y2={line.position}
                      stroke="#ffffff"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                      strokeOpacity="0.85"
                      filter="drop-shadow(0 0 2px rgba(0, 0, 0, 0.9))"
                    />
                  );
                }
              }

              if (line.type === 'vertical') {
                const fromY = Math.min(line.from, line.to);
                const toY = Math.max(line.from, line.to);
                const barHeight = Math.max(toY - fromY, 32);
                const midSpan = (fromY + toY) / 2;
                const gapVal = line.gapSize || 16;
                const gapX1 = line.gapStart ?? line.position - gapVal / 2;
                const gapX2 = line.gapEnd ?? line.position + gapVal / 2;

                return (
                  <g key={line.id}>
                    <line
                      x1={gapX1}
                      y1={midSpan - 7}
                      x2={gapX1}
                      y2={midSpan + 7}
                      stroke="rgba(255, 255, 255, 0.5)"
                      strokeWidth="1"
                    />
                    <line
                      x1={gapX2}
                      y1={midSpan - 7}
                      x2={gapX2}
                      y2={midSpan + 7}
                      stroke="rgba(255, 255, 255, 0.5)"
                      strokeWidth="1"
                    />
                    <line
                      x1={gapX1}
                      y1={midSpan}
                      x2={gapX2}
                      y2={midSpan}
                      stroke="rgba(255, 255, 255, 0.4)"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />

                    <rect
                      x={line.position - 1.75}
                      y={fromY}
                      width={3.5}
                      height={barHeight}
                      rx={1.75}
                      fill="#ffffff"
                      filter="url(#snap-bar-glow)"
                    />

                    <g transform={`translate(${line.position}, ${midSpan})`}>
                      <rect
                        x="-14"
                        y="-9"
                        width="28"
                        height="18"
                        rx="4"
                        fill="#09090b"
                        stroke="rgba(255, 255, 255, 0.35)"
                        strokeWidth="1"
                        filter="drop-shadow(0 2px 6px rgba(0, 0, 0, 0.85))"
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontFamily="system-ui, -apple-system, sans-serif"
                        fontWeight="700"
                      >
                        {gapVal}
                      </text>
                    </g>
                  </g>
                );
              } else {
                const fromX = Math.min(line.from, line.to);
                const toX = Math.max(line.from, line.to);
                const barWidth = Math.max(toX - fromX, 32);
                const midSpan = (fromX + toX) / 2;
                const gapVal = line.gapSize || 16;
                const gapY1 = line.gapStart ?? line.position - gapVal / 2;
                const gapY2 = line.gapEnd ?? line.position + gapVal / 2;

                return (
                  <g key={line.id}>
                    <line
                      x1={midSpan - 7}
                      y1={gapY1}
                      x2={midSpan + 7}
                      y2={gapY1}
                      stroke="rgba(255, 255, 255, 0.5)"
                      strokeWidth="1"
                    />
                    <line
                      x1={midSpan - 7}
                      y1={gapY2}
                      x2={midSpan + 7}
                      y2={gapY2}
                      stroke="rgba(255, 255, 255, 0.5)"
                      strokeWidth="1"
                    />
                    <line
                      x1={midSpan}
                      y1={gapY1}
                      x2={midSpan}
                      y2={gapY2}
                      stroke="rgba(255, 255, 255, 0.4)"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />

                    <rect
                      x={fromX}
                      y={line.position - 1.75}
                      width={barWidth}
                      height={3.5}
                      rx={1.75}
                      fill="#ffffff"
                      filter="url(#snap-bar-glow)"
                    />

                    <g transform={`translate(${midSpan}, ${line.position})`}>
                      <rect
                        x="-14"
                        y="-9"
                        width="28"
                        height="18"
                        rx="4"
                        fill="#09090b"
                        stroke="rgba(255, 255, 255, 0.35)"
                        strokeWidth="1"
                        filter="drop-shadow(0 2px 6px rgba(0, 0, 0, 0.85))"
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontFamily="system-ui, -apple-system, sans-serif"
                        fontWeight="700"
                      >
                        {gapVal}
                      </text>
                    </g>
                  </g>
                );
              }
            })}
          </svg>
        )}

        {/* Unified Multi-Selection Bounding Frame */}
        {multiSelectionBounds && (
          <div
            style={{
              transform: `translate3d(${multiSelectionBounds.x}px, ${multiSelectionBounds.y}px, 0)`,
              width: multiSelectionBounds.width,
              height: multiSelectionBounds.height,
              willChange: 'transform',
              transition: 'none'
            }}
            className="pointer-events-none absolute z-30 rounded-[32px] border-2 border-dashed border-indigo-400/80 bg-indigo-500/[0.04] transition-none"
          >
            {/* Floating Multi-Selection Header Pill with Count & Quick Actions */}
            <div
              data-no-drag="true"
              onMouseDown={(e) => e.stopPropagation()}
              className="pointer-events-auto absolute -top-10 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-600 text-white text-xs font-semibold shadow-2xl border border-indigo-300"
            >
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{multiSelectionBounds.count} Kotak Terseleksi</span>
              </span>
              <span className="text-white/40">•</span>
              <button
                type="button"
                onClick={handleGroupSelected}
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/20 hover:bg-white/35 text-white transition-colors cursor-pointer flex items-center gap-1"
                title="Gabungkan kotak ke dalam satu grup (Ctrl+G)"
              >
                <Group className="w-3 h-3" />
                <span>Group (Ctrl+G)</span>
              </button>
              <button
                type="button"
                onClick={handleToggleLockSelected}
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/20 hover:bg-white/35 text-white transition-colors cursor-pointer flex items-center gap-1"
                title="Kunci atau buka kunci kotak (Ctrl+L)"
              >
                {isSelectionLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                <span>{isSelectionLocked ? 'Unlock' : 'Lock (Ctrl+L)'}</span>
              </button>
            </div>
          </div>
        )}

        {cards.map((card) => {
          const matches = isCardMatching(card);
          const isSelected = selectedCardIds.has(card.id);
          const isInteracting =
            (draggingCardId && (draggingCardId === card.id || isSelected)) ||
            resizingCardId === card.id;

          return (
            <div
              key={card.id}
              data-card-id={card.id}
              className={`absolute transition-none hover:!z-40 ${
                matches ? 'opacity-100' : 'opacity-20 pointer-events-none'
              }`}
              style={{
                transform: `translate3d(${card.x}px, ${card.y}px, 0)`,
                zIndex: isInteracting ? 60 : isSelected ? 50 : 10,
                willChange: isInteracting ? 'transform, width, height' : 'auto',
                transition: 'none'
              }}
            >
              {/* High-visibility Selection Indicator & Corner Ticks (Figma Style — zero CSS animation lag) */}
              {isSelected && (
                <div className="pointer-events-none absolute -inset-1.5 rounded-[30px] border-2 border-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.65),inset_0_0_12px_rgba(99,102,241,0.25)] z-40 transition-none">
                  {/* 4 Corner Selection Handles */}
                  <div className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-white border-2 border-indigo-500 rounded-sm shadow-md" />
                  <div className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-indigo-500 rounded-sm shadow-md" />
                  <div className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-white border-2 border-indigo-500 rounded-sm shadow-md" />
                  <div className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-indigo-500 rounded-sm shadow-md" />

                  {/* Selection Check Badge when multiple cards are selected */}
                  {selectedCardIds.size > 1 && (
                    <div className="absolute -top-3.5 left-4 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shadow-lg flex items-center gap-1 border border-indigo-300">
                      <Check className="w-3 h-3 text-white" />
                      <span>Terseleksi</span>
                    </div>
                  )}
                </div>
              )}
              {card.type === 'youtube' && (
                <YouTubeCard
                  card={card as YouTubeCardData}
                  onUpdate={handleCardUpdate as (c: YouTubeCardData) => void}
                  onDelete={onDeleteCard}
                  isSelected={isSelected}
                  viewportZoom={viewport.zoom}
                  isNoteOpen={notePopoverCardId === card.id}
                  onToggleNote={() =>
                    setNotePopoverCardId((prev) => (prev === card.id ? null : card.id))
                  }
                  onCloseNote={() =>
                    setNotePopoverCardId((prev) => (prev === card.id ? null : prev))
                  }
                  onExpandNotes={() => {
                    setNotePopoverCardId(null);
                    setSideNoteCardId(card.id);
                  }}
                  onSyncHeight={handleSilentSyncHeight}
                  onOpenImageViewer={setImageViewerTarget}
                />
              )}
              {card.type === 'image' && (
                <ImageCard
                  card={card as ImageCardData}
                  onUpdate={handleCardUpdate as (c: ImageCardData) => void}
                  onDelete={onDeleteCard}
                  isSelected={isSelected}
                  viewportZoom={viewport.zoom}
                  isNoteOpen={notePopoverCardId === card.id}
                  onToggleNote={() =>
                    setNotePopoverCardId((prev) => (prev === card.id ? null : card.id))
                  }
                  onCloseNote={() =>
                    setNotePopoverCardId((prev) => (prev === card.id ? null : prev))
                  }
                  onExpandNotes={() => {
                    setNotePopoverCardId(null);
                    setSideNoteCardId(card.id);
                  }}
                  onSyncHeight={handleSilentSyncHeight}
                  onOpenImageViewer={setImageViewerTarget}
                />
              )}
              {card.type === 'note' && (
                <NoteCard
                  card={card as NoteCardData}
                  onUpdate={handleCardUpdate as (c: NoteCardData) => void}
                  onDelete={onDeleteCard}
                  isSelected={isSelected}
                  viewportZoom={viewport.zoom}
                />
              )}
              {card.type === 'color' && (
                <ColorSwatchCard
                  card={card as ColorCardData}
                  onUpdate={handleCardUpdate as (c: ColorCardData) => void}
                  onDelete={onDeleteCard}
                  isSelected={isSelected}
                  viewportZoom={viewport.zoom}
                />
              )}
              {card.type === 'text' && (
                <TextCard
                  card={card as TextCardData}
                  onUpdate={handleCardUpdate as (c: TextCardData) => void}
                  onDelete={onDeleteCard}
                  isSelected={isSelected}
                  autoFocusText={newlyCreatedTextId === card.id}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Right-Click Context Menu for Group, Un-group, Lock/Unlock */}
      {contextMenu && selectedCards.length > 0 && (
        <div
          data-context-menu="true"
          data-no-zoom="true"
          onWheel={(e) => e.stopPropagation()}
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 230),
            top: Math.min(contextMenu.y, window.innerHeight - 220),
            ...getSurfaceStyle({ elevated: true })
          }}
          className="fixed z-50 w-56 p-1.5 rounded-2xl text-xs text-neutral-100 select-none"
        >
          <div className="px-3 py-1.5 border-b border-white/10 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-neutral-300">
              {selectedCards.length} Box Terpilih
            </span>
            {isSelectionLocked && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                Locked
              </span>
            )}
          </div>

          <div className="py-1 space-y-0.5">
            {/* Add / View Notes Option (for single Image or Video card) */}
            {selectedCards.length === 1 &&
              (selectedCards[0].type === 'image' || selectedCards[0].type === 'youtube') && (
                <button
                  type="button"
                  onClick={() => {
                    setNotePopoverCardId(selectedCards[0].id);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-white/10 text-white transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 font-medium">
                    <StickyNote className="w-4 h-4 text-amber-400" />
                    <span>
                      {(selectedCards[0] as ImageCardData | YouTubeCardData).notes?.trim()
                        ? 'Lihat / Edit Notes'
                        : 'Tambah Notes'}
                    </span>
                  </span>
                </button>
              )}

            {/* Group Option */}
            <button
              type="button"
              disabled={!canGroup}
              onClick={handleGroupSelected}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-colors ${
                canGroup
                  ? 'hover:bg-white/10 text-white cursor-pointer'
                  : 'opacity-40 cursor-not-allowed text-neutral-400'
              }`}
            >
              <span className="flex items-center gap-2.5 font-medium">
                <Group className="w-4 h-4 text-indigo-400" />
                <span>Group Box</span>
              </span>
              <kbd className="text-[10px] font-mono text-neutral-400">Ctrl+G</kbd>
            </button>

            {/* Un-group Option */}
            <button
              type="button"
              disabled={!canUngroup}
              onClick={handleUngroupSelected}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-colors ${
                canUngroup
                  ? 'hover:bg-white/10 text-white cursor-pointer'
                  : 'opacity-40 cursor-not-allowed text-neutral-400'
              }`}
            >
              <span className="flex items-center gap-2.5 font-medium">
                <Ungroup className="w-4 h-4 text-violet-400" />
                <span>Un-group</span>
              </span>
              <kbd className="text-[10px] font-mono text-neutral-400">Ctrl+⇧+G</kbd>
            </button>

            {/* Lock / Unlock Option */}
            <button
              type="button"
              onClick={handleToggleLockSelected}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-white/10 text-white transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 font-medium">
                {isSelectionLocked ? (
                  <>
                    <Unlock className="w-4 h-4 text-emerald-400" />
                    <span>Unlock {canUngroup ? 'Grup / Box' : 'Box'}</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 text-amber-400" />
                    <span>Lock {canUngroup ? 'Grup / Box' : 'Box'}</span>
                  </>
                )}
              </span>
              <kbd className="text-[10px] font-mono text-neutral-400">Ctrl+L</kbd>
            </button>
          </div>

          <div className="pt-1 border-t border-white/10">
            <button
              type="button"
              disabled={isSelectionLocked}
              onClick={handleDeleteSelected}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-colors ${
                !isSelectionLocked
                  ? 'hover:bg-red-500/15 text-red-400 cursor-pointer'
                  : 'opacity-40 cursor-not-allowed text-neutral-500'
              }`}
            >
              <span className="flex items-center gap-2.5 font-medium">
                <Trash2 className="w-4 h-4" />
                <span>Hapus Box</span>
              </span>
              <kbd className="text-[10px] font-mono opacity-75">Del</kbd>
            </button>
          </div>
        </div>
      )}

      {/* Right-Side Large Notes Drawer Box */}
      <NotesSidePanel
        card={sideNoteCard}
        onUpdateNotes={handleUpdateCardNotes}
        onClose={() => setSideNoteCardId(null)}
      />

      {/* Full-Screen Reference Image Viewer Window (Double-Click Image) */}
      <ImageViewerModal
        target={imageViewerTarget}
        onClose={() => setImageViewerTarget(null)}
        onOpenNotes={(cardId) => setSideNoteCardId(cardId)}
      />

    </div>
  );
};
