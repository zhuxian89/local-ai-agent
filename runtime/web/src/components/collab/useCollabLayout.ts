import React, { useRef, useMemo, useState, useEffect } from "react";
import { isIdeaRuntime } from "../../services/ideaBridge";
import type { CollabShellProps } from "./collabShellTypes";

const SB_WIDTH_KEY = "mindfs.collab.sidebarWidth";
const CARDS_PCT_KEY = "mindfs.collab.cardsPercent";

function readNumberStorage(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = Number(window.localStorage.getItem(key));
    if (Number.isFinite(raw) && raw >= min && raw <= max) return raw;
  } catch {
    // storage unavailable
  }
  return fallback;
}

function writeNumberStorage(key: string, value: number) {
  try {
    window.localStorage.setItem(key, String(Math.round(value)));
  } catch {
    // storage unavailable
  }
}

export function useCollabLayout(
  props: Pick<CollabShellProps, "isMobile" | "projectName" | "projects" | "remotePhone" | "rootId">,
) {
  const { isMobile, projectName, projects, remotePhone, rootId } = props;

  const shellRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const projectNameCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of projects) {
      counts.set(item.name, (counts.get(item.name) || 0) + 1);
    }
    return counts;
  }, [projects]);
  const currentProjectOption = useMemo(
    () => (rootId ? projects.find((item) => item.id === rootId) || null : null),
    [projects, rootId],
  );
  const displayProjectName = currentProjectOption?.name || projectName || "";
  const currentProjectPath = currentProjectOption?.path || "";
  const [shellWidth, setShellWidth] = useState<number>(() => (typeof window !== "undefined" ? window.innerWidth : 1200));
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => !isIdeaRuntime && !isMobile && !remotePhone);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => readNumberStorage(SB_WIDTH_KEY, 236, 180, 360));
  const [cardsPercent, setCardsPercent] = useState<number>(() => readNumberStorage(CARDS_PCT_KEY, 46, 28, 72));
  const [detailCollapsed, setDetailCollapsed] = useState(false);
  const [stackedLevel, setStackedLevel] = useState<"cards" | "detail">("cards");
  const [filterState, setFilterState] = useState<"all" | "wait" | "running">("all");
  // Observe container width so IDEA narrow toolwindow & phone switch smoothly to 2-layer mode
  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setShellWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const isNarrow = isMobile || remotePhone || shellWidth < 740;
  const availableWorkspaceWidth = isNarrow ? shellWidth : shellWidth - (sidebarOpen ? sidebarWidth : 44);
  const isStacked = isMobile || remotePhone || availableWorkspaceWidth < 640;
  const usePhoneConversationChrome = isMobile || remotePhone;
  const [phoneActivityHost, setPhoneActivityHost] = useState<HTMLDivElement | null>(null);
  const [desktopActivityHost, setDesktopActivityHost] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (isNarrow) setSidebarOpen(false);
  }, [isNarrow]);
  // Drag splitters
  const startSidebarDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: PointerEvent) => {
      const next = Math.min(360, Math.max(180, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
      writeNumberStorage(SB_WIDTH_KEY, next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };
  const startCardsDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const rect = workspaceRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const onMove = (ev: PointerEvent) => {
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(72, Math.max(28, pct));
      setCardsPercent(clamped);
      writeNumberStorage(CARDS_PCT_KEY, clamped);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };
  const sidebarSwipeRef = useRef<{ x: number; y: number } | null>(null);

  function resetSidebarWidth() {
    setSidebarWidth(236);
    writeNumberStorage(SB_WIDTH_KEY, 236);
  }

  function resetCardsPercent() {
    setCardsPercent(46);
    writeNumberStorage(CARDS_PCT_KEY, 46);
  }

  return {
    cardsPercent,
    currentProjectPath,
    desktopActivityHost,
    detailCollapsed,
    displayProjectName,
    filterState,
    isNarrow,
    isStacked,
    phoneActivityHost,
    projectNameCounts,
    resetCardsPercent,
    setDesktopActivityHost,
    setDetailCollapsed,
    setFilterState,
    setPhoneActivityHost,
    setSidebarOpen,
    resetSidebarWidth,
    setStackedLevel,
    shellRef,
    sidebarOpen,
    sidebarSwipeRef,
    sidebarWidth,
    stackedLevel,
    startCardsDrag,
    startSidebarDrag,
    usePhoneConversationChrome,
    workspaceRef,
  };
}
