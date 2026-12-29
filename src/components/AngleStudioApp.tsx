"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Database, FolderTree, List, PencilRuler, RefreshCw } from "lucide-react";
import { calculateAngle, SHAPE_META } from "@/lib/angle-calc";
import { getBrowserSupabase } from "@/lib/supabase";
import { DirectDiagramEditor } from "@/components/DirectDiagramEditor";
import { DrawingListPane } from "@/components/DrawingListPane";
import { FolderTreePane } from "@/components/FolderTreePane";
import { PrintWorkOrderModal } from "@/components/PrintWorkOrderModal";
import type {
  DrawingDraft,
  DrawingRow,
  FolderRow,
  ShapeType,
} from "@/types/database";

interface AngleStudioAppProps {
  initialFolders: FolderRow[];
  initialDrawings: DrawingRow[];
  initialError?: string | null;
}

const FOLDER_COLORS = ["#2563eb", "#0ea5e9", "#059669", "#d97706", "#7c3aed", "#e11d48"];

function toDraft(drawing: DrawingRow): DrawingDraft {
  return {
    id: drawing.id,
    folder_id: drawing.folder_id,
    name: drawing.name,
    shape: drawing.shape,
    thickness: drawing.thickness,
    angle_size: drawing.angle_size,
    dim_a: Number(drawing.dim_a),
    dim_b: Number(drawing.dim_b),
    dim_c: Number(drawing.dim_c),
    dim_d: Number(drawing.dim_d),
    seam_side: drawing.seam_side,
    quantity: drawing.quantity,
    memo: drawing.memo ?? "",
  };
}

function makeDefaultDraft(folderId: string): DrawingDraft {
  return {
    id: null,
    folder_id: folderId,
    name: "新規アングル図面",
    shape: "ro",
    thickness: 5,
    angle_size: "50x50x5",
    dim_a: 400,
    dim_b: 300,
    dim_c: 100,
    dim_d: 200,
    seam_side: "left",
    quantity: 1,
    memo: "",
  };
}

