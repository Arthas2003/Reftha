import React, { useState, useEffect, useCallback } from 'react';
import type { Board, CanvasCard, CanvasTool, CardType } from './types';
import { loadBoards, saveBoards, loadActiveBoardId, saveActiveBoardId } from './utils/storage';
import { Toolbar } from './components/Toolbar';
import { Canvas } from './components/Canvas';
import { AddCardModal } from './components/AddCardModal';
import { LiquidGlassProvider } from './utils/liquidGlass';
import { Homepage, INBOX_TARGET } from './components/Homepage';
import { loadInbox, saveInbox, placeCardOnBoard } from './utils/capture';

export const App: React.FC = () => {
  const [boards, setBoards] = useState<Board[]>(() => loadBoards());
  const [activeBoardId, setActiveBoardId] = useState<string>(() => loadActiveBoardId(boards));
  const [view, setView] = useState<'home' | 'board'>('home');
  const [inbox, setInbox] = useState<CanvasCard[]>(() => loadInbox());
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalTab, setAddModalTab] = useState<CardType>('youtube');
  const [activeTool, setActiveTool] = useState<CanvasTool>('select');
  const [searchQuery, setSearchQuery] = useState('');

  // Undo & Redo History Stacks (Ctrl+Z / Ctrl+Y)
  const [undoStack, setUndoStack] = useState<CanvasCard[][]>([]);
  const [redoStack, setRedoStack] = useState<CanvasCard[][]>([]);

  // Current active board
  const activeBoard = boards.find((b) => b.id === activeBoardId) || boards[0];

  // Push snapshot into undo stack (deep cloned)
  const pushUndoSnapshot = useCallback(
    (snapshotCards?: CanvasCard[]) => {
      const curCards = snapshotCards || activeBoard?.cards || [];
      const cloned: CanvasCard[] = JSON.parse(JSON.stringify(curCards));
      setUndoStack((prev) => {
        const next = [...prev, cloned];
        if (next.length > 50) next.shift();
        return next;
      });
      setRedoStack([]);
    },
    [activeBoard]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || !activeBoard) return;
    const previousCards = undoStack[undoStack.length - 1];
    const newUndoStack = undoStack.slice(0, -1);

    const currentCloned: CanvasCard[] = JSON.parse(JSON.stringify(activeBoard.cards));
    setRedoStack((prev) => [...prev, currentCloned]);
    setUndoStack(newUndoStack);

    setBoards((prev) =>
      prev.map((b) => (b.id === activeBoardId ? { ...b, cards: previousCards } : b))
    );
  }, [undoStack, activeBoard, activeBoardId]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0 || !activeBoard) return;
    const nextCards = redoStack[redoStack.length - 1];
    const newRedoStack = redoStack.slice(0, -1);

    const currentCloned: CanvasCard[] = JSON.parse(JSON.stringify(activeBoard.cards));
    setUndoStack((prev) => [...prev, currentCloned]);
    setRedoStack(newRedoStack);

    setBoards((prev) =>
      prev.map((b) => (b.id === activeBoardId ? { ...b, cards: nextCards } : b))
    );
  }, [redoStack, activeBoard, activeBoardId]);

  // Clear undo/redo stacks when switching active boards
  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
  }, [activeBoardId]);

  // Global window listener for Ctrl+Z & Ctrl+Y / Ctrl+Shift+Z
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleUndo, handleRedo]);

  // Save boards whenever updated (debounced to avoid blocking main thread on mouse moves)
  useEffect(() => {
    const timer = setTimeout(() => {
      saveBoards(boards);
    }, 350);
    return () => clearTimeout(timer);
  }, [boards]);

  // Save active board ID
  useEffect(() => {
    saveActiveBoardId(activeBoardId);
  }, [activeBoardId]);

  useEffect(() => {
    saveInbox(inbox);
  }, [inbox]);

  // Homepage: quick capture into Inbox or straight into a collection
  const addCardsToBoard = (cards: CanvasCard[], boardId: string) => {
    setBoards((prev) =>
      prev.map((b) => {
        if (b.id !== boardId) return b;
        let next = b;
        for (const card of cards) {
          next = { ...next, cards: [...next.cards, placeCardOnBoard(card, next)] };
        }
        return next;
      })
    );
  };

  const handleCapture = (cards: CanvasCard[], target: string) => {
    if (target === INBOX_TARGET) {
      setInbox((prev) => [...cards, ...prev]);
    } else {
      addCardsToBoard(cards, target);
    }
  };

  const handleMoveInboxItem = (itemId: string, boardId: string) => {
    const item = inbox.find((c) => c.id === itemId);
    if (!item) return;
    addCardsToBoard([item], boardId);
    setInbox((prev) => prev.filter((c) => c.id !== itemId));
  };

  const handleOpenBoard = (id: string) => {
    setActiveBoardId(id);
    setView('board');
  };

  // Viewport updates
  const handleViewportChange = (viewport: { x: number; y: number; zoom: number }) => {
    setBoards((prev) =>
      prev.map((b) => (b.id === activeBoardId ? { ...b, viewport } : b))
    );
  };

  // Card operations
  const handleAddCard = (newCard: CanvasCard) => {
    if (activeBoard) {
      pushUndoSnapshot(activeBoard.cards);
    }
    setBoards((prev) =>
      prev.map((b) =>
        b.id === activeBoardId ? { ...b, cards: [newCard, ...b.cards] } : b
      )
    );
  };

  const handleUpdateCard = (updatedCard: CanvasCard) => {
    setBoards((prev) =>
      prev.map((b) =>
        b.id === activeBoardId
          ? {
              ...b,
              cards: b.cards.map((c) => (c.id === updatedCard.id ? updatedCard : c))
            }
          : b
      )
    );
  };

  const handleUpdateCards = (updatedCards: CanvasCard[]) => {
    const map = new Map(updatedCards.map((c) => [c.id, c]));
    setBoards((prev) =>
      prev.map((b) =>
        b.id === activeBoardId
          ? {
              ...b,
              cards: b.cards.map((c) => map.get(c.id) || c)
            }
          : b
      )
    );
  };

  const handleDeleteCard = (cardId: string) => {
    if (activeBoard) {
      pushUndoSnapshot(activeBoard.cards);
    }
    setBoards((prev) =>
      prev.map((b) =>
        b.id === activeBoardId
          ? {
              ...b,
              cards: b.cards.filter((c) => c.id !== cardId)
            }
          : b
      )
    );
  };

  const handleDeleteCards = (cardIds: string[]) => {
    if (activeBoard) {
      pushUndoSnapshot(activeBoard.cards);
    }
    const idSet = new Set(cardIds);
    setBoards((prev) =>
      prev.map((b) =>
        b.id === activeBoardId
          ? {
              ...b,
              cards: b.cards.filter((c) => !idSet.has(c.id))
            }
          : b
      )
    );
  };

  const handleOpenAddModal = (tab: CardType) => {
    setAddModalTab(tab);
    setIsAddModalOpen(true);
  };

  // Board operations
  const handleCreateBoard = (name: string, description?: string) => {
    const newBoard: Board = {
      id: `board-${Date.now()}`,
      name,
      description: description?.trim() || undefined,
      viewport: { x: 100, y: 100, zoom: 1 },
      cards: []
    };
    setBoards((prev) => [...prev, newBoard]);
    setActiveBoardId(newBoard.id);
    setView('board');
  };

  // Zoom controls
  const handleZoomIn = () => {
    if (!activeBoard) return;
    const newZoom = Math.min(activeBoard.viewport.zoom * 1.15, 3);
    handleViewportChange({ ...activeBoard.viewport, zoom: newZoom });
  };

  const handleZoomOut = () => {
    if (!activeBoard) return;
    const newZoom = Math.max(activeBoard.viewport.zoom * 0.85, 0.25);
    handleViewportChange({ ...activeBoard.viewport, zoom: newZoom });
  };

  const handleResetZoom = () => {
    if (!activeBoard) return;
    handleViewportChange({ x: 100, y: 100, zoom: 1 });
  };

  // Export JSON backup
  const handleExportData = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(boards, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `reftha_backup_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Calculate center of screen in canvas coordinates
  const canvasCenter = {
    x: (-activeBoard.viewport.x + window.innerWidth / 2) / activeBoard.viewport.zoom - 180,
    y: (-activeBoard.viewport.y + window.innerHeight / 2) / activeBoard.viewport.zoom - 150
  };

  return (
    <LiquidGlassProvider>
      {view === 'home' ? (
        <Homepage
          boards={boards}
          inbox={inbox}
          onOpenBoard={handleOpenBoard}
          onCreateBoard={handleCreateBoard}
          onCapture={handleCapture}
          onMoveInboxItem={handleMoveInboxItem}
          onDeleteInboxItem={(id) => setInbox((prev) => prev.filter((c) => c.id !== id))}
          onExportData={handleExportData}
        />
      ) : (
      <div className="relative w-screen h-screen overflow-hidden bg-[#0b0b0c] font-sans">
        <Toolbar
          onGoHome={() => setView('home')}
          boards={boards}
          activeBoardId={activeBoardId}
          onSelectBoard={setActiveBoardId}
          onCreateBoard={handleCreateBoard}
          onOpenAddModal={handleOpenAddModal}
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          zoom={activeBoard.viewport.zoom}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetZoom={handleResetZoom}
          onExportData={handleExportData}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
        />

        <Canvas
          cards={activeBoard.cards}
          onUpdateCard={handleUpdateCard}
          onUpdateCards={handleUpdateCards}
          onDeleteCard={handleDeleteCard}
          onDeleteCards={handleDeleteCards}
          onAddCard={handleAddCard}
          onPushUndoSnapshot={pushUndoSnapshot}
          onUndo={handleUndo}
          onRedo={handleRedo}
          viewport={activeBoard.viewport}
          onViewportChange={handleViewportChange}
          searchQuery={searchQuery}
          activeTool={activeTool}
          onSelectTool={setActiveTool}
        />

        <AddCardModal
          isOpen={isAddModalOpen}
          initialTab={addModalTab}
          onClose={() => setIsAddModalOpen(false)}
          onAddCard={handleAddCard}
          canvasCenter={canvasCenter}
        />
      </div>
      )}
    </LiquidGlassProvider>
  );
};

export default App;
