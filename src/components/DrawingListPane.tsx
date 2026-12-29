"use client";

import React, { useMemo, useState } from "react";
import { Copy, FilePlus2, MoreVertical, Search } from "lucide-react";
import {
  calculateAngle,
  fmtNum,
  SEAM_SIDE_LABELS,
  SHAPE_META,
} from "@/lib/angle-calc";
import { DrawingThumbSVG } from "@/components/AngleDiagrams";
import { getDescendantIds } from "@/components/FolderTreePane";
import { SwipeToDeleteRow } from "@/components/SwipeToDeleteRow";
import type { DrawingRow, FolderRow, ShapeType } from "@/types/database";

interface DrawingListPaneProps {
  folders: FolderRow[];
  drawings: DrawingRow[];
  selectedFolderId: string | null;
  activeDrawingId: string | null;
  searchQuery: string;
  shapeFilter: ShapeType | "all";
  onSearchChange: (q: string) => void;
  onShapeFilterChange: (f: ShapeType | "all") => void;
  onSelectDrawing: (drawing: DrawingRow) => void;
  onNewDrawing: () => void;
  onMoveDrawing: (drawingId: string, folderId: string) => Promise<void>;
  onDuplicateDrawing: (drawing: DrawingRow) => Promise<void>;
  onDeleteDrawing: (drawing: DrawingRow) => Promise<void>;
}

export function DrawingListPane({
  folders,
  drawings,
  selectedFolderId,
  activeDrawingId,
  searchQuery,
  shapeFilter,
  onSearchChange,
  onShapeFilterChange,
  onSelectDrawing,
  onNewDrawing,
  onMoveDrawing,
  onDuplicateDrawing,
  onDeleteDrawing,
}: DrawingListPaneProps) {
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const folderNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of folders) map.set(f.id, f.name);
    return map;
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

  const activeFolderName = selectedFolderId
    ? folderNameMap.get(selectedFolderId) ?? "選択フォルダ"
    : "すべての図面";

  return (
    <section className="h-full flex flex-col bg-[var(--surface)] border-r border-[var(--border)] min-h-0">
      {/* Header + New button */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold truncate">{activeFolderName}</div>
          <div className="mono-num text-[11px] text-[var(--fg-muted)]">
            {filteredDrawings.length} 件表示
          </div>
        </div>
        <button
          type="button"
          onClick={onNewDrawing}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-bold transition cursor-pointer shrink-0"
        >
          <FilePlus2 className="w-3.5 h-3.5 text-[var(--primary)]" />
          新規図面
        </button>
      </div>

      {/* Search & Shape Filter */}
      <div className="p-2.5 border-b border-[var(--border)] space-y-2 bg-[var(--surface-muted)]/60">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--fg-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="図面名・寸法・メモを検索..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs focus:outline-none focus:border-[var(--primary)]"
          />
        </div>
        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
          {(["all", "ro", "ko", "l"] as const).map((key) => {
            const active = shapeFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onShapeFilterChange(key)}
                className={`py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {key === "all" ? "全て" : SHAPE_META[key].name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-3 pt-1.5 flex items-center justify-between text-[10px] text-[var(--fg-muted)]">
        <span>クリックで図面を開く</span>
        <span>← 左スライド / ⋮ で削除</span>
      </div>

      {/* Saved Drawings List */}
      <div className="flex-1 p-2.5 pt-1.5 space-y-2 overflow-y-auto thin-scroll min-h-0">
        {filteredDrawings.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-[var(--border)] text-xs text-[var(--fg-muted)] space-y-2">
            <div>該当する保存図面がありません</div>
            <button
              type="button"
              onClick={onNewDrawing}
              className="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white font-bold text-xs cursor-pointer"
            >
              新しい図面を作成
            </button>
          </div>
        ) : (
          filteredDrawings.map((item) => {
            const calc = calculateAngle(item);
            const active = item.id === activeDrawingId;
            return (
              <SwipeToDeleteRow
                key={item.id}
                id={`dfile-${item.id}`}
                isOpen={openSwipeId === `dfile-${item.id}`}
                onOpenChange={setOpenSwipeId}
                confirmMessage={`ファイル「${item.name}」を削除しますか？`}
                onDelete={() => onDeleteDrawing(item)}
                roundedClass="rounded-xl"
              >
                <div
                  onClick={() => onSelectDrawing(item)}
                  className={`p-2.5 rounded-xl border transition cursor-pointer ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)]/8 ring-1 ring-[var(--primary)]/30"
                      : "border-[var(--border)] bg-[var(--surface-muted)]/50 hover:border-[var(--primary)]/60"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="w-12 h-9 rounded-lg bg-[var(--surface)] border border-[var(--border)] p-0.5 shrink-0">
                      <DrawingThumbSVG item={item} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold truncate leading-snug">{item.name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1 mono-num text-[11px] text-[var(--fg-muted)]">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-bold text-[var(--fg)]">
                          {SHAPE_META[item.shape].name}
                        </span>
                        <span>{item.thickness}t</span>
                        {item.shape === "ro" && (
                          <span>{SEAM_SIDE_LABELS[item.seam_side]}</span>
                        )}
                        <span>×{item.quantity}本</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between mono-num">
                        <span className="text-xs font-black text-[var(--primary)]">
                          L = {fmtNum(calc.totalL)} mm
                        </span>
                        <span className="text-[10px] text-[var(--fg-muted)] truncate max-w-[100px]">
                          {folderNameMap.get(item.folder_id) ?? ""}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Folder Move / Duplicate Row (Delete via left-swipe) */}
                  <div
                    className="mt-2 pt-1.5 border-t border-[var(--border)] flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      aria-label="フォルダ移動"
                      value={item.folder_id}
                      onChange={(e) => void onMoveDrawing(item.id, e.target.value)}
                      className="flex-1 min-w-0 px-1.5 py-1 rounded bg-[var(--surface)] border border-[var(--border)] text-[11px] text-[var(--fg-muted)] focus:outline-none focus:border-[var(--primary)]"
                    >
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          移動: {f.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void onDuplicateDrawing(item)}
                      title="この図面を複製"
                      className="p-1 rounded hover:bg-[var(--surface)] text-[var(--fg-muted)] hover:text-[var(--primary)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-swipe-toggle="true"
                      onClick={() =>
                        setOpenSwipeId((cur) =>
                          cur === `dfile-${item.id}` ? null : `dfile-${item.id}`
                        )
                      }
                      title="削除ボタンを表示"
                      aria-label="削除メニュー"
                      className="p-1 rounded hover:bg-red-500/10 text-[var(--fg-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </SwipeToDeleteRow>
            );
          })
        )}
      </div>
    </section>
  );
}
