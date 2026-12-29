"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Delete,
  FilePlus2,
  Folder,
  FolderPlus,
  Info,
  MoreVertical,
  Printer,
  RefreshCw,
  Save,
  Search,
  X,
} from "lucide-react";
import {
  ANGLE_SIZES,
  buildWorkOrderText,
  calculateAngle,
  findAngleSpec,
  fmtNum,
  getDimRange,
  SEAM_SIDE_LABELS,
  SHAPE_META,
  switchShapePreservingDims,
  THICKNESS_LIST,
  type CalcResult,
  type DimField,
} from "@/lib/angle-calc";
import {
  computeShapeGeom,
  DrawingThumbSVG,
  FinishedShapeSVG,
  UnfoldedNotchSVG,
} from "@/components/AngleDiagrams";
import { getDescendantIds } from "@/components/FolderTreePane";
import { SwipeToDeleteRow } from "@/components/SwipeToDeleteRow";
import type {
  DrawingDraft,
  DrawingRow,
  FolderRow,
  SeamSide,
  ShapeType,
  Thickness,
} from "@/types/database";

type DimKey = DimField;
type SheetState = "closed" | "mid" | "full";

interface MobileSheetAppProps {
  folders: FolderRow[];
  drawings: DrawingRow[];
  selectedFolderId: string | null;
  draft: DrawingDraft;
  calc: CalcResult;
  isDirty: boolean;
  saving: boolean;
  syncing: boolean;
  searchQuery: string;
  shapeFilter: ShapeType | "all";
  onSelectFolder: (folderId: string | null) => void;
  onCreateFolder: (name: string, parentId: string | null) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onSearchChange: (q: string) => void;
  onShapeFilterChange: (f: ShapeType | "all") => void;
  onSelectDrawing: (item: DrawingRow) => void;
  onNewDrawing: () => void;
  onMoveDrawing: (drawingId: string, folderId: string) => Promise<void>;
  onDuplicateDrawing: (item: DrawingRow) => Promise<void>;
  onDeleteDrawing: (item: DrawingRow) => Promise<void>;
  onChangeDraft: (updater: (prev: DrawingDraft) => DrawingDraft) => void;
  onSave: (asNew: boolean) => Promise<void>;
  onRefresh: () => Promise<void>;
  onOpenPrint: () => void;
  onNotify: (msg: string) => void;
}

const STAGE_W = 360;
const STAGE_H = 228;
const DIM_LABELS: Record<DimKey, string> = {
  dim_a: "A",
  dim_b: "B",
  dim_c: "C",
  dim_d: "D",
};

