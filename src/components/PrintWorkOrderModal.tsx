"use client";

import React from "react";
import { Printer, X } from "lucide-react";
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

export function PrintWorkOrderModal({
  open,
  draft,
  folderName,
  calc,
  onClose,
}: PrintWorkOrderModalProps) {
  if (!open) return null;

  const spec = findAngleSpec(draft.angle_size, draft.thickness);
  const meta = SHAPE_META[draft.shape];
  const yield55 = Math.floor(5500 / (calc.totalL + 3));
  let cum = 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-muted)]">
          <div className="text-sm font-bold">A4 加工指示書プレビュー</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              印刷 / PDF保存
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto bg-slate-200/70 dark:bg-slate-900/70 flex justify-center">
          <div
            id="print-work-order-sheet"
            className="w-full max-w-[780px] bg-white text-slate-900 p-6 rounded-md shadow-md border border-slate-300 space-y-4"
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-2.5">
              <div>
                <div className="text-[11px] font-bold tracking-widest text-slate-500">
                  ANGLE PROCESSING WORK ORDER // マルチワーカー MW-50 準拠
                </div>
                <h2 className="text-xl font-black mt-0.5">{draft.name || "無題の図面"}</h2>
                <div className="text-xs text-slate-600 mt-0.5">案件フォルダ: {folderName}</div>
              </div>
              <table className="text-xs border-collapse border border-slate-400 mono-num">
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
                    <div className="text-[11px] font-bold text-slate-600">切断全長 L (1本)</div>
                    <div className="mono-num text-xl font-black text-blue-700">
                      {fmtNum(calc.totalL)} mm
                    </div>
                  </div>
                  <div className="border border-slate-300 rounded p-2">
                    <div className="text-[11px] font-bold text-slate-600">定尺5.5m 取り数</div>
                    <div className="mono-num text-base font-bold mt-0.5">
                      {yield55 > 0 ? `${yield55} 本 / 5.5m` : "定尺超過"}
                    </div>
                  </div>
                  <div className="border border-slate-300 rounded p-2">
                    <div className="text-[11px] font-bold text-slate-600">総必要長 (×数量)</div>
                    <div className="mono-num text-base font-bold mt-0.5">
                      {Math.round(calc.totalL * draft.quantity).toLocaleString()} mm
                    </div>
                  </div>
                </div>

                <div className="border border-slate-300 rounded overflow-hidden">
                  <div className="px-2.5 py-1 bg-slate-100 border-b border-slate-300 text-xs font-bold flex justify-between">
                    <span>2. ノッチ位置・罫書き寸法表</span>
                    <span className="mono-num font-normal text-slate-600">
                      t={calc.constant.t} R={calc.constant.R} α={calc.constant.alpha} β={calc.constant.beta}
                    </span>
                  </div>
                  <table className="w-full text-xs mono-num">
                    <thead className="bg-slate-50 border-b border-slate-300 text-slate-600">
                      <tr>
                        <th className="py-1 px-2 text-left">区間</th>
                        <th className="py-1 px-2 text-right">区間長</th>
                        <th className="py-1 px-2 text-right">左端累積位置</th>
                        <th className="py-1 px-2 text-center">曲げ順</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {calc.segments.map((seg, idx) => {
                        cum += seg.val;
                        const notch = calc.notches[idx];
                        return (
                          <tr key={`${seg.key}-${idx}`}>
                            <td className="py-1 px-2 font-semibold">
                              {seg.key} ({seg.label})
                            </td>
                            <td className="py-1 px-2 text-right font-bold">{fmtNum(seg.val)} mm</td>
                            <td
                              className={`py-1 px-2 text-right font-black ${
                                notch ? "text-red-600" : "text-slate-500"
                              }`}
                            >
                              {fmtNum(cum)} mm {notch ? "(ノッチ)" : "(終端)"}
                            </td>
                            <td className="py-1 px-2 text-center font-bold text-red-600">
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
              <UnfoldedNotchSVG calc={calc} paper width={700} height={134} idPrefix="pruf" />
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
                  ※ 材質・引張り強さ等で寸法に違いが生じることがあります。厚板（6t以上）はポンチノッチ特の使用を推奨。
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
