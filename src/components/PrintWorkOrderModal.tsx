"use client";

import React, { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Printer, X } from "lucide-react";
import {
  CIRCLED_NUMS,
  findAngleSpec,
  fmtNum,
  SEAM_SIDE_LABELS,
  SHAPE_META,
  type CalcResult,
} from "@/lib/angle-calc";
import { FinishedShapeSVG, UnfoldedNotchSVG } from "@/components/AngleDiagrams";
import type { DrawingDraft } from "@/types/database";

interface PrintWorkOrderModalProps {
  open: boolean;
  draft: DrawingDraft;
  folderName: string;
  calc: CalcResult;
  onClose: () => void;
}

const SHEET_W = 780;

export function PrintWorkOrderModal({
  open,
  draft,
  folderName,
  calc,
  onClose,
}: PrintWorkOrderModalProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [zoomMode, setZoomMode] = useState<"fit" | "actual">("fit");
  const [fitScale, setFitScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(980);

  useEffect(() => {
    if (!open) return;
    const measure = () => {
      if (viewportRef.current) {
        const avail = Math.max(260, viewportRef.current.clientWidth - 24);
        setFitScale(Math.min(1, avail / SHEET_W));
      }
      if (sheetRef.current) {
        setSheetHeight(sheetRef.current.scrollHeight || 980);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (viewportRef.current) ro.observe(viewportRef.current);
    if (sheetRef.current) ro.observe(sheetRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [open, draft, calc]);

  if (!open) return null;

  const spec = findAngleSpec(draft.angle_size, draft.thickness);
  const meta = SHAPE_META[draft.shape];
  const yield55 = Math.floor(5500 / (calc.totalL + 3));
  const scale = zoomMode === "fit" ? fitScale : 1;
  const isNarrow = fitScale < 0.99;
  let cum = 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface-muted)] shrink-0">
          <div className="text-sm font-bold">A4 加工指示書プレビュー</div>
          <div className="flex items-center gap-1.5">
            {isNarrow && (
              <button
                type="button"
                onClick={() => setZoomMode((m) => (m === "fit" ? "actual" : "fit"))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-bold cursor-pointer"
              >
                {zoomMode === "fit" ? (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    原寸表示
                  </>
                ) : (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    全体表示
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              印刷 / PDF保存
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={viewportRef}
          className="flex-1 min-h-0 p-3 sm:p-5 overflow-auto bg-slate-200/70 dark:bg-slate-900/70"
        >
          {isNarrow && (
            <div className="mb-2 text-center text-[11px] text-slate-600 dark:text-slate-300">
              {zoomMode === "fit"
                ? `A4比率のまま画面幅に合わせて表示中（${Math.round(scale * 100)}%）／「原寸表示」で細部を確認できます`
                : "原寸（100%）表示中：上下左右にスクロールして確認できます"}
            </div>
          )}

          {/* Sized wrapper guarantees full vertical scrollability without bottom clipping */}
          <div
            style={{
              width: `${Math.round(SHEET_W * scale)}px`,
              height: `${Math.round(sheetHeight * scale)}px`,
              margin: "0 auto",
              position: "relative",
            }}
          >
            <div
              ref={sheetRef}
              id="print-work-order-sheet"
              style={{
                width: `${SHEET_W}px`,
                transform: scale < 1 ? `scale(${scale})` : "none",
                transformOrigin: "top left",
              }}
              className="bg-white text-slate-900 p-6 rounded-md shadow-md border border-slate-300 space-y-4"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold tracking-widest text-slate-500 whitespace-nowrap">
                    仙敷アングル加工 // マルチワーカー MW-50 準拠
                  </div>
                  <h2 className="text-xl font-black mt-0.5 leading-snug break-words">
                    {draft.name || "無題の図面"}
                  </h2>
                  <div className="text-xs text-slate-600 mt-0.5">
                    案件フォルダ: {folderName}
                  </div>
                </div>
                <table className="text-xs border-collapse border border-slate-400 mono-num shrink-0 whitespace-nowrap">
                  <tbody>
                    <tr>
                      <td className="px-2 py-1 bg-slate-100 border border-slate-400 font-semibold">鋼材</td>
                      <td className="px-2.5 py-1 border border-slate-400 font-bold">L-{spec.label}t</td>
                      <td className="px-2 py-1 bg-slate-100 border border-slate-400 font-semibold">数量</td>
                      <td className="px-2.5 py-1 border border-slate-400 font-bold">{draft.quantity} 本</td>
                    </tr>
                    <tr>
                      <td className="px-2 py-1 bg-slate-100 border border-slate-400 font-semibold">形状</td>
                      <td className="px-2.5 py-1 border border-slate-400 font-bold">
                        {meta.name} ({meta.bends}曲)
                      </td>
                      <td className="px-2 py-1 bg-slate-100 border border-slate-400 font-semibold">合わせ目</td>
                      <td className="px-2.5 py-1 border border-slate-400 font-bold">
                        {draft.shape === "ro" ? SEAM_SIDE_LABELS[draft.seam_side] : "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Middle */}
              <div className="grid grid-cols-12 gap-4">
                <div className="col-span-5 border border-slate-300 rounded p-2.5">
                  <div className="text-xs font-bold text-slate-700 border-b border-slate-200 pb-1 mb-1">
                    1. 加工後 完成形状（曲げ番号順）
                  </div>
                  <div className="h-[220px]">
                    <FinishedShapeSVG
                      calc={calc}
                      width={280}
                      height={220}
                      showOuterDimensions
                      paper
                      idPrefix="prsh"
                    />
                  </div>
                </div>
                <div className="col-span-7 space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="border-2 border-slate-900 rounded p-2 bg-slate-50">
                      <div className="text-[11px] font-bold text-slate-600 whitespace-nowrap">切断全長 L (1本)</div>
                      <div className="mono-num text-lg font-black text-blue-700 whitespace-nowrap">
                        {fmtNum(calc.totalL)} mm
                      </div>
                    </div>
                    <div className="border border-slate-300 rounded p-2">
                      <div className="text-[11px] font-bold text-slate-600 whitespace-nowrap">定尺5.5m 取り数</div>
                      <div className="mono-num text-sm font-bold mt-1 whitespace-nowrap">
                        {yield55 > 0 ? `${yield55} 本 / 5.5m` : "定尺超過"}
                      </div>
                    </div>
                    <div className="border border-slate-300 rounded p-2">
                      <div className="text-[11px] font-bold text-slate-600 whitespace-nowrap">総必要長 (×数量)</div>
                      <div className="mono-num text-sm font-bold mt-1 whitespace-nowrap">
                        {Math.round(calc.totalL * draft.quantity).toLocaleString()} mm
                      </div>
                    </div>
                  </div>

                  <div className="border border-slate-300 rounded overflow-hidden">
                    <div className="px-2.5 py-1 bg-slate-100 border-b border-slate-300 text-xs font-bold flex justify-between gap-2 whitespace-nowrap">
                      <span>2. ノッチ位置・罫書き寸法表</span>
                      <span className="mono-num font-normal text-slate-600">
                        t={calc.constant.t} R={calc.constant.R} α={calc.constant.alpha} β={calc.constant.beta}
                      </span>
                    </div>
                    <table className="w-full text-xs mono-num">
                      <thead className="bg-slate-50 border-b border-slate-300 text-slate-600 whitespace-nowrap">
                        <tr>
                          <th className="py-1.5 px-2 text-left min-w-[116px]">区間</th>
                          <th className="py-1.5 px-2 text-right min-w-[78px]">区間長</th>
                          <th className="py-1.5 px-2 text-right min-w-[126px]">左端累積位置</th>
                          <th className="py-1.5 px-2 text-center min-w-[54px]">曲げ順</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 whitespace-nowrap">
                        {calc.segments.map((seg, idx) => {
                          cum += seg.val;
                          const notch = calc.notches[idx];
                          return (
                            <tr key={`${seg.key}-${idx}`}>
                              <td className="py-1.5 px-2 font-semibold">
                                {seg.key} ({seg.label})
                              </td>
                              <td className="py-1.5 px-2 text-right font-bold">{fmtNum(seg.val)} mm</td>
                              <td
                                className={`py-1.5 px-2 text-right font-black ${
                                  notch ? "text-red-600" : "text-slate-500"
                                }`}
                              >
                                {fmtNum(cum)} mm {notch ? "(ノッチ)" : "(終端)"}
                              </td>
                              <td className="py-1.5 px-2 text-center font-bold text-red-600">
                                {notch ? CIRCLED_NUMS[notch.bendOrder] : "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Unfolded */}
              <div className="border border-slate-300 rounded p-2.5">
                <div className="text-xs font-bold text-slate-700 mb-1">
                  3. アングル展開・ノッチ加工図（90°Vノッチ / 曲げ番号順に加工）
                </div>
                <UnfoldedNotchSVG calc={calc} paper width={700} height={152} idPrefix="pruf" />
              </div>

              {/* Formulas & Memo */}
              <div className="grid grid-cols-12 gap-3 text-xs">
                <div className="col-span-7 border border-slate-300 rounded p-2.5 mono-num space-y-0.5 bg-slate-50">
                  <div className="font-sans font-bold text-slate-700 mb-1">計算検算ログ</div>
                  {calc.formulas.map((line) => (
                    <div key={line}>{line}</div>
                  ))}
                </div>
                <div className="col-span-5 border border-slate-300 rounded p-2.5 flex flex-col justify-between">
                  <div>
                    <div className="font-bold text-slate-700 mb-1">備考・加工メモ</div>
                    <div className="text-slate-700 whitespace-pre-wrap">
                      {draft.memo || "特記事項なし"}
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-200 mt-2">
                    ※ 材質・引張り強さ等で寸法に違いが生じることがあります。厚板（6t以上）はMW-50別売刃物「ポンチノッチ特」の使用を推奨。
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