export function AngleStudioApp({
  initialFolders,
  initialDrawings,
  initialError = null,
}: AngleStudioAppProps) {
  const [folders, setFolders] = useState<FolderRow[]>(initialFolders);
  const [drawings, setDrawings] = useState<DrawingRow[]>(initialDrawings);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(
    initialFolders[0]?.id ?? null
  );
  const [draft, setDraft] = useState<DrawingDraft>(() =>
    initialDrawings[0]
      ? toDraft(initialDrawings[0])
      : makeDefaultDraft(initialFolders[0]?.id ?? "")
  );
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [shapeFilter, setShapeFilter] = useState<ShapeType | "all">("all");
  const [printOpen, setPrintOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"folders" | "list" | "editor">("editor");
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(
    initialError ? { msg: initialError, isError: true } : null
  );

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  const calc = useMemo(() => calculateAngle(draft), [draft]);

  const refreshFromDb = useCallback(async () => {
    setSyncing(true);
    try {
      const supabase = getBrowserSupabase();
      const [fRes, dRes] = await Promise.all([
        supabase.from("folders").select("*").order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
        supabase.from("drawings").select("*").order("updated_at", { ascending: false }),
      ]);
      if (fRes.error) throw fRes.error;
      if (dRes.error) throw dRes.error;
      setFolders((fRes.data ?? []) as FolderRow[]);
      setDrawings((dRes.data ?? []) as DrawingRow[]);
      notify("Supabase から最新データを同期しました");
    } catch (err) {
      notify(err instanceof Error ? err.message : "同期エラーが発生しました", true);
    } finally {
      setSyncing(false);
    }
  }, [notify]);

  const handleChangeDraft = useCallback(
    (updater: (prev: DrawingDraft) => DrawingDraft) => {
      setDraft((prev) => updater(prev));
      setIsDirty(true);
    },
    []
  );

  const handleCreateFolder = useCallback(
    async (name: string, parentId: string | null) => {
      try {
        const supabase = getBrowserSupabase();
        const color = FOLDER_COLORS[folders.length % FOLDER_COLORS.length];
        const { data, error } = await supabase
          .from("folders")
          .insert({ name, parent_id: parentId, color, sort_order: folders.length + 1 })
          .select("*")
          .single();
        if (error) throw error;
        const created = data as FolderRow;
        setFolders((prev) => [...prev, created]);
        setSelectedFolderId(created.id);
        setDraft((prev) => ({ ...prev, folder_id: prev.folder_id || created.id }));
        notify(`フォルダ「${created.name}」を作成しました`);
      } catch (err) {
        notify(err instanceof Error ? err.message : "フォルダ作成に失敗しました", true);
      }
    },
    [folders.length, notify]
  );

  const handleRenameFolder = useCallback(
    async (folderId: string, name: string) => {
      try {
        const supabase = getBrowserSupabase();
        const { data, error } = await supabase
          .from("folders")
          .update({ name })
          .eq("id", folderId)
          .select("*")
          .single();
        if (error) throw error;
        const updated = data as FolderRow;
        setFolders((prev) => prev.map((f) => (f.id === folderId ? updated : f)));
        notify(`フォルダ名を「${updated.name}」に変更しました`);
      } catch (err) {
        notify(err instanceof Error ? err.message : "名前変更に失敗しました", true);
      }
    },
    [notify]
  );

  const handleDeleteFolder = useCallback(
    async (folderId: string) => {
      try {
        const supabase = getBrowserSupabase();
        const { error } = await supabase.from("folders").delete().eq("id", folderId);
        if (error) throw error;
        // Re-fetch to accurately reflect ON DELETE CASCADE for nested subfolders & drawings
        const [fRes, dRes] = await Promise.all([
          supabase.from("folders").select("*").order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
          supabase.from("drawings").select("*").order("updated_at", { ascending: false }),
        ]);
        const nextFolders = (fRes.data ?? []) as FolderRow[];
        const nextDrawings = (dRes.data ?? []) as DrawingRow[];
        setFolders(nextFolders);
        setDrawings(nextDrawings);
        if (selectedFolderId === folderId) {
          setSelectedFolderId(nextFolders[0]?.id ?? null);
        }
        if (draft.folder_id === folderId) {
          setDraft((prev) => ({
            ...prev,
            id: null,
            folder_id: nextFolders[0]?.id ?? "",
          }));
        }
        notify("フォルダを削除しました");
      } catch (err) {
        notify(err instanceof Error ? err.message : "フォルダ削除に失敗しました", true);
      }
    },
    [draft.folder_id, notify, selectedFolderId]
  );

  const handleSave = useCallback(
    async (asNew = false) => {
      let targetFolderId = draft.folder_id || selectedFolderId || folders[0]?.id;
      setSaving(true);
      try {
        const supabase = getBrowserSupabase();
        // Auto-create default folder if user deleted all folders
        if (!targetFolderId) {
          const { data: fData, error: fErr } = await supabase
            .from("folders")
            .insert({ name: "標準フォルダ", color: "#2563eb", sort_order: 1 })
            .select("*")
            .single();
          if (fErr) throw fErr;
          const createdFolder = fData as FolderRow;
          setFolders([createdFolder]);
          targetFolderId = createdFolder.id;
        }

        const safeName = draft.name.trim() || `${SHAPE_META[draft.shape].name}図面`;
        const payload = {
          folder_id: targetFolderId,
          name: asNew && draft.id ? `${safeName} (コピー)` : safeName,
          shape: draft.shape,
          thickness: draft.thickness,
          angle_size: draft.angle_size,
          dim_a: calc.A,
          dim_b: calc.B,
          dim_c: draft.shape === "l" ? 100 : calc.C,
          dim_d: draft.shape === "ro" ? calc.D : 100,
          seam_side: draft.seam_side,
          quantity: Math.max(1, draft.quantity || 1),
          memo: draft.memo ?? "",
        };

        if (!asNew && draft.id) {
          const { data, error } = await supabase
            .from("drawings")
            .update(payload)
            .eq("id", draft.id)
            .select("*")
            .single();
          if (error) throw error;
          const saved = data as DrawingRow;
          setDrawings((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
          setDraft(toDraft(saved));
          setIsDirty(false);
          notify(`「${saved.name}」を上書き保存しました`);
        } else {
          const { data, error } = await supabase
            .from("drawings")
            .insert(payload)
            .select("*")
            .single();
          if (error) throw error;
          const saved = data as DrawingRow;
          setDrawings((prev) => [saved, ...prev]);
          setDraft(toDraft(saved));
          setIsDirty(false);
          notify(`「${saved.name}」を保存しました`);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "保存に失敗しました", true);
      } finally {
        setSaving(false);
      }
    },
    [calc, draft, folders, notify, selectedFolderId]
  );

  // Ctrl+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSave(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  const handleSelectDrawing = (item: DrawingRow) => {
    setDraft(toDraft(item));
    setIsDirty(false);
    setMobileTab("editor");
  };

  const handleNewDrawing = () => {
    const folderId = selectedFolderId || folders[0]?.id || "";
    setDraft(makeDefaultDraft(folderId));
    setIsDirty(true);
    setMobileTab("editor");
  };

  const handleMoveDrawing = async (drawingId: string, folderId: string) => {
    try {
      const supabase = getBrowserSupabase();
      const { data, error } = await supabase
        .from("drawings")
        .update({ folder_id: folderId })
        .eq("id", drawingId)
        .select("*")
        .single();
      if (error) throw error;
      const updated = data as DrawingRow;
      setDrawings((prev) => prev.map((d) => (d.id === drawingId ? updated : d)));
      if (draft.id === drawingId) {
        setDraft((prev) => ({ ...prev, folder_id: folderId }));
      }
      const target = folders.find((f) => f.id === folderId);
      notify(`「${updated.name}」を「${target?.name ?? ""}」へ移動しました`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "フォルダ移動に失敗しました", true);
    }
  };

  const handleDuplicateDrawing = async (item: DrawingRow) => {
    try {
      const supabase = getBrowserSupabase();
      const { data, error } = await supabase
        .from("drawings")
        .insert({
          folder_id: item.folder_id,
          name: `${item.name} (コピー)`,
          shape: item.shape,
          thickness: item.thickness,
          angle_size: item.angle_size,
          dim_a: item.dim_a,
          dim_b: item.dim_b,
          dim_c: item.dim_c,
          dim_d: item.dim_d,
          seam_side: item.seam_side,
          quantity: item.quantity,
          memo: item.memo,
        })
        .select("*")
        .single();
      if (error) throw error;
      const created = data as DrawingRow;
      setDrawings((prev) => [created, ...prev]);
      notify(`「${created.name}」を複製しました`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "複製に失敗しました", true);
    }
  };

  const handleDeleteDrawing = async (item: DrawingRow) => {
    try {
      const supabase = getBrowserSupabase();
      const { error } = await supabase.from("drawings").delete().eq("id", item.id);
      if (error) throw error;
      setDrawings((prev) => prev.filter((d) => d.id !== item.id));
      if (draft.id === item.id) {
        setDraft((prev) => ({ ...prev, id: null }));
      }
      notify(`「${item.name}」を削除しました`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "削除に失敗しました", true);
    }
  };

  const activeFolderName =
    folders.find((f) => f.id === draft.folder_id)?.name ?? "未分類";

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--bg)] text-[var(--fg)]">
      {/* App Header */}
      <header className="h-12 px-4 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center font-black text-xs shrink-0">
            MW
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-black tracking-tight truncate">
              アングル加工スタジオ
            </h1>
            <p className="text-[11px] text-[var(--fg-muted)] hidden sm:block truncate">
              マルチワーカー MW-50 準拠 / ダイレクト図面入力・階層フォルダ案件管理
            </p>
          </div>
        </div>

        {/* Mobile / Tablet Pane Switcher */}
        <div className="flex lg:hidden items-center rounded-lg bg-[var(--surface-muted)] p-0.5 border border-[var(--border)]">
          <button
            type="button"
            onClick={() => setMobileTab("folders")}
            className={`px-2 py-1 rounded text-xs font-bold flex items-center gap-1 ${
              mobileTab === "folders" ? "bg-[var(--primary)] text-white" : "text-[var(--fg-muted)]"
            }`}
          >
            <FolderTree className="w-3.5 h-3.5" />
            フォルダ
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("list")}
            className={`px-2 py-1 rounded text-xs font-bold flex items-center gap-1 ${
              mobileTab === "list" ? "bg-[var(--primary)] text-white" : "text-[var(--fg-muted)]"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            一覧
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("editor")}
            className={`px-2 py-1 rounded text-xs font-bold flex items-center gap-1 ${
              mobileTab === "editor" ? "bg-[var(--primary)] text-white" : "text-[var(--fg-muted)]"
            }`}
          >
            <PencilRuler className="w-3.5 h-3.5" />
            図面
          </button>
        </div>

        {/* DB Status & Refresh */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
            <Database className="w-3 h-3" />
            Supabase 接続中
          </span>
          <button
            type="button"
            onClick={() => void refreshFromDb()}
            disabled={syncing}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold transition cursor-pointer"
            title="Supabaseから再読み込み"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">同期</span>
          </button>
        </div>
      </header>

      {/* 3-Pane Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
        {/* Pane 1: Hierarchical Folder Tree + Case Aggregation */}
        <div
          className={`lg:col-span-3 min-h-0 h-full ${
            mobileTab === "folders" ? "block" : "hidden lg:block"
          }`}
        >
          <FolderTreePane
            folders={folders}
            drawings={drawings}
            selectedFolderId={selectedFolderId}
            onSelectFolder={(id) => {
              setSelectedFolderId(id);
              setMobileTab("list");
            }}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
          />
        </div>

        {/* Pane 2: Saved Drawing List with Search, Filter & Folder Move */}
        <div
          className={`lg:col-span-3 min-h-0 h-full ${
            mobileTab === "list" ? "block" : "hidden lg:block"
          }`}
        >
          <DrawingListPane
            folders={folders}
            drawings={drawings}
            selectedFolderId={selectedFolderId}
            activeDrawingId={draft.id}
            searchQuery={searchQuery}
            shapeFilter={shapeFilter}
            onSearchChange={setSearchQuery}
            onShapeFilterChange={setShapeFilter}
            onSelectDrawing={handleSelectDrawing}
            onNewDrawing={handleNewDrawing}
            onMoveDrawing={handleMoveDrawing}
            onDuplicateDrawing={handleDuplicateDrawing}
            onDeleteDrawing={handleDeleteDrawing}
          />
        </div>

        {/* Pane 3: Direct Diagram Input & Auto Unfolded Output */}
        <div
          className={`lg:col-span-6 min-h-0 h-full ${
            mobileTab === "editor" ? "block" : "hidden lg:block"
          }`}
        >
          <DirectDiagramEditor
            folders={folders}
            draft={draft}
            calc={calc}
            isDirty={isDirty}
            saving={saving}
            onChangeDraft={handleChangeDraft}
            onSave={handleSave}
            onOpenPrint={() => setPrintOpen(true)}
            onNotify={(m) => notify(m)}
          />
        </div>
      </div>

      {/* Print Modal */}
      <PrintWorkOrderModal
        open={printOpen}
        draft={draft}
        folderName={activeFolderName}
        calc={calc}
        onClose={() => setPrintOpen(false)}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-bold shadow-lg ${
            toast.isError
              ? "bg-red-600 text-white"
              : "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
