"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  Copy,
  Info,
  Printer,
  Save,
  SaveAll,
} from "lucide-react";
import {
  ANGLE_SIZES,
  buildWorkOrderText,
  findAngleSpec,
  fmtNum,
  getDimRange,
  SEAM_SIDE_LABELS,
  SHAPE_META,
  switchShapePreservingDims,
  TABLE_1,
  THICKNESS_LIST,
  type CalcResult,
  type DimField,
} from "@/lib/angle-calc";
import {
  computeShapeGeom,
  FinishedShapeSVG,
  UnfoldedNotchSVG,
} from "@/components/AngleDiagrams";
import type {
  DrawingDraft,
  FolderRow,
  SeamSide,
  ShapeType,
  Thickness,
} from "@/types/database";

interface DirectDiagramEditorProps {
  folders: FolderRow[];
  draft: DrawingDraft;
  calc: CalcResult;
  isDirty: boolean;
  saving: boolean;
  onChangeDraft: (updater: (prev: DrawingDraft) => DrawingDraft) => void;
  onSave: (asNew: boolean) => Promise<void>;
  onOpenPrint: () => void;
  onNotify: (msg: string) => void;
}

const STAGE_W = 580;
const STAGE_H = 300;

export function DirectDiagramEditor({
  folders,
  draft,
  calc,
  isDirty,
  saving,
  onChangeDraft,
  onSave,
  onOpenPrint,
  onNotify,
}: DirectDiagramEditorProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dimMode, setDimMode] = useState<"both" | "cum">("both");
  const [showFormula, setShowFormula] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editingDim, setEditingDim] = useState<{ key: DimField; text: string } | null>(null);

  const angleSpec = useMemo(
    () => findAngleSpec(draft.angle_size, draft.thickness),
    [draft.angle_size, draft.thickness]
  );

  const geom = useMemo(() => computeShapeGeom(calc, STAGE_W, STAGE_H), [calc]);

  const isMinSWarning =
    draft.shape === "ro" &&
    (calc.A < angleSpec.minS || calc.B < angleSpec.minS);

  const handleShapeChange = (shape: ShapeType) => {
    if (draft.shape === shape) return;
    const { next, note } = switchShapePreservingDims(draft, shape);
    onChangeDraft(() => next);
    if (note) onNotify(note);
  };

  const handleAngleSizeChange = (sizeId: string) => {
    const spec = ANGLE_SIZES.find((a) => a.id === sizeId);
    if (!spec) return;
    onChangeDraft((prev) => ({
      ...prev,
      angle_size: spec.id,
      thickness: spec.thickness,
    }));
    onNotify(
      `鋼材を L-${spec.label}t に変更（最小S:${spec.minS}mm ／ 全長計算は板厚${spec.thickness}tで算出）`
    );
  };

  const handleThicknessChange = (t: Thickness) => {
    const matching = ANGLE_SIZES.find((a) => a.thickness === t);
    onChangeDraft((prev) => ({
      ...prev,
      thickness: t,
      angle_size:
        findAngleSpec(prev.angle_size, t).thickness === t
          ? prev.angle_size
          : matching?.id ?? prev.angle_size,
    }));
  };

  const applyValidDim = (key: DimField, val: number) => {
    onChangeDraft((prev) => {
      const next = { ...prev, [key]: val };
      if (prev.shape === "ro") {
        const isVert = prev.seam_side === "left" || prev.seam_side === "right";
        const seamTotal = isVert ? next.dim_b : next.dim_a;
        if ((isVert && key === "dim_b") || (!isVert && key === "dim_a")) {
          const clampedC = Math.min(next.dim_c, Math.max(10, seamTotal - 10));
          next.dim_c = clampedC;
          next.dim_d = Math.max(10, seamTotal - clampedC);
        } else if (key === "dim_c") {
          const clampedC = Math.min(val, Math.max(10, seamTotal - 10));
          next.dim_c = clampedC;
          next.dim_d = Math.max(10, seamTotal - clampedC);
        } else if (key === "dim_d") {
          const clampedD = Math.min(val, Math.max(10, seamTotal - 10));
          next.dim_d = clampedD;
          next.dim_c = Math.max(10, seamTotal - clampedD);
        }
      }
      return next;
    });
  };

  const handleDimInputChange = (key: DimField, raw: string) => {
    setEditingDim({ key, text: raw });
    if (raw.trim() === "") return;
    const parsed = Number(raw);
    if (Number.isNaN(parsed)) return;
    const { min, max } = getDimRange(
      draft.shape,
      draft.seam_side,
      draft.dim_a,
      draft.dim_b,
      key
    );
    if (parsed >= min && parsed <= max) {
      applyValidDim(key, parsed);
    }
  };

  const commitDimInput = (key: DimField, raw: string) => {
    setEditingDim(null);
    const trimmed = raw.trim();
    const parsed = Number(trimmed);
    const { min, max } = getDimRange(
      draft.shape,
      draft.seam_side,
      draft.dim_a,
      draft.dim_b,
      key
    );
    if (trimmed === "" || Number.isNaN(parsed) || parsed < min || parsed > max) {
      const label = key.replace("dim_", "").toUpperCase();
      onNotify(
        `寸法${label}に「${trimmed || "空欄"}」は入力できません（入力可能範囲: ${fmtNum(min)}〜${fmtNum(max)} mm）`
      );
      return;
    }
    applyValidDim(key, parsed);
  };

  const handleSeamSideChange = (side: SeamSide) => {
    onChangeDraft((prev) => {
      const tot = side === "left" || side === "right" ? prev.dim_b : prev.dim_a;
      const nextC = Math.max(20, Math.min(tot - 20, Math.round(tot / 3 / 10) * 10));
      return {
        ...prev,
        seam_side: side,
        dim_c: nextC,
        dim_d: tot - nextC,
      };
    });
    onNotify(`合わせ目を「${SEAM_SIDE_LABELS[side]}」へ移動しました`);
  };

  const startSeamDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const scaleX = rect.width / STAGE_W;
    const scaleY = rect.height / STAGE_H;

    const side = calc.seamSide;
    const startX = e.clientX;
    const startY = e.clientY;
    const startC = calc.C;
    const seamTotal = calc.seamTotal;
    const edgePx =
      side === "left" || side === "right" ? geom.rh * scaleY : geom.rw * scaleX;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let ratioDelta = 0;
      if (side === "left") ratioDelta = -dy / Math.max(1, edgePx);
      else if (side === "right") ratioDelta = dy / Math.max(1, edgePx);
      else if (side === "top") ratioDelta = dx / Math.max(1, edgePx);
      else ratioDelta = -dx / Math.max(1, edgePx);

      const step = ev.shiftKey ? 1 : 10;
      let nextC = Math.round((startC + ratioDelta * seamTotal) / step) * step;
      nextC = Math.max(10, Math.min(seamTotal - 10, nextC));

      onChangeDraft((prev) => ({
        ...prev,
        dim_c: nextC,
        dim_d: seamTotal - nextC,
      }));
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleCopyText = async () => {
    const text = buildWorkOrderText(draft.name || "無題", draft.angle_size, draft.quantity, calc);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify("加工寸法とノッチ位置をクリップボードにコピーしました");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify("コピーに失敗しました");
    }
  };

  const pct = (x: number, y: number, padX = 52, padY = 18): React.CSSProperties => ({
    left: `${(Math.max(padX, Math.min(STAGE_W - padX, x)) / STAGE_W) * 100}%`,
    top: `${(Math.max(padY, Math.min(STAGE_H - padY, y)) / STAGE_H) * 100}%`,
  });

  // Compute overlay box coordinates in stage space
  const dimBoxes: Array<{
    key: "dim_a" | "dim_b" | "dim_c" | "dim_d";
    label: string;
    value: number;
    x: number;
    y: number;
    isSeam?: boolean;
  }> = [];

  if (draft.shape === "ro") {
    const { x0, y0, rw, rh, seamX, seamY } = geom;
    if (calc.seamSide === "left") {
      dimBoxes.push(
        { key: "dim_a", label: "A", value: draft.dim_a, x: x0 + rw / 2, y: y0 - 24 },
        { key: "dim_b", label: "B", value: draft.dim_b, x: x0 + rw + 54, y: y0 + rh / 2 },
        { key: "dim_d", label: "D", value: draft.dim_d, x: x0 - 54, y: y0 + (seamY - y0) / 2, isSeam: true },
        { key: "dim_c", label: "C", value: draft.dim_c, x: x0 - 54, y: seamY + (y0 + rh - seamY) / 2, isSeam: true }
      );
    } else if (calc.seamSide === "right") {
      dimBoxes.push(
        { key: "dim_a", label: "A", value: draft.dim_a, x: x0 + rw / 2, y: y0 - 24 },
        { key: "dim_b", label: "B", value: draft.dim_b, x: x0 - 54, y: y0 + rh / 2 },
        { key: "dim_c", label: "C", value: draft.dim_c, x: x0 + rw + 54, y: y0 + (seamY - y0) / 2, isSeam: true },
        { key: "dim_d", label: "D", value: draft.dim_d, x: x0 + rw + 54, y: seamY + (y0 + rh - seamY) / 2, isSeam: true }
      );
    } else if (calc.seamSide === "top") {
      dimBoxes.push(
        { key: "dim_a", label: "A", value: draft.dim_a, x: x0 + rw / 2, y: y0 + rh + 24 },
        { key: "dim_b", label: "B", value: draft.dim_b, x: x0 + rw + 54, y: y0 + rh / 2 },
        { key: "dim_c", label: "C", value: draft.dim_c, x: x0 + (seamX - x0) / 2, y: y0 - 24, isSeam: true },
        { key: "dim_d", label: "D", value: draft.dim_d, x: seamX + (x0 + rw - seamX) / 2, y: y0 - 24, isSeam: true }
      );
    } else {
      dimBoxes.push(
        { key: "dim_a", label: "A", value: draft.dim_a, x: x0 + rw / 2, y: y0 - 24 },
        { key: "dim_b", label: "B", value: draft.dim_b, x: x0 + rw + 54, y: y0 + rh / 2 },
        { key: "dim_d", label: "D", value: draft.dim_d, x: x0 + (seamX - x0) / 2, y: y0 + rh + 24, isSeam: true },
        { key: "dim_c", label: "C", value: draft.dim_c, x: seamX + (x0 + rw - seamX) / 2, y: y0 + rh + 24, isSeam: true }
      );
    }
  } else if (draft.shape === "ko") {
    dimBoxes.push(
      { key: "dim_a", label: "A", value: draft.dim_a, x: geom.x0 - 54, y: geom.yA + geom.hA / 2 },
      { key: "dim_b", label: "B", value: draft.dim_b, x: geom.x0 + geom.rw / 2, y: geom.yBottom + 24 },
      { key: "dim_c", label: "C", value: draft.dim_c, x: geom.x0 + geom.rw + 54, y: geom.yC + geom.hC / 2 }
    );
  } else {
    dimBoxes.push(
      { key: "dim_a", label: "A", value: draft.dim_a, x: geom.x0 - 54, y: geom.y0 + geom.rh / 2 },
      { key: "dim_b", label: "B", value: draft.dim_b, x: geom.x0 + geom.rw / 2, y: geom.y0 + geom.rh + 24 }
    );
  }

  // Seam handle & alternative edge switcher positions (clamped away from corner bend badges)
  let handlePos = { x: geom.seamX, y: geom.seamY };
  const edgeBtns: Array<{ side: SeamSide; x: number; y: number }> = [];
  if (draft.shape === "ro") {
    const { x0, y0, rw, rh, seamX, seamY } = geom;
    const clampY = (y: number) =>
      Math.max(y0 + 32, Math.min(y0 + rh - 32, y));
    const clampX = (x: number) =>
      Math.max(x0 + 58, Math.min(x0 + rw - 58, x));

    if (calc.seamSide === "left") {
      handlePos = { x: x0 + Math.min(rw * 0.36, 68), y: clampY(seamY) };
      edgeBtns.push(
        { side: "top", x: x0 + rw * 0.2, y: y0 - 18 },
        { side: "right", x: x0 + rw + 50, y: y0 + rh * 0.16 },
        { side: "bottom", x: x0 + rw / 2, y: y0 + rh + 20 }
      );
    } else if (calc.seamSide === "right") {
      handlePos = { x: x0 + rw - Math.min(rw * 0.36, 68), y: clampY(seamY) };
      edgeBtns.push(
        { side: "left", x: x0 - 50, y: y0 + rh * 0.16 },
        { side: "top", x: x0 + rw * 0.2, y: y0 - 18 },
        { side: "bottom", x: x0 + rw / 2, y: y0 + rh + 20 }
      );
    } else if (calc.seamSide === "top") {
      handlePos = { x: clampX(seamX), y: y0 + 32 };
      edgeBtns.push(
        { side: "left", x: x0 - 50, y: y0 + rh / 2 },
        { side: "right", x: x0 + rw + 50, y: y0 + rh * 0.16 },
        { side: "bottom", x: x0 + rw * 0.2, y: y0 + rh + 20 }
      );
    } else {
      handlePos = { x: clampX(seamX), y: y0 + rh - 32 };
      edgeBtns.push(
        { side: "left", x: x0 - 50, y: y0 + rh / 2 },
        { side: "top", x: x0 + rw * 0.2, y: y0 - 18 },
        { side: "right", x: x0 + rw + 50, y: y0 + rh * 0.16 }
      );
    }
  }

  return (
    <main className="h-full flex flex-col bg-[var(--bg)] min-h-0 overflow-y-auto thin-scroll">
      {/* Top Save & Metadata Bar */}
      <div className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <input
            type="text"
            value={draft.name}
            onChange={(e) =>
              onChangeDraft((prev) => ({ ...prev, name: e.target.value }))
            }
            placeholder="図面・部品名を入力..."
            className="flex-1 min-w-[160px] max-w-[260px] px-3 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold focus:outline-none focus:border-[var(--primary)]"
          />

          <select
            aria-label="保存先フォルダ"
            value={draft.folder_id}
            onChange={(e) =>
              onChangeDraft((prev) => ({ ...prev, folder_id: e.target.value }))
            }
            className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-semibold focus:outline-none focus:border-[var(--primary)] max-w-[180px]"
          >
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                保存先: {f.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-xs">
            <span className="text-[var(--fg-muted)] font-semibold">数量</span>
            <input
              type="number"
              min={1}
              max={9999}
              value={draft.quantity}
              onChange={(e) =>
                onChangeDraft((prev) => ({
                  ...prev,
                  quantity: Math.max(1, Math.min(9999, Number(e.target.value) || 1)),
                }))
              }
              className="w-12 mono-num font-black text-right bg-transparent focus:outline-none"
            />
            <span className="text-[var(--fg-muted)]">本</span>
          </label>

          {isDirty ? (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
              未保存
            </span>
          ) : draft.id ? (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
              保存済
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSave(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {draft.id ? "上書き保存" : "保存する"}
          </button>
          {draft.id && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold transition cursor-pointer"
              title="別名・新規図面として保存"
            >
              <SaveAll className="w-3.5 h-3.5" />
              別名保存
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPrint}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold transition cursor-pointer"
            title="A4加工指示書プレビュー・印刷"
          >
            <Printer className="w-3.5 h-3.5" />
            指示書印刷
          </button>
          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold transition cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            コピー
          </button>
        </div>
      </div>

      {/* Shape + Steel Size + Thickness Strip */}
      <div className="px-4 py-2 border-b border-[var(--border)] bg-[var(--surface)]/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          {/* Shape selector */}
          <div className="flex items-center rounded-lg bg-[var(--surface-muted)] p-0.5 border border-[var(--border)]">
            {(["ro", "ko", "l"] as ShapeType[]).map((sh) => (
              <button
                key={sh}
                type="button"
                onClick={() => handleShapeChange(sh)}
                className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                  draft.shape === sh
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {SHAPE_META[sh].name}
              </button>
            ))}
          </div>

          {/* Angle size dropdown */}
          <select
            aria-label="アングル材サイズ"
            value={angleSpec.id}
            onChange={(e) => handleAngleSizeChange(e.target.value)}
            className="px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] mono-num text-xs font-bold focus:outline-none focus:border-[var(--primary)]"
          >
            {ANGLE_SIZES.map((a) => (
              <option key={a.id} value={a.id}>
                L-{a.label}t (最小S:{a.minS})
              </option>
            ))}
          </select>

          {/* Thickness quick pills */}
          <div className="flex items-center gap-1">
            {THICKNESS_LIST.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleThicknessChange(t)}
                className={`px-2 py-1 rounded-md mono-num text-xs font-bold border transition cursor-pointer ${
                  draft.thickness === t
                    ? "bg-[var(--primary)] text-white border-[var(--primary)]"
                    : "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--primary)]"
                }`}
              >
                {t}t
              </button>
            ))}
          </div>
        </div>

        {/* Live Total L */}
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-semibold text-[var(--fg-muted)]">切断全長 L</span>
          <span className="mono-num text-2xl font-black text-[var(--primary)]">
            {fmtNum(calc.totalL)}
            <span className="text-xs font-bold ml-1">mm</span>
          </span>
        </div>
      </div>

      {/* Main Content Body */}
      <div className="flex-1 p-4 space-y-3 min-h-0">
        {/* Alerts */}
        {(isMinSWarning || draft.thickness >= 6) && (
          <div className="flex flex-wrap gap-2">
            {isMinSWarning && (
              <div className="flex-1 min-w-[260px] flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-500/50 bg-amber-500/10 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  L-{angleSpec.label} の型枠最小S寸法は{" "}
                  <strong className="mono-num">{angleSpec.minS}mm</strong> です（現在 A={fmtNum(calc.A)}, B={fmtNum(calc.B)}）。
                </span>
              </div>
            )}
            {draft.thickness >= 6 && (
              <div className="flex-1 min-w-[260px] flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/8 text-xs font-medium">
                <Info className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <span>
                  厚板（t={draft.thickness}mm）：VノッチのポンチをMW-50別売刃物「ポンチノッチ特」へ交換すると曲げがきれいに仕上がります。
                </span>
              </div>
            )}
          </div>
        )}

        {/* Direct Diagram Input Stage */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1 text-xs">
            <div className="flex items-center gap-2 text-[var(--fg-muted)]">
              <span className="inline-block w-2 h-2 rounded-full bg-[var(--primary)]" />
              <span>
                {draft.shape === "ro"
                  ? "辺の数値を直接編集・赤い「合わせ目」をドラッグ（Shiftで1mm微調整）・点線ボタンで辺移動できます"
                  : "図面上の青い数値枠を直接クリックして外寸を入力してください"}
              </span>
            </div>
            <div className="mono-num text-[11px] text-[var(--fg-muted)]">
              表1定数: t={calc.constant.t} / R={calc.constant.R} / α={calc.constant.alpha} / β={calc.constant.beta}
            </div>
          </div>

          <div className="w-full flex items-center justify-center py-1">
            <div
              ref={stageRef}
              className="relative w-full max-w-[600px]"
              style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}
            >
              <FinishedShapeSVG
                calc={calc}
                width={STAGE_W}
                height={STAGE_H}
                idPrefix="direct"
              />

              {/* Inline Direct Dimension Inputs */}
              {dimBoxes.map((b) => (
                <div
                  key={b.key}
                  style={pct(b.x, b.y)}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1 px-2 py-1 rounded-lg border-[1.5px] shadow-md whitespace-nowrap ${
                    b.isSeam
                      ? "border-[var(--danger)] bg-[var(--surface)]"
                      : "border-[var(--primary)] bg-[var(--surface)]"
                  }`}
                >
                  <span
                    className={`text-xs font-black ${
                      b.isSeam ? "text-[var(--danger)]" : "text-[var(--primary)]"
                    }`}
                  >
                    {b.label}=
                  </span>
                  <input
                    type="number"
                    value={editingDim?.key === b.key ? editingDim.text : b.value}
                    onFocus={() => setEditingDim({ key: b.key, text: String(b.value) })}
                    onChange={(e) => handleDimInputChange(b.key, e.target.value)}
                    onBlur={(e) => commitDimInput(b.key, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        commitDimInput(b.key, (e.target as HTMLInputElement).value);
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    className="no-spin mono-num w-14 text-right text-xs font-black bg-transparent focus:outline-none"
                  />
                  <span className="text-[10px] text-[var(--fg-muted)]">mm</span>
                </div>
              ))}

              {/* Draggable Seam Handle & Edge Switcher Buttons (ロ形 only) */}
              {draft.shape === "ro" && (
                <>
                  <div
                    role="slider"
                    aria-label="合わせ目位置ドラッグハンドル"
                    aria-valuenow={calc.C}
                    style={pct(handlePos.x, handlePos.y, 46, 16)}
                    onPointerDown={startSeamDrag}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--danger)]/90 backdrop-blur-[1px] text-white text-[11px] font-extrabold shadow-md cursor-grab active:cursor-grabbing select-none touch-none whitespace-nowrap"
                    title="ドラッグで合わせ目位置を移動（Shift押下で1mm刻み）"
                  >
                    <span>{calc.isVertSeam ? "↕" : "↔"} 合わせ目</span>
                  </div>

                  {edgeBtns.map((btn) => (
                    <button
                      key={btn.side}
                      type="button"
                      style={pct(btn.x, btn.y, 38, 14)}
                      onClick={() => handleSeamSideChange(btn.side)}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-10 px-2 py-0.5 rounded-full bg-[var(--surface)]/95 border border-dashed border-[var(--fg-muted)] hover:border-solid hover:border-[var(--danger)] hover:text-[var(--danger)] text-[10px] font-bold text-[var(--fg-muted)] transition cursor-pointer whitespace-nowrap"
                      title={`合わせ目を${SEAM_SIDE_LABELS[btn.side]}へ移動`}
                    >
                      ＋{SEAM_SIDE_LABELS[btn.side]}へ
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Unfolded Notch Drawing Card */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold">自動出力：アングル展開図・ノッチ位置（90°Vノッチ）</div>
              <div className="mono-num text-[11px] text-[var(--fg-muted)] mt-0.5">
                {calc.summaryFormula}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-lg bg-[var(--surface-muted)] p-0.5 border border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setDimMode("both")}
                  className={`px-2 py-0.5 rounded text-xs font-bold cursor-pointer ${
                    dimMode === "both" ? "bg-[var(--primary)] text-white" : "text-[var(--fg-muted)]"
                  }`}
                >
                  区間＋累積
                </button>
                <button
                  type="button"
                  onClick={() => setDimMode("cum")}
                  className={`px-2 py-0.5 rounded text-xs font-bold cursor-pointer ${
                    dimMode === "cum" ? "bg-[var(--primary)] text-white" : "text-[var(--fg-muted)]"
                  }`}
                >
                  累積のみ
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowFormula((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5 text-[var(--primary)]" />
                {showFormula ? "検算式を隠す" : "検算式・表1"}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] p-2.5">
            <UnfoldedNotchSVG
              calc={calc}
              dimMode={dimMode}
              width={680}
              idPrefix="mainuf"
            />
          </div>

          <div className="text-[11px] text-[var(--fg-muted)]">
            ※全長・ノッチ位置は板厚（t={draft.thickness}mm）の定数で算出。アングル材サイズ（L-{angleSpec.label}t）は最小S寸法判定・材料集計・加工指示書に反映されます。
          </div>

          {/* Expandable Formula & Table 1 Verification */}
          {showFormula && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
              <div className="md:col-span-7 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] p-3 mono-num text-xs space-y-1">
                <div className="font-sans font-bold text-[var(--primary)] mb-1">
                  計算途中経過（MW-50 計算式）
                </div>
                {calc.formulas.map((line, i) => (
                  <div
                    key={line}
                    className={
                      i === calc.formulas.length - 1
                        ? "font-black text-[var(--primary)] pt-1 border-t border-[var(--border)]"
                        : ""
                    }
                  >
                    {line}
                  </div>
                ))}
              </div>
              <div className="md:col-span-5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] overflow-hidden">
                <div className="px-3 py-1.5 border-b border-[var(--border)] text-xs font-bold">
                  表1 曲げ定数表（クリックで切替）
                </div>
                <table className="w-full text-xs mono-num text-center">
                  <thead className="text-[var(--fg-muted)] border-b border-[var(--border)]">
                    <tr>
                      <th className="py-1">板厚t</th>
                      <th>R</th>
                      <th>α(両側)</th>
                      <th>β(片側)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {THICKNESS_LIST.map((t) => {
                      const row = TABLE_1[t];
                      const active = draft.thickness === t;
                      return (
                        <tr
                          key={t}
                          onClick={() => handleThicknessChange(t)}
                          className={`cursor-pointer ${
                            active
                              ? "bg-[var(--primary)]/15 font-black text-[var(--primary)]"
                              : "hover:bg-black/5"
                          }`}
                        >
                          <td className="py-1">{row.t}t</td>
                          <td>{row.R}</td>
                          <td>{row.alpha}</td>
                          <td>{row.beta}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Memo Field */}
          <div className="pt-1">
            <input
              type="text"
              value={draft.memo}
              onChange={(e) =>
                onChangeDraft((prev) => ({ ...prev, memo: e.target.value }))
              }
              placeholder="加工メモ（例：溶接仕上げ・穴あけ位置・現場名など）..."
              className="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-xs focus:outline-none focus:border-[var(--primary)]"
            />
          </div>
        </div>
      </div>
    </main>
  );
}
