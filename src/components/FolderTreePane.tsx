"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  MoreVertical,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { calculateAngle, findAngleSpec } from "@/lib/angle-calc";
import { SwipeToDeleteRow } from "@/components/SwipeToDeleteRow";
import type { DrawingRow, FolderRow } from "@/types/database";

interface FolderTreePaneProps {
  folders: FolderRow[];
  drawings: DrawingRow[];
  selectedFolderId: string | null; // null = すべての図面
  onSelectFolder: (folderId: string | null) => void;
  onCreateFolder: (name: string, parentId: string | null) => Promise<void>;
  onRenameFolder: (folderId: string, name: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
}

export function getDescendantIds(folders: FolderRow[], rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of folders) {
      if (f.parent_id && result.has(f.parent_id) && !result.has(f.id)) {
        result.add(f.id);
        added = true;
      }
    }
  }
  return result;
}

export function FolderTreePane({
  folders,
  drawings,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}: FolderTreePaneProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [creatingParentId, setCreatingParentId] = useState<string | null | undefined>(undefined);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const childrenMap = useMemo(() => {
    const map = new Map<string | null, FolderRow[]>();
    for (const f of folders) {
      const key = f.parent_id ?? null;
      const list = map.get(key) ?? [];
      list.push(f);
      map.set(key, list);
    }
    return map;
  }, [folders]);

  const drawingMetrics = useMemo(() => {
    return drawings.map((d) => ({
      drawing: d,
      totalPerPiece: calculateAngle(d).totalL,
      spec: findAngleSpec(d.angle_size, d.thickness),
    }));
  }, [drawings]);

  // Summary for selected folder (including subfolders) or all drawings
  const summary = useMemo(() => {
    const scopeIds = selectedFolderId ? getDescendantIds(folders, selectedFolderId) : null;
    const scoped = scopeIds
      ? drawingMetrics.filter((m) => scopeIds.has(m.drawing.folder_id))
      : drawingMetrics;

    let totalPieces = 0;
    let totalLengthMm = 0;
    const byAngle = new Map<string, { label: string; lengthMm: number; pieces: number }>();

    for (const m of scoped) {
      const qty = Math.max(1, m.drawing.quantity || 1);
      const len = m.totalPerPiece * qty;
      totalPieces += qty;
      totalLengthMm += len;
      const cur = byAngle.get(m.spec.id) ?? { label: m.spec.label, lengthMm: 0, pieces: 0 };
      cur.lengthMm += len;
      cur.pieces += qty;
      byAngle.set(m.spec.id, cur);
    }

    const bars55 = Math.ceil(totalLengthMm / 5400); // 5.5m 定尺（切断代考慮）
    const bars60 = Math.ceil(totalLengthMm / 5900); // 6.0m 定尺
    return {
      drawingCount: scoped.length,
      totalPieces,
      totalLengthMm,
      bars55,
      bars60,
      breakdown: Array.from(byAngle.values()).sort((a, b) => b.lengthMm - a.lengthMm),
    };
  }, [drawingMetrics, folders, selectedFolderId]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onCreateFolder(trimmed, creatingParentId ?? null);
      setNewFolderName("");
      setCreatingParentId(undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenameSubmit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onRenameFolder(id, trimmed);
      setEditingId(null);
    } finally {
      setSubmitting(false);
    }
  };

  const renderNodes = (parentId: string | null, depth: number) => {
    const list = childrenMap.get(parentId) ?? [];
    return list.map((folder) => {
      const hasKids = (childrenMap.get(folder.id)?.length ?? 0) > 0;
      const isCollapsed = !!collapsed[folder.id];
      const isSelected = selectedFolderId === folder.id;
      const scopeIds = getDescendantIds(folders, folder.id);
      const scopedCount = drawings.filter((d) => scopeIds.has(d.folder_id)).length;
      const scopedLen = drawingMetrics
        .filter((m) => scopeIds.has(m.drawing.folder_id))
        .reduce((acc, m) => acc + m.totalPerPiece * Math.max(1, m.drawing.quantity || 1), 0);

      return (
        <div key={folder.id}>
          <SwipeToDeleteRow
            id={`dfolder-${folder.id}`}
            isOpen={openSwipeId === `dfolder-${folder.id}`}
            onOpenChange={setOpenSwipeId}
            confirmMessage={`フォルダ「${folder.name}」と配下のサブフォルダ・図面を削除しますか？`}
            onDelete={() => onDeleteFolder(folder.id)}
            roundedClass="rounded-lg"
          >
            <div
              style={{ paddingLeft: `${8 + depth * 16}px` }}
              onClick={() => onSelectFolder(folder.id)}
              className={`group flex items-center gap-1.5 pr-2 py-1.5 rounded-lg text-xs cursor-pointer border transition ${
                isSelected
                  ? "bg-[var(--primary)]/12 border-[var(--primary)] text-[var(--fg)] font-semibold"
                  : "border-transparent hover:bg-[var(--surface-muted)] text-[var(--fg)]"
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (hasKids) setCollapsed((prev) => ({ ...prev, [folder.id]: !prev[folder.id] }));
                }}
                className={`w-4 h-4 flex items-center justify-center rounded text-[var(--fg-muted)] ${
                  hasKids ? "hover:bg-black/10" : "opacity-25 pointer-events-none"
                }`}
                aria-label="折りたたみ切替"
              >
                {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {isSelected ? (
                <FolderOpen className="w-4 h-4 shrink-0" style={{ color: folder.color || "var(--primary)" }} />
              ) : (
                <Folder className="w-4 h-4 shrink-0" style={{ color: folder.color || "var(--primary)" }} />
              )}

              {editingId === folder.id ? (
                <div className="flex-1 flex items-center gap-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                  <input
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRenameSubmit(folder.id);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    autoFocus
                    className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--primary)] text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRenameSubmit(folder.id)}
                    className="p-0.5 text-emerald-600 hover:bg-emerald-500/10 rounded"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="p-0.5 text-[var(--fg-muted)] hover:bg-black/10 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex-1 min-w-0">
                    <div className="truncate leading-tight">{folder.name}</div>
                    <div className="mono-num text-[10px] text-[var(--fg-muted)] leading-tight mt-0.5">
                      {scopedCount}件 ・ {Math.round(scopedLen).toLocaleString()}mm
                    </div>
                  </div>

                  {/* Hover actions + ⋮ menu to reveal delete */}
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingParentId(folder.id);
                        setNewFolderName("");
                        setCollapsed((prev) => ({ ...prev, [folder.id]: false }));
                      }}
                      title="サブフォルダを追加"
                      className="hidden group-hover:inline-flex p-1 rounded hover:bg-[var(--primary)]/15 text-[var(--fg-muted)] hover:text-[var(--primary)]"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(folder.id);
                        setEditingName(folder.name);
                      }}
                      title="名前を変更"
                      className="hidden group-hover:inline-flex p-1 rounded hover:bg-black/10 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      data-swipe-toggle="true"
                      onClick={() =>
                        setOpenSwipeId((cur) =>
                          cur === `dfolder-${folder.id}` ? null : `dfolder-${folder.id}`
                        )
                      }
                      title="削除ボタンを表示"
                      aria-label="削除メニュー"
                      className="p-1 rounded hover:bg-red-500/10 text-[var(--fg-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </SwipeToDeleteRow>

          {/* Inline subfolder creation form */}
          {creatingParentId === folder.id && (
            <form
              onSubmit={handleCreateSubmit}
              style={{ paddingLeft: `${24 + depth * 16}px` }}
              className="pr-2 py-1.5 flex items-center gap-1"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="サブフォルダ名..."
                autoFocus
                className="flex-1 min-w-0 px-2 py-1 rounded-md bg-[var(--surface)] border border-[var(--primary)] text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-2 py-1 rounded-md bg-[var(--primary)] text-white text-xs font-bold cursor-pointer"
              >
                追加
              </button>
              <button
                type="button"
                onClick={() => setCreatingParentId(undefined)}
                className="p-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {hasKids && !isCollapsed && <div className="mt-0.5">{renderNodes(folder.id, depth + 1)}</div>}
        </div>
      );
    });
  };

  return (
    <aside className="h-full flex flex-col bg-[var(--surface)] border-r border-[var(--border)] min-h-0">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-[var(--primary)]" />
          <span className="text-xs font-bold tracking-wide">案件・階層フォルダ</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreatingParentId(null);
            setNewFolderName("");
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--primary)] text-white text-xs font-bold hover:opacity-90 transition cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          新規
        </button>
      </div>

      {/* Root Folder Creation Form */}
      {creatingParentId === null && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-2.5 border-b border-[var(--border)] bg-[var(--surface-muted)] flex items-center gap-1.5"
        >
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="新しい案件フォルダ名..."
            autoFocus
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[var(--surface)] border border-[var(--primary)] text-xs focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-2.5 py-1.5 rounded-md bg-[var(--primary)] text-white text-xs font-bold cursor-pointer"
          >
            作成
          </button>
          <button
            type="button"
            onClick={() => setCreatingParentId(undefined)}
            className="p-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
          >
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Tree */}
      <div className="flex-1 p-2 space-y-1 overflow-y-auto thin-scroll min-h-0">
        <button
          type="button"
          onClick={() => onSelectFolder(null)}
          className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between border transition cursor-pointer ${
            selectedFolderId === null
              ? "bg-[var(--primary)]/12 border-[var(--primary)] font-bold text-[var(--primary)]"
              : "border-transparent hover:bg-[var(--surface-muted)] text-[var(--fg)] font-medium"
          }`}
        >
          <span>すべての保存図面</span>
          <span className="mono-num text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--fg-muted)]">
            {drawings.length}
          </span>
        </button>

        <div className="pt-1 space-y-0.5">
          <div className="px-2 pb-0.5 text-[10px] text-[var(--fg-muted)] text-right">
            ← 左スライド または ⋮ で削除
          </div>
          {renderNodes(null, 0)}
        </div>
      </div>

      {/* Bottom Case Aggregation Summary */}
      <div className="p-3 border-t border-[var(--border)] bg-[var(--surface-muted)] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-[var(--fg-muted)]">
            {selectedFolderId ? "選択フォルダ集計（配下含む）" : "全案件 合計集計"}
          </span>
          <span className="mono-num text-[11px] font-bold text-[var(--primary)]">
            {summary.drawingCount}図面 / {summary.totalPieces}本
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 mono-num">
          <div className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
            <div className="text-[10px] text-[var(--fg-muted)]">総切断長</div>
            <div className="text-sm font-black text-[var(--primary)]">
              {(summary.totalLengthMm / 1000).toFixed(2)} m
            </div>
            <div className="text-[10px] text-[var(--fg-muted)]">
              {Math.round(summary.totalLengthMm).toLocaleString()} mm
            </div>
          </div>
          <div className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
            <div className="text-[10px] text-[var(--fg-muted)]">定尺必要目安</div>
            <div className="text-sm font-black">
              {summary.bars55} <span className="text-[10px] font-normal">本(5.5m)</span>
            </div>
            <div className="text-[10px] text-[var(--fg-muted)]">
              6.0m材: {summary.bars60}本
            </div>
          </div>
        </div>

        {summary.breakdown.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-[var(--border)]">
            <div className="text-[10px] font-bold text-[var(--fg-muted)]">鋼材サイズ別 内訳</div>
            <div className="space-y-1 max-h-20 overflow-y-auto thin-scroll">
              {summary.breakdown.map((b) => (
                <div
                  key={b.label}
                  className="flex items-center justify-between text-[11px] mono-num"
                >
                  <span className="font-semibold">L-{b.label}t</span>
                  <span className="text-[var(--fg-muted)]">
                    {Math.round(b.lengthMm).toLocaleString()}mm ({b.pieces}本)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
