import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Board, CanvasCard, CanvasTool, CardType } from './types';
import {
  INITIAL_BOARDS,
  loadBoards,
  saveBoards,
  loadActiveBoardId,
  saveActiveBoardId
} from './utils/storage';
import { Toolbar } from './components/Toolbar';
import { Canvas } from './components/Canvas';
import { AddCardModal } from './components/AddCardModal';
import { LiquidGlassProvider } from './utils/liquidGlass';
import { Homepage, INBOX_TARGET } from './components/Homepage';
import { AuthScreen } from './components/AuthScreen';
import { loadInbox, saveInbox, placeCardOnBoard } from './utils/capture';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  cloneWorkspaceWithFreshIds,
  createCloudId,
  formatCloudError,
  loadCloudPreferences,
  loadCloudWorkspace,
  saveCloudPreferences,
  seedInitialCloudWorkspace,
  syncWorkspaceDiff,
  type WorkspaceSnapshot
} from './utils/cloudSync';

const PROFILE_KEY = 'reftha_profile_name';

export type SyncStatus = 'local' | 'synced' | 'saving' | 'error';

export const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(!isSupabaseConfigured);
  const [localGuestMode, setLocalGuestMode] = useState(!isSupabaseConfigured);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncRetryTick, setSyncRetryTick] = useState(0);

  const [boards, setBoards] = useState<Board[]>(() => loadBoards());
  const [activeBoardId, setActiveBoardId] = useState<string>(() => loadActiveBoardId(loadBoards()));
  const [view, setView] = useState<'home' | 'board'>('home');
  const [inbox, setInbox] = useState<CanvasCard[]>(() => loadInbox());
  const [profileName, setProfileName] = useState<string>(
    () => localStorage.getItem(PROFILE_KEY) || 'Kreator'
  );
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalTab, setAddModalTab] = useState<CardType>('youtube');
  const [activeTool, setActiveTool] = useState<CanvasTool>('select');
  const [searchQuery, setSearchQuery] = useState('');

  // Undo & Redo History Stacks (Ctrl+Z / Ctrl+Y)
  const [undoStack, setUndoStack] = useState<CanvasCard[][]>([]);
  const [redoStack, setRedoStack] = useState<CanvasCard[][]>([]);

  const loadedUserIdRef = useRef<string | null>(null);
  const lastSyncedSnapshotRef = useRef<{ userId: string; snapshot: WorkspaceSnapshot } | null>(null);

  // Listen to Supabase auth session
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecked(true);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      if (data.session) {
        setLocalGuestMode(false);
      }
      setAuthChecked(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession) {
        setLocalGuestMode(false);
        setAuthModalOpen(false);
      } else {
        loadedUserIdRef.current = null;
        lastSyncedSnapshotRef.current = null;
        setSyncStatus('local');
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Load workspace from Supabase whenever a user signs in
  useEffect(() => {
    const user = session?.user;
    if (!user || !isSupabaseConfigured) return;
    if (loadedUserIdRef.current === user.id) return;

    let cancelled = false;
    loadedUserIdRef.current = user.id;
    setCloudLoading(true);
    setSyncStatus('saving');

    (async () => {
      try {
        const [workspace, prefs] = await Promise.all([
          loadCloudWorkspace(user.id),
          loadCloudPreferences(user.id)
        ]);
        if (cancelled) return;

        let nextBoards = workspace.boards;
        let nextInbox = workspace.inbox;

        if (workspace.isEmptyAccount) {
          const seeded = await seedInitialCloudWorkspace(user.id);
          if (cancelled) return;
          nextBoards = seeded.boards;
          nextInbox = seeded.inbox;
        }

        lastSyncedSnapshotRef.current = {
          userId: user.id,
          snapshot: { boards: nextBoards, inbox: nextInbox }
        };

        setBoards(nextBoards);
        setInbox(nextInbox);

        const resolvedActiveId =
          prefs?.activeBoardId && nextBoards.some((b) => b.id === prefs.activeBoardId)
            ? prefs.activeBoardId
            : nextBoards[0]?.id || '';
        setActiveBoardId(resolvedActiveId);

        const metaName =
          typeof user.user_metadata?.full_name === 'string'
            ? user.user_metadata.full_name
            : user.email?.split('@')[0];
        const resolvedName = prefs?.profileName || metaName || 'Kreator';
        setProfileName(resolvedName);

        if (!prefs) {
          void saveCloudPreferences(user.id, {
            profileName: resolvedName,
            activeBoardId: resolvedActiveId
          });
        }

        setSyncStatus('synced');
        setSyncError(null);
      } catch (err) {
        console.error('Failed to load cloud workspace:', err);
        if (!cancelled) {
          loadedUserIdRef.current = null;
          setSyncStatus('error');
          setSyncError(formatCloudError(err));
        }
      } finally {
        if (!cancelled) setCloudLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session?.user, syncRetryTick]);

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

  // Local mode persistence (only when NOT signed into cloud so accounts stay isolated)
  useEffect(() => {
    if (session?.user) return;
    const timer = setTimeout(() => {
      saveBoards(boards);
    }, 350);
    return () => clearTimeout(timer);
  }, [boards, session?.user]);

  useEffect(() => {
    if (session?.user) {
      if (activeBoardId && !cloudLoading) {
        void saveCloudPreferences(session.user.id, { activeBoardId });
      }
      return;
    }
    saveActiveBoardId(activeBoardId);
  }, [activeBoardId, session?.user, cloudLoading]);

  useEffect(() => {
    if (session?.user) return;
    saveInbox(inbox);
  }, [inbox, session?.user]);

  // Cloud incremental sync (boards, cards, inbox, and Storage media upload)
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId || cloudLoading) return;
    const last = lastSyncedSnapshotRef.current;
    if (!last || last.userId !== userId) return;

    setSyncStatus('saving');
    const timer = window.setTimeout(async () => {
      const latestPrev = lastSyncedSnapshotRef.current;
      if (!latestPrev || latestPrev.userId !== userId) return;

      const currentSnapshot: WorkspaceSnapshot = { boards, inbox };
      try {
        const { uploadedMediaCards } = await syncWorkspaceDiff(
          userId,
          latestPrev.snapshot,
          currentSnapshot
        );

        let finalBoards = boards;
        let finalInbox = inbox;

        if (uploadedMediaCards.size > 0) {
          finalBoards = boards.map((b) => ({
            ...b,
            cards: b.cards.map((c) => uploadedMediaCards.get(c.id) || c)
          }));
          finalInbox = inbox.map((c) => uploadedMediaCards.get(c.id) || c);

          lastSyncedSnapshotRef.current = {
            userId,
            snapshot: { boards: finalBoards, inbox: finalInbox }
          };
          setBoards(finalBoards);
          setInbox(finalInbox);
        } else {
          lastSyncedSnapshotRef.current = {
            userId,
            snapshot: currentSnapshot
          };
        }

        setSyncStatus('synced');
        setSyncError(null);
      } catch (err) {
        console.error('Cloud sync failed:', err);
        setSyncStatus('error');
        setSyncError(formatCloudError(err));
      }
    }, 500);

    return () => window.clearTimeout(timer);
  }, [boards, inbox, session?.user?.id, cloudLoading, syncRetryTick]);

  const handleUpdateProfileName = (nextName: string) => {
    setProfileName(nextName);
    if (session?.user) {
      void saveCloudPreferences(session.user.id, { profileName: nextName });
    } else {
      localStorage.setItem(PROFILE_KEY, nextName);
    }
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    loadedUserIdRef.current = null;
    lastSyncedSnapshotRef.current = null;
    setSession(null);
    setView('home');
    const localB = loadBoards();
    setBoards(localB);
    setActiveBoardId(loadActiveBoardId(localB));
    setInbox(loadInbox());
    setProfileName(localStorage.getItem(PROFILE_KEY) || 'Kreator');
    setSyncStatus('local');
  };

  const handleImportLocalToCloud = () => {
    if (!session?.user) return;
    const localBoards = loadBoards();
    const localInbox = loadInbox();
    const cloned = cloneWorkspaceWithFreshIds(localBoards, localInbox);
    setBoards((prev) => [...prev, ...cloned.boards]);
    setInbox((prev) => [...cloned.inbox, ...prev]);
  };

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
      id: createCloudId('board'),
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

  if (isSupabaseConfigured && !authChecked) {
    return (
      <div className="fixed inset-0 grid place-items-center bg-[#0b0b0c] text-neutral-300 text-sm">
        Memuat sesi Reftha...
      </div>
    );
  }

  if (isSupabaseConfigured && !session && !localGuestMode) {
    return (
      <LiquidGlassProvider>
        <AuthScreen onContinueLocal={() => setLocalGuestMode(true)} />
      </LiquidGlassProvider>
    );
  }

  if (cloudLoading) {
    return (
      <div className="fixed inset-0 grid place-items-center bg-[#0b0b0c] text-neutral-300 text-sm">
        Menyinkronkan workspace cloud...
      </div>
    );
  }

  const safeActiveBoard = activeBoard || INITIAL_BOARDS[0];
  const hasLocalData = Boolean(
    localStorage.getItem('reftha_boards_data_v1') || localStorage.getItem('reftha_inbox_v1')
  );

  // Calculate center of screen in canvas coordinates
  const canvasCenter = {
    x: (-safeActiveBoard.viewport.x + window.innerWidth / 2) / safeActiveBoard.viewport.zoom - 180,
    y: (-safeActiveBoard.viewport.y + window.innerHeight / 2) / safeActiveBoard.viewport.zoom - 150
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
          cloudUser={
            session?.user
              ? {
                  id: session.user.id,
                  email: session.user.email,
                  name: profileName
                }
              : null
          }
          syncStatus={syncStatus}
          syncError={syncError}
          onRetrySync={() => {
            if (!lastSyncedSnapshotRef.current) {
              loadedUserIdRef.current = null;
            }
            setSyncError(null);
            setSyncRetryTick((t) => t + 1);
          }}
          canUseCloud={isSupabaseConfigured}
          hasLocalData={hasLocalData}
          profileName={profileName}
          onUpdateProfileName={handleUpdateProfileName}
          onOpenAuth={() => setAuthModalOpen(true)}
          onSignOut={handleSignOut}
          onImportLocalToCloud={handleImportLocalToCloud}
        />
      ) : (
        <div className="relative w-screen h-screen overflow-hidden bg-[#0b0b0c] font-sans">
          <Toolbar
            onGoHome={() => setView('home')}
            boards={boards}
            activeBoardId={safeActiveBoard.id}
            onSelectBoard={setActiveBoardId}
            onCreateBoard={handleCreateBoard}
            onOpenAddModal={handleOpenAddModal}
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            zoom={safeActiveBoard.viewport.zoom}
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
            cards={safeActiveBoard.cards}
            onUpdateCard={handleUpdateCard}
            onUpdateCards={handleUpdateCards}
            onDeleteCard={handleDeleteCard}
            onDeleteCards={handleDeleteCards}
            onAddCard={handleAddCard}
            onPushUndoSnapshot={pushUndoSnapshot}
            onUndo={handleUndo}
            onRedo={handleRedo}
            viewport={safeActiveBoard.viewport}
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

      {authModalOpen && isSupabaseConfigured && (
        <AuthScreen isModal onClose={() => setAuthModalOpen(false)} />
      )}
    </LiquidGlassProvider>
  );
};

export default App;