export function MobileSheetApp({
  folders,
  drawings,
  selectedFolderId,
  draft,
  calc,
  isDirty,
  saving,
  syncing,
  searchQuery,
  shapeFilter,
  onSelectFolder,
  onCreateFolder,
  onDeleteFolder,
  onSearchChange,
  onShapeFilterChange,
  onSelectDrawing,
  onNewDrawing,
  onMoveDrawing,
  onDuplicateDrawing,
  onDeleteDrawing,
  onChangeDraft,
  onSave,
  onRefresh,
  onOpenPrint,
  onNotify,
}: MobileSheetAppProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sheetDragStartY = useRef<number | null>(null);

  const [sheet, setSheet] = useState<SheetState>("closed");
  const [sheetTab, setSheetTab] = useState<"files" | "folders">("files");
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [keypadKey, setKeypadKey] = useState<DimKey | null>(null);
  const [keypadBuf, setKeypadBuf] = useState("");
  const [keypadFresh, setKeypadFresh] = useState(true);
  const [keypadError, setKeypadError] = useState<string | null>(null);
  const [dimMode, setDimMode] = useState<"both" | "cum">("both");
  const [showFormulas, setShowFormulas] = useState(false);
  const [creatingParentId, setCreatingParentId] = useState<string | null | undefined>(undefined);
  const [newFolderName, setNewFolderName] = useState("");
  const [copied, setCopied] = useState(false);

  const angleSpec = useMemo(
    () => findAngleSpec(draft.angle_size, draft.thickness),
    [draft.angle_size, draft.thickness]
  );
  const isMinSWarning =
    draft.shape === "ro" &&
    (calc.A < angleSpec.minS || calc.B < angleSpec.minS);

  const geom = useMemo(
    () => computeShapeGeom(calc, STAGE_W, STAGE_H, { l: 64, r: 64, t: 38, b: 38 }),
    [calc]
  );

  const folderMap = useMemo(() => {
    const m = new Map<string, FolderRow>();
    for (const f of folders) m.set(f.id, f);
    return m;
  }, [folders]);

  const filteredDrawings = useMemo(() => {
    const scopeIds = selectedFolderId ? getDescendantIds(folders, selectedFolderId) : null;
    const q = searchQuery.trim().toLowerCase();
    return drawings.filter((d) => {
      if (scopeIds && !scopeIds.has(d.folder_id)) return false;
      if (shapeFilter !== "all" && d.shape !== shapeFilter) return false;
      if (q) {
        const hay = `${d.name} ${d.dim_a} ${d.dim_b} ${d.angle_size} ${d.memo} ${SHAPE_META[d.shape].name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [drawings, folders, searchQuery, selectedFolderId, shapeFilter]);

  const folderSummary = useMemo(() => {
    const scopeIds = selectedFolderId ? getDescendantIds(folders, selectedFolderId) : null;
    const scoped = scopeIds ? drawings.filter((d) => scopeIds.has(d.folder_id)) : drawings;
    let totalMm = 0;
    let pieces = 0;
    const bySteel = new Map<string, { label: string; mm: number; pieces: number }>();

    for (const d of scoped) {
      const qty = Math.max(1, d.quantity || 1);
      const len = calculateAngle(d).totalL * qty;
      totalMm += len;
      pieces += qty;
      const sp = findAngleSpec(d.angle_size, d.thickness);
      const cur = bySteel.get(sp.id) ?? { label: sp.label, mm: 0, pieces: 0 };
      cur.mm += len;
      cur.pieces += qty;
      bySteel.set(sp.id, cur);
    }
    return {
      count: scoped.length,
      pieces,
      totalMm,
      bars55: Math.ceil(totalMm / 5400),
      bars60: Math.ceil(totalMm / 5900),
      breakdown: Array.from(bySteel.values()).sort((a, b) => b.mm - a.mm),
    };
  }, [drawings, folders, selectedFolderId]);

  const applyDimValue = (key: DimKey, val: number) => {
    const { min, max } = getDimRange(
      draft.shape,
      draft.seam_side,
      draft.dim_a,
      draft.dim_b,
      key
    );
    const clamped = Math.max(min, Math.min(max, val));
    onChangeDraft((prev) => {
      const next = { ...prev, [key]: clamped };
      if (prev.shape === "ro") {
        const isVert = prev.seam_side === "left" || prev.seam_side === "right";
        const seamTotal = isVert ? next.dim_b : next.dim_a;
        if ((isVert && key === "dim_b") || (!isVert && key === "dim_a")) {
          const nextC = Math.min(next.dim_c, Math.max(10, seamTotal - 10));
          next.dim_c = nextC;
          next.dim_d = Math.max(10, seamTotal - nextC);
        } else if (key === "dim_c") {
          const nextC = Math.min(clamped, Math.max(10, seamTotal - 10));
          next.dim_c = nextC;
          next.dim_d = Math.max(10, seamTotal - nextC);
        } else if (key === "dim_d") {
          const nextD = Math.min(clamped, Math.max(10, seamTotal - 10));
          next.dim_d = nextD;
          next.dim_c = Math.max(10, seamTotal - nextD);
        }
      }
      return next;
    });
  };

  const openKeypad = (key: DimKey) => {
    setSheet("closed");
    setKeypadKey(key);
    setKeypadBuf(fmtNum(draft[key]));
    setKeypadFresh(true);
    setKeypadError(null);
  };

  const keypadRange = useMemo(() => {
    if (!keypadKey) return { min: 10, max: 5000 };
    return getDimRange(
      draft.shape,
      draft.seam_side,
      draft.dim_a,
      draft.dim_b,
      keypadKey
    );
  }, [draft.dim_a, draft.dim_b, draft.seam_side, draft.shape, keypadKey]);

  const handleKeypadPress = (action: string) => {
    if (!keypadKey) return;
    const { min, max } = keypadRange;

    if (action === "done") {
      const trimmed = keypadBuf.trim();
      const num = Number(trimmed);
      if (trimmed === "" || Number.isNaN(num) || num < min || num > max) {
        const displayVal = trimmed === "" ? "空欄" : trimmed;
        setKeypadError(
          `「${displayVal}」は入力できません（入力可能範囲: ${fmtNum(min)}〜${fmtNum(max)} mm）`
        );
        return;
      }
      setKeypadError(null);
      applyDimValue(keypadKey, num);
      setKeypadKey(null);
      return;
    }
    if (action === "cancel") {
      setKeypadError(null);
      setKeypadKey(null);
      return;
    }
    setKeypadError(null);
    if (action === "-10" || action === "+10") {
      const delta = action === "+10" ? 10 : -10;
      const rawNext = (Number(keypadBuf) || 0) + delta;
      if (rawNext < min || rawNext > max) {
        const clamped = Math.max(min, Math.min(max, rawNext));
        setKeypadBuf(String(clamped));
        setKeypadFresh(false);
        setKeypadError(`入力可能範囲は ${fmtNum(min)}〜${fmtNum(max)} mm です`);
        applyDimValue(keypadKey, clamped);
        return;
      }
      setKeypadBuf(String(rawNext));
      setKeypadFresh(false);
      applyDimValue(keypadKey, rawNext);
      return;
    }
    if (action === "back") {
      const nextStr = keypadFresh ? "" : keypadBuf.slice(0, -1);
      setKeypadBuf(nextStr || "0");
      setKeypadFresh(false);
      const n = Number(nextStr);
      if (nextStr !== "" && !Number.isNaN(n) && n >= min && n <= max) {
        applyDimValue(keypadKey, n);
      }
      return;
    }
    // Digit or "00"
    const base = keypadFresh || keypadBuf === "0" ? "" : keypadBuf;
    const nextStr = (base + action).slice(0, 4);
    setKeypadBuf(nextStr || "0");
    setKeypadFresh(false);
    const n = Number(nextStr);
    if (!Number.isNaN(n) && n >= min && n <= max) {
      applyDimValue(keypadKey, n);
    }
  };

  const handleShapeChange = (shape: ShapeType) => {
    if (draft.shape === shape) return;
    setKeypadKey(null);
    setKeypadError(null);
    const { next, note } = switchShapePreservingDims(draft, shape);
    onChangeDraft(() => next);
    if (note) onNotify(note);
  };

  const handleThicknessChange = (t: Thickness) => {
    const match = ANGLE_SIZES.find((a) => a.thickness === t);
    onChangeDraft((prev) => ({
      ...prev,
      thickness: t,
      angle_size:
        findAngleSpec(prev.angle_size, t).thickness === t
          ? prev.angle_size
          : match?.id ?? prev.angle_size,
    }));
  };

  const handleSeamSideChange = (side: SeamSide) => {
    onChangeDraft((prev) => {
      const tot = side === "left" || side === "right" ? prev.dim_b : prev.dim_a;
      const nextC = Math.max(20, Math.min(tot - 20, Math.round(tot / 3 / 10) * 10));
      return { ...prev, seam_side: side, dim_c: nextC, dim_d: tot - nextC };
    });
    onNotify(`合わせ目を「${SEAM_SIDE_LABELS[side]}」へ移動`);
  };

  const startSeamDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sx = rect.width / STAGE_W;
    const sy = rect.height / STAGE_H;
    const side = calc.seamSide;
    const startX = e.clientX;
    const startY = e.clientY;
    const startC = calc.C;
    const seamTotal = calc.seamTotal;
    const edgePx = side === "left" || side === "right" ? geom.rh * sy : geom.rw * sx;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let dRatio = 0;
      if (side === "left") dRatio = -dy / Math.max(1, edgePx);
      else if (side === "right") dRatio = dy / Math.max(1, edgePx);
      else if (side === "top") dRatio = dx / Math.max(1, edgePx);
      else dRatio = -dx / Math.max(1, edgePx);

      let nextC = Math.round((startC + dRatio * seamTotal) / 10) * 10;
      nextC = Math.max(10, Math.min(seamTotal - 10, nextC));
      onChangeDraft((prev) => ({ ...prev, dim_c: nextC, dim_d: seamTotal - nextC }));
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Bottom sheet vertical swipe gesture
  const onSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    sheetDragStartY.current = e.clientY;
  };
  const onSheetPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (sheetDragStartY.current === null) return;
    const dy = e.clientY - sheetDragStartY.current;
    sheetDragStartY.current = null;
    if (dy < -28) {
      setSheet((s) => (s === "closed" ? "mid" : "full"));
    } else if (dy > 28) {
      setSheet((s) => (s === "full" ? "mid" : "closed"));
    }
  };

  const handleCopy = async () => {
    const text = buildWorkOrderText(draft.name || "無題", draft.angle_size, draft.quantity, calc);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify("加工寸法・ノッチ位置をコピーしました");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify("コピーに失敗しました");
    }
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    await onCreateFolder(trimmed, creatingParentId ?? null);
    setNewFolderName("");
    setCreatingParentId(undefined);
  };

  // Overlay coordinate helper in percentages
  const pct = (x: number, y: number, padX = 40, padY = 16): React.CSSProperties => ({
    left: `${(Math.max(padX, Math.min(STAGE_W - padX, x)) / STAGE_W) * 100}%`,
    top: `${(Math.max(padY, Math.min(STAGE_H - padY, y)) / STAGE_H) * 100}%`,
  });

  const dimPills: Array<{ key: DimKey; label: string; value: number; x: number; y: number; seam?: boolean }> = [];
  let handlePos = { x: geom.seamX, y: geom.seamY };
  const edgeBtns: Array<{ side: SeamSide; x: number; y: number }> = [];

  if (draft.shape === "ro") {
    const { x0, y0, rw, rh, seamX, seamY } = geom;
    const clampY = (y: number) =>
      Math.max(y0 + 30, Math.min(y0 + rh - 30, y));
    const clampX = (x: number) =>
      Math.max(x0 + 52, Math.min(x0 + rw - 52, x));

    if (calc.seamSide === "left") {
      dimPills.push(
        { key: "dim_a", label: "A", value: draft.dim_a, x: x0 + rw / 2, y: y0 - 18 },
        { key: "dim_b", label: "B", value: draft.dim_b, x: x0 + rw + 36, y: y0 + rh / 2 },
        { key: "dim_d", label: "D", value: draft.dim_d, x: x0 - 36, y: y0 + (seamY - y0) / 2, seam: true },
        { key: "dim_c", label: "C", value: draft.dim_c, x: x0 - 36, y: seamY + (y0 + rh - seamY) / 2, seam: true }
      );
      handlePos = { x: x0 + Math.min(rw * 0.44, 58), y: clampY(seamY) };
      edgeBtns.push(
        { side: "top", x: x0 + rw * 0.18, y: y0 - 16 },
        { side: "right", x: x0 + rw + 34, y: y0 + 16 },
        { side: "bottom", x: x0 + rw / 2, y: y0 + rh + 18 }
      );
    } else if (calc.seamSide === "right") {
      dimPills.push(
        { key: "dim_a", label: "A", value: draft.dim_a, x: x0 + rw / 2, y: y0 - 18 },
        { key: "dim_b", label: "B", value: draft.dim_b, x: x0 - 36, y: y0 + rh / 2 },
        { key: "dim_c", label: "C", value: draft.dim_c, x: x0 + rw + 36, y: y0 + (seamY - y0) / 2, seam: true },
        { key: "dim_d", label: "D", value: draft.dim_d, x: x0 + rw + 36, y: seamY + (y0 + rh - seamY) / 2, seam: true }
      );
      handlePos = { x: x0 + rw - Math.min(rw * 0.44, 58), y: clampY(seamY) };
      edgeBtns.push(
        { side: "left", x: x0 - 34, y: y0 + 16 },
        { side: "top", x: x0 + rw * 0.18, y: y0 - 16 },
        { side: "bottom", x: x0 + rw / 2, y: y0 + rh + 18 }
      );
    } else if (calc.seamSide === "top") {
      dimPills.push(
        { key: "dim_a", label: "A", value: draft.dim_a, x: x0 + rw / 2, y: y0 + rh + 18 },
        { key: "dim_b", label: "B", value: draft.dim_b, x: x0 + rw + 36, y: y0 + rh / 2 },
        { key: "dim_c", label: "C", value: draft.dim_c, x: x0 + (seamX - x0) / 2, y: y0 - 18, seam: true },
        { key: "dim_d", label: "D", value: draft.dim_d, x: seamX + (x0 + rw - seamX) / 2, y: y0 - 18, seam: true }
      );
      handlePos = { x: clampX(seamX), y: y0 + 30 };
      edgeBtns.push(
        { side: "left", x: x0 - 34, y: y0 + rh / 2 },
        { side: "right", x: x0 + rw + 34, y: y0 + 16 },
        { side: "bottom", x: x0 + rw * 0.18, y: y0 + rh + 18 }
      );
    } else {
      dimPills.push(
        { key: "dim_a", label: "A", value: draft.dim_a, x: x0 + rw / 2, y: y0 - 18 },
        { key: "dim_b", label: "B", value: draft.dim_b, x: x0 + rw + 36, y: y0 + rh / 2 },
        { key: "dim_d", label: "D", value: draft.dim_d, x: x0 + (seamX - x0) / 2, y: y0 + rh + 18, seam: true },
        { key: "dim_c", label: "C", value: draft.dim_c, x: seamX + (x0 + rw - seamX) / 2, y: y0 + rh + 18, seam: true }
      );
      handlePos = { x: clampX(seamX), y: y0 + rh - 30 };
      edgeBtns.push(
        { side: "left", x: x0 - 34, y: y0 + rh / 2 },
        { side: "top", x: x0 + rw * 0.18, y: y0 - 16 },
        { side: "right", x: x0 + rw + 34, y: y0 + 16 }
      );
    }
  } else if (draft.shape === "ko") {
    dimPills.push(
      { key: "dim_a", label: "A", value: draft.dim_a, x: geom.x0 - 36, y: geom.yA + geom.hA / 2 },
      { key: "dim_b", label: "B", value: draft.dim_b, x: geom.x0 + geom.rw / 2, y: geom.yBottom + 18 },
      { key: "dim_c", label: "C", value: draft.dim_c, x: geom.x0 + geom.rw + 36, y: geom.yC + geom.hC / 2 }
    );
  } else {
    dimPills.push(
      { key: "dim_a", label: "A", value: draft.dim_a, x: geom.x0 - 36, y: geom.y0 + geom.rh / 2 },
      { key: "dim_b", label: "B", value: draft.dim_b, x: geom.x0 + geom.rw / 2, y: geom.y0 + geom.rh + 18 }
    );
  }

  // Flat hierarchical folder list with depth for rendering inside the sheet
  const orderedFolders = useMemo(() => {
    const out: Array<{ folder: FolderRow; depth: number }> = [];
    const visit = (parentId: string | null, depth: number) => {
      folders
        .filter((f) => (f.parent_id ?? null) === parentId)
        .forEach((f) => {
          out.push({ folder: f, depth });
          visit(f.id, depth + 1);
        });
    };
    visit(null, 0);
    return out;
  }, [folders]);

  const activeFolderLabel = folderMap.get(draft.folder_id)?.name ?? "フォルダ未選択";

  return (
    <div className="flex lg:hidden flex-col h-[100dvh] w-screen overflow-hidden bg-[var(--bg)] text-[var(--fg)] relative safe-top">
      {/* Compact iPhone Top Header */}
      <header className="px-3 py-2 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center rounded-xl bg-[var(--surface-muted)] p-0.5 border border-[var(--border)]">
          {(["ro", "ko", "l"] as ShapeType[]).map((sh) => (
            <button
              key={sh}
              type="button"
              onClick={() => handleShapeChange(sh)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                draft.shape === sh
                  ? "bg-[var(--primary)] text-white shadow-xs"
                  : "text-[var(--fg-muted)]"
              }`}
            >
              {SHAPE_META[sh].name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="p-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg-muted)]"
            aria-label="寸法コピー"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenPrint}
            className="p-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg-muted)]"
            aria-label="A4加工指示書印刷"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={syncing}
            className="p-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg-muted)]"
            aria-label="最新一覧を再読み込み"
            title="クラウドから最新一覧を再読み込み（編集中の保存は下の保存ボタン）"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {/* Steel Size & Thickness Strip */}
      <div className="px-3 py-1.5 border-b border-[var(--border)] bg-[var(--surface)]/90 space-y-1 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <select
              aria-label="アングル材サイズ"
              value={angleSpec.id}
              onChange={(e) => {
                const sp = ANGLE_SIZES.find((a) => a.id === e.target.value);
                if (!sp) return;
                onChangeDraft((prev) => ({ ...prev, angle_size: sp.id, thickness: sp.thickness }));
                onNotify(
                  `鋼材を L-${sp.label}t に変更（最小S:${sp.minS}mm ／ 全長計算は板厚${sp.thickness}tで算出）`
                );
              }}
              className="px-2 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] mono-num text-xs font-bold shrink-0"
            >
              {ANGLE_SIZES.map((a) => (
                <option key={a.id} value={a.id}>
                  L-{a.label}t
                </option>
              ))}
            </select>
            <span className="mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg-muted)] whitespace-nowrap">
              最小S:{angleSpec.minS}
            </span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto thin-scroll">
            {THICKNESS_LIST.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleThicknessChange(t)}
                className={`px-2 py-1 rounded-md mono-num text-xs font-bold border shrink-0 ${
                  draft.thickness === t
                    ? "bg-[var(--primary)] text-white border-[var(--primary)]"
                    : "bg-[var(--surface-muted)] border-[var(--border)]"
                }`}
              >
                {t}t
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Full-Screen Direct Diagram Workspace */}
      <main className="flex-1 overflow-y-auto thin-scroll px-3 pt-2.5 pb-28 space-y-2.5 min-h-0">
        {/* Name + Qty + Huge Total L */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 min-w-0">
            <input
              type="text"
              value={draft.name}
              onChange={(e) => onChangeDraft((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="図面名を入力..."
              className="w-full bg-transparent text-sm font-black truncate focus:outline-none focus:underline"
            />
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--fg-muted)] mt-1">
              <button
                type="button"
                onClick={() => {
                  setKeypadKey(null);
                  setSheetTab("folders");
                  setSheet("mid");
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold max-w-[165px] transition active:scale-95 ${
                  folderMap.has(draft.folder_id)
                    ? "bg-[var(--surface)] border-[var(--border)] text-[var(--fg)]"
                    : "bg-amber-500/12 border-amber-500/60 text-amber-700 dark:text-amber-300"
                }`}
              >
                <Folder className="w-3 h-3 text-[var(--primary)] shrink-0" />
                <span className="truncate">
                  {folderMap.has(draft.folder_id) ? activeFolderLabel : "フォルダを選択"}
                </span>
                <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
              </button>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] mono-num font-bold text-[var(--fg)]">
                <button
                  type="button"
                  onClick={() =>
                    onChangeDraft((p) => ({ ...p, quantity: Math.max(1, p.quantity - 1) }))
                  }
                  className="px-1 text-[var(--primary)]"
                >
                  −
                </button>
                ×{draft.quantity}本
                <button
                  type="button"
                  onClick={() =>
                    onChangeDraft((p) => ({ ...p, quantity: Math.min(999, p.quantity + 1) }))
                  }
                  className="px-1 text-[var(--primary)]"
                >
                  ＋
                </button>
              </span>
              {isDirty ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void onSave(false)}
                  className="px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 font-bold text-[10px]"
                  title="タップしてクラウドへ保存"
                >
                  未保存
                </button>
              ) : draft.id ? (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                  保存済
                </span>
              ) : null}
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[10px] font-bold text-[var(--fg-muted)] leading-none">
              切断全長 L
            </div>
            <div className="mono-num text-2xl font-black text-[var(--primary)] leading-tight">
              {fmtNum(calc.totalL)}
              <span className="text-xs font-bold ml-0.5">mm</span>
            </div>
          </div>
        </div>

        {/* Alerts */}
        {isMinSWarning && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-amber-500/50 bg-amber-500/10 text-[11px] font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>
              L-{angleSpec.label} の最小S寸法は <strong>{angleSpec.minS}mm</strong> です
            </span>
          </div>
        )}
        {draft.thickness >= 6 && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/8 text-[11px]">
            <Info className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            <span>厚板 {draft.thickness}t：MW-50別売刃物「ポンチノッチ特」の使用推奨</span>
          </div>
        )}

        {/* Direct Diagram Card */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xs">
          <div className="text-[10px] text-[var(--fg-muted)] text-center mb-0.5">
            {draft.shape === "ro"
              ? "数値タップで現場テンキー起動 ／ 赤い「合わせ目」ドラッグ移動"
              : "青い数値枠をタップして現場テンキーで入力"}
          </div>

          <div
            ref={stageRef}
            className="relative w-full max-w-[400px] mx-auto"
            style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}
          >
            <FinishedShapeSVG
              calc={calc}
              width={STAGE_W}
              height={STAGE_H}
              pad={{ l: 64, r: 64, t: 38, b: 38 }}
              idPrefix="msh"
            />

            {/* Tappable Dimension Pills -> Opens Shop-Floor Keypad */}
            {dimPills.map((b) => {
              const isActive = keypadKey === b.key;
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => openKeypad(b.key)}
                  style={pct(b.x, b.y)}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-0.5 px-2 py-1 rounded-lg border-[1.5px] shadow-md whitespace-nowrap transition ${
                    isActive
                      ? "bg-[var(--primary)] text-white border-[var(--primary)] scale-110"
                      : b.seam
                      ? "bg-[var(--surface)] border-[var(--danger)] text-[var(--fg)]"
                      : "bg-[var(--surface)] border-[var(--primary)] text-[var(--fg)]"
                  }`}
                >
                  <span
                    className={`text-[10px] font-black ${
                      isActive ? "text-white" : b.seam ? "text-[var(--danger)]" : "text-[var(--primary)]"
                    }`}
                  >
                    {b.label}=
                  </span>
                  <span className="mono-num text-xs font-black">{fmtNum(b.value)}</span>
                </button>
              );
            })}

            {/* Seam Drag Handle & Edge Switcher Buttons */}
            {draft.shape === "ro" && (
              <>
                <div
                  role="slider"
                  aria-label="合わせ目位置ドラッグ"
                  aria-valuenow={calc.C}
                  style={pct(handlePos.x, handlePos.y, 44, 16)}
                  onPointerDown={startSeamDrag}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-20 px-2.5 py-1 rounded-full bg-[var(--danger)]/90 backdrop-blur-[1px] text-white text-[10px] font-extrabold shadow-md touch-none select-none whitespace-nowrap"
                >
                  {calc.isVertSeam ? "↕" : "↔"} 合わせ目
                </div>
                {edgeBtns.map((eb) => (
                  <button
                    key={eb.side}
                    type="button"
                    style={pct(eb.x, eb.y, 32, 12)}
                    onClick={() => handleSeamSideChange(eb.side)}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10 px-1.5 py-0.5 rounded-full bg-[var(--surface)]/95 border border-dashed border-[var(--fg-muted)] text-[10px] font-bold text-[var(--fg-muted)] whitespace-nowrap"
                  >
                    ＋{SEAM_SIDE_LABELS[eb.side]}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Unfolded Notch Drawing Card */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold">自動展開ノッチ図</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDimMode((m) => (m === "both" ? "cum" : "both"))}
                className="px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] font-bold text-[var(--primary)]"
              >
                {dimMode === "both" ? "区間＋累積" : "累積のみ"}
              </button>
              <button
                type="button"
                onClick={() => setShowFormulas((v) => !v)}
                className="p-1 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg-muted)]"
                aria-label="計算式表示"
              >
                <Calculator className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] p-1.5">
            <UnfoldedNotchSVG calc={calc} dimMode={dimMode} width={460} idPrefix="muf" />
          </div>

          <div className="text-[10px] text-[var(--fg-muted)] leading-snug px-0.5">
            ※全長・ノッチ位置は板厚({draft.thickness}t)の定数で計算。アングルサイズ(L-{angleSpec.label}t)は最小S判定・材料集計・指示書に反映されます。
          </div>

          {showFormulas && (
            <div className="rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] p-2.5 mono-num text-[11px] space-y-0.5">
              <div className="text-[10px] text-[var(--fg-muted)] mb-1">
                表1: t={calc.constant.t} / R={calc.constant.R} / α={calc.constant.alpha} / β={calc.constant.beta}
              </div>
              {calc.formulas.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          )}

          <input
            type="text"
            value={draft.memo}
            onChange={(e) => onChangeDraft((prev) => ({ ...prev, memo: e.target.value }))}
            placeholder="加工メモを入力..."
            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-xs focus:outline-none focus:border-[var(--primary)]"
          />
        </div>
      </main>

      {/* ====================================================================
          SHOP-FLOOR NUMERIC KEYPAD (Replaces bottom sheet while editing dim)
          ==================================================================== */}
      {keypadKey ? (
        <div className="fixed inset-x-0 bottom-0 z-40 bg-[var(--surface)] border-t-2 border-[var(--primary)] rounded-t-3xl px-4 pt-3 pb-3 shadow-2xl safe-bottom">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-[var(--primary)] text-white text-xs font-black shrink-0">
                寸法 {DIM_LABELS[keypadKey]}
              </span>
              <span className="mono-num text-xl font-black">
                {keypadBuf} <span className="text-xs font-normal text-[var(--fg-muted)]">mm</span>
              </span>
              <span className="mono-num text-[10px] text-[var(--fg-muted)] truncate">
                ({fmtNum(keypadRange.min)}〜{fmtNum(keypadRange.max)}mm)
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleKeypadPress("cancel")}
              className="p-1.5 rounded-full bg-[var(--surface-muted)] text-[var(--fg-muted)] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {keypadError && (
            <div
              role="alert"
              className="mb-2 px-2.5 py-1.5 rounded-lg bg-red-500/12 border border-red-500/40 text-red-600 dark:text-red-400 text-[11px] font-bold"
            >
              {keypadError}
            </div>
          )}

          <div className="grid grid-cols-4 gap-2 mono-num">
            {["7", "8", "9", "-10", "4", "5", "6", "+10", "1", "2", "3", "back"].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => handleKeypadPress(k)}
                className={`py-3 rounded-xl text-base font-black border active:scale-95 transition flex items-center justify-center ${
                  k === "-10" || k === "+10"
                    ? "bg-[var(--primary)]/12 border-[var(--primary)]/40 text-[var(--primary)]"
                    : "bg-[var(--surface-muted)] border-[var(--border)] text-[var(--fg)]"
                }`}
              >
                {k === "back" ? <Delete className="w-5 h-5" /> : k}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleKeypadPress("0")}
              className="py-3 rounded-xl text-base font-black bg-[var(--surface-muted)] border border-[var(--border)] active:scale-95"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => handleKeypadPress("00")}
              className="py-3 rounded-xl text-base font-black bg-[var(--surface-muted)] border border-[var(--border)] active:scale-95"
            >
              00
            </button>
            <button
              type="button"
              onClick={() => handleKeypadPress("done")}
              className="col-span-2 py-3 rounded-xl text-base font-black bg-[var(--primary)] text-white shadow-md active:scale-95"
            >
              決定 ✓
            </button>
          </div>
        </div>
      ) : (
        /* ====================================================================
           3-STAGE PULL-UP BOTTOM SHEET (Folders, Search, Saved Items, Totals)
           ==================================================================== */
        <>
          {sheet === "full" && (
            <div
              onClick={() => setSheet("closed")}
              className="fixed inset-0 z-20 bg-black/35 backdrop-blur-[1px]"
            />
          )}
          <section
            style={{
              height:
                sheet === "full"
                  ? "84dvh"
                  : sheet === "mid"
                  ? "46dvh"
                  : "auto",
            }}
            className="fixed inset-x-0 bottom-0 z-30 bg-[var(--surface)] border-t border-[var(--border)] rounded-t-3xl shadow-2xl flex flex-col transition-all duration-250 safe-bottom"
          >
            {/* Grab Handle & Quick Action Bar */}
            <div
              onPointerDown={onSheetPointerDown}
              onPointerUp={onSheetPointerUp}
              onClick={() =>
                setSheet((s) => (s === "closed" ? "mid" : s === "mid" ? "full" : "closed"))
              }
              className="px-4 pt-2 pb-2.5 flex flex-col items-center shrink-0 touch-none cursor-pointer"
            >
              <div className="w-11 h-1.5 rounded-full bg-[var(--fg-muted)]/35 mb-2" />
              <div className="w-full flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Folder className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span className="text-xs font-black truncate">
                    {selectedFolderId
                      ? folderMap.get(selectedFolderId)?.name ?? "フォルダ"
                      : "すべての図面"}
                  </span>
                  <span className="mono-num text-[11px] px-1.5 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg-muted)]">
                    {filteredDrawings.length}
                  </span>
                </div>

                <div
                  className="flex items-center gap-1.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void onSave(false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--primary)] text-white text-xs font-bold shadow-xs disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {draft.id ? "保存" : "新規保存"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSheet((s) => (s === "closed" ? "mid" : s === "mid" ? "full" : "closed"))
                    }
                    className="p-1.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg-muted)]"
                    aria-label="シート開閉"
                  >
                    {sheet === "full" ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Sheet Body (Visible in mid & full states) */}
            {sheet !== "closed" && (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden border-t border-[var(--border)]">
                {/* Sheet Sub-Tabs: 保存ファイル vs 階層フォルダ */}
                <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 shrink-0">
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSheetTab("files");
                        setOpenSwipeId(null);
                      }}
                      className={`py-1.5 rounded-lg text-xs font-bold transition ${
                        sheetTab === "files"
                          ? "bg-[var(--primary)] text-white shadow-xs"
                          : "text-[var(--fg-muted)]"
                      }`}
                    >
                      保存ファイル ({filteredDrawings.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSheetTab("folders");
                        setOpenSwipeId(null);
                      }}
                      className={`py-1.5 rounded-lg text-xs font-bold transition ${
                        sheetTab === "folders"
                          ? "bg-[var(--primary)] text-white shadow-xs"
                          : "text-[var(--fg-muted)]"
                      }`}
                    >
                      階層フォルダ ({folders.length})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (sheetTab === "folders") {
                        setSheet("full");
                        setCreatingParentId(null);
                        setNewFolderName("");
                      } else {
                        onNewDrawing();
                        setSheet("closed");
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold shrink-0"
                  >
                    {sheetTab === "folders" ? (
                      <>
                        <FolderPlus className="w-3.5 h-3.5" />
                        新規
                      </>
                    ) : (
                      <>
                        <FilePlus2 className="w-3.5 h-3.5" />
                        新規
                      </>
                    )}
                  </button>
                </div>

                {/* Quick Folder Filter Pills (when viewing Files tab) */}
                {sheetTab === "files" && (
                  <div className="px-3.5 pb-1.5 flex items-center gap-1.5 overflow-x-auto thin-scroll shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectFolder(null)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
                        selectedFolderId === null
                          ? "bg-[var(--primary)] text-white border-[var(--primary)]"
                          : "bg-[var(--surface-muted)] border-[var(--border)]"
                      }`}
                    >
                      全て ({drawings.length})
                    </button>
                    {orderedFolders.map(({ folder, depth }) => (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => onSelectFolder(folder.id)}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
                          selectedFolderId === folder.id
                            ? "bg-[var(--primary)] text-white border-[var(--primary)]"
                            : "bg-[var(--surface-muted)] border-[var(--border)]"
                        }`}
                      >
                        {depth > 0 ? "└ " : "📁 "}
                        {folder.name}
                      </button>
                    ))}
                  </div>
                )}

                {/* New Folder Inline Form */}
                {creatingParentId !== undefined && (
                  <form
                    onSubmit={handleCreateFolderSubmit}
                    className="mx-3.5 mb-2 p-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--primary)] flex items-center gap-1.5 shrink-0"
                  >
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder={
                        creatingParentId
                          ? `「${folderMap.get(creatingParentId)?.name ?? ""}」内にサブフォルダ...`
                          : "新しい案件フォルダ名..."
                      }
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-lg bg-[var(--primary)] text-white text-xs font-bold"
                    >
                      作成
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatingParentId(undefined)}
                      className="p-1 text-[var(--fg-muted)]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                )}

                {/* Case Aggregation Bar */}
                <div className="mx-3.5 mb-1.5 px-3 py-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] mono-num text-xs shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--fg-muted)]">
                      総切断長: <strong className="text-[var(--primary)]">{(folderSummary.totalMm / 1000).toFixed(2)} m</strong> ({folderSummary.pieces}本)
                    </span>
                    <span>
                      5.5m材: <strong>{folderSummary.bars55}本</strong>
                    </span>
                  </div>
                  {sheet === "full" && folderSummary.breakdown.length > 0 && (
                    <div className="mt-1.5 pt-1.5 border-t border-[var(--border)] flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--fg-muted)]">
                      {folderSummary.breakdown.map((b) => (
                        <span key={b.label}>
                          L-{b.label}t: {Math.round(b.mm).toLocaleString()}mm
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Search + Shape Filter (Files tab in Full view) */}
                {sheetTab === "files" && sheet === "full" && (
                  <div className="px-3.5 pb-1.5 space-y-1.5 shrink-0">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[var(--fg-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="図面名・寸法を検索..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)]">
                      {(["all", "ro", "ko", "l"] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => onShapeFilterChange(k)}
                          className={`py-1 rounded-md text-[11px] font-bold ${
                            shapeFilter === k
                              ? "bg-[var(--primary)] text-white"
                              : "text-[var(--fg-muted)]"
                          }`}
                        >
                          {k === "all" ? "全て" : SHAPE_META[k].name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Swipe-to-delete hint */}
                <div className="px-4 pb-1 flex items-center justify-between text-[10px] text-[var(--fg-muted)] shrink-0">
                  <span>
                    {sheetTab === "files"
                      ? "タップで図面を開く"
                      : "タップで選択・保存先に指定"}
                  </span>
                  <span>← 左スライド または ⋮ で削除</span>
                </div>

                {/* Scrollable Body: Files OR Folders (Both Swipe-to-Delete!) */}
                {sheetTab === "files" ? (
                  <div className="flex-1 px-3.5 pb-4 space-y-2 overflow-y-auto thin-scroll min-h-0">
                    {filteredDrawings.length === 0 ? (
                      <div className="p-6 text-center rounded-2xl border border-dashed border-[var(--border)] text-xs text-[var(--fg-muted)]">
                        保存されたファイルがありません
                      </div>
                    ) : (
                      filteredDrawings.map((item) => {
                        const c = calculateAngle(item);
                        const active = item.id === draft.id;
                        return (
                          <SwipeToDeleteRow
                            key={item.id}
                            id={`mfile-${item.id}`}
                            isOpen={openSwipeId === `mfile-${item.id}`}
                            onOpenChange={setOpenSwipeId}
                            confirmMessage={`ファイル「${item.name}」を削除しますか？`}
                            onDelete={() => onDeleteDrawing(item)}
                            roundedClass="rounded-2xl"
                          >
                            <div
                              onClick={() => {
                                onSelectDrawing(item);
                                setSheet("closed");
                              }}
                              className={`p-2.5 rounded-2xl border transition ${
                                active
                                  ? "border-[var(--primary)] bg-[var(--primary)]/8"
                                  : "border-[var(--border)] bg-[var(--surface-muted)]/60"
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <div className="w-11 h-8 rounded-lg bg-[var(--surface)] border border-[var(--border)] p-0.5 shrink-0">
                                  <DrawingThumbSVG item={item} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-xs font-bold truncate">{item.name}</div>
                                  <div className="mono-num text-[11px] text-[var(--fg-muted)]">
                                    {SHAPE_META[item.shape].name} {item.thickness}t
                                    {item.shape === "ro" ? `・${SEAM_SIDE_LABELS[item.seam_side]}` : ""} ×{item.quantity}本
                                  </div>
                                </div>
                                <div className="mono-num text-xs font-black text-[var(--primary)] shrink-0">
                                  L={fmtNum(c.totalL)}
                                </div>
                                <button
                                  type="button"
                                  data-swipe-toggle="true"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenSwipeId((cur) =>
                                      cur === `mfile-${item.id}` ? null : `mfile-${item.id}`
                                    );
                                  }}
                                  className="p-1.5 -mr-1 rounded-lg text-[var(--fg-muted)] hover:text-red-500 active:bg-red-500/10 shrink-0"
                                  aria-label="削除メニューを開く"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>
                              </div>

                              {sheet === "full" && (
                                <div
                                  className="mt-2 pt-1.5 border-t border-[var(--border)] flex items-center gap-1.5"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <select
                                    aria-label="フォルダ移動"
                                    value={item.folder_id}
                                    onChange={(e) => void onMoveDrawing(item.id, e.target.value)}
                                    className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px]"
                                  >
                                    {orderedFolders.map(({ folder, depth }) => (
                                      <option key={folder.id} value={folder.id}>
                                        移動: {depth > 0 ? "└ " : ""}
                                        {folder.name}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => void onDuplicateDrawing(item)}
                                    className="p-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--fg-muted)]"
                                    aria-label="複製"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </SwipeToDeleteRow>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <div className="flex-1 px-3.5 pb-4 space-y-2 overflow-y-auto thin-scroll min-h-0">
                    {orderedFolders.length === 0 ? (
                      <div className="p-6 text-center rounded-2xl border border-dashed border-[var(--border)] text-xs text-[var(--fg-muted)]">
                        フォルダがありません。「新規」から作成できます。
                      </div>
                    ) : (
                      orderedFolders.map(({ folder, depth }) => {
                        const scopeIds = getDescendantIds(folders, folder.id);
                        const scoped = drawings.filter((d) => scopeIds.has(d.folder_id));
                        const totalLen = scoped.reduce(
                          (acc, d) => acc + calculateAngle(d).totalL * Math.max(1, d.quantity || 1),
                          0
                        );
                        const isSelected = selectedFolderId === folder.id;
                        return (
                          <div key={folder.id} style={{ paddingLeft: `${depth * 14}px` }}>
                            <SwipeToDeleteRow
                              id={`mfolder-${folder.id}`}
                              isOpen={openSwipeId === `mfolder-${folder.id}`}
                              onOpenChange={setOpenSwipeId}
                              confirmMessage={`フォルダ「${folder.name}」と配下のサブフォルダ・図面を削除しますか？`}
                              onDelete={() => onDeleteFolder(folder.id)}
                              roundedClass="rounded-2xl"
                            >
                              <div
                                onClick={() => {
                                  onSelectFolder(folder.id);
                                  if (!draft.folder_id || !draft.id) {
                                    onChangeDraft((prev) => ({ ...prev, folder_id: folder.id }));
                                  }
                                  setSheetTab("files");
                                }}
                                className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 transition ${
                                  isSelected
                                    ? "border-[var(--primary)] bg-[var(--primary)]/8"
                                    : "border-[var(--border)] bg-[var(--surface-muted)]/60"
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <Folder
                                    className="w-4 h-4 shrink-0"
                                    style={{ color: folder.color || "var(--primary)" }}
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold truncate">{folder.name}</div>
                                    <div className="mono-num text-[11px] text-[var(--fg-muted)]">
                                      {scoped.length}件 ・ {Math.round(totalLen).toLocaleString()}mm
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSheet("full");
                                      setCreatingParentId(folder.id);
                                      setNewFolderName("");
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px] font-bold text-[var(--primary)]"
                                    title="サブフォルダを追加"
                                  >
                                    <FolderPlus className="w-3.5 h-3.5" />
                                    子フォルダ
                                  </button>
                                  <button
                                    type="button"
                                    data-swipe-toggle="true"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenSwipeId((cur) =>
                                        cur === `mfolder-${folder.id}`
                                          ? null
                                          : `mfolder-${folder.id}`
                                      );
                                    }}
                                    className="p-1.5 -mr-1 rounded-lg text-[var(--fg-muted)] hover:text-red-500 active:bg-red-500/10"
                                    aria-label="削除メニューを開く"
                                  >
                                    <MoreVertical className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </SwipeToDeleteRow>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
