"use client";

import React from "react";
import { fmtNum, type CalcResult } from "@/lib/angle-calc";
import type { DrawingRow } from "@/types/database";

export interface ShapeGeom {
  x0: number;
  y0: number;
  rw: number;
  rh: number;
  seamX: number;
  seamY: number;
  yBottom: number;
  yA: number;
  yC: number;
  hA: number;
  hC: number;
}

export function computeShapeGeom(
  calc: CalcResult,
  W: number,
  H: number,
  pad = { l: 96, r: 96, t: 52, b: 48 }
): ShapeGeom {
  const maxW = Math.max(120, W - pad.l - pad.r);
  const maxH = Math.max(90, H - pad.t - pad.b);

  if (calc.shape === "ro") {
    const ratio = Math.max(0.55, Math.min(2.1, calc.A / Math.max(1, calc.B)));
    let rw = maxW;
    let rh = rw / ratio;
    if (rh > maxH) {
      rh = maxH;
      rw = rh * ratio;
    }
    const x0 = (W - rw) / 2;
    const y0 = (H - rh) / 2 + 2;
    const seamRatio = Math.max(0.14, Math.min(0.86, calc.C / Math.max(1, calc.seamTotal)));
    let seamX = x0;
    let seamY = y0;
    if (calc.seamSide === "left") {
      seamX = x0;
      seamY = y0 + rh - rh * seamRatio;
    } else if (calc.seamSide === "right") {
      seamX = x0 + rw;
      seamY = y0 + rh * seamRatio;
    } else if (calc.seamSide === "top") {
      seamX = x0 + rw * seamRatio;
      seamY = y0;
    } else {
      seamX = x0 + rw - rw * seamRatio;
      seamY = y0 + rh;
    }
    return {
      x0,
      y0,
      rw,
      rh,
      seamX,
      seamY,
      yBottom: y0 + rh,
      yA: y0,
      yC: y0,
      hA: rh,
      hC: rh,
    };
  }

  if (calc.shape === "ko") {
    const maxLeg = Math.max(calc.A, calc.C, 20);
    const ratio = Math.max(0.55, Math.min(2.3, calc.B / maxLeg));
    let rw = maxW;
    let rh = rw / ratio;
    if (rh > maxH) {
      rh = maxH;
      rw = rh * ratio;
    }
    const hA = Math.max(40, rh * (calc.A / maxLeg));
    const hC = Math.max(40, rh * (calc.C / maxLeg));
    const x0 = (W - rw) / 2;
    const yBottom = (H + rh) / 2 - 4;
    return {
      x0,
      y0: yBottom - rh,
      rw,
      rh,
      seamX: x0,
      seamY: yBottom,
      yBottom,
      yA: yBottom - hA,
      yC: yBottom - hC,
      hA,
      hC,
    };
  }

  const ratio = Math.max(0.5, Math.min(2.1, calc.B / Math.max(1, calc.A)));
  let rw = maxW * 0.88;
  let rh = rw / ratio;
  if (rh > maxH) {
    rh = maxH;
    rw = rh * ratio;
  }
  const x0 = (W - rw) / 2 + 8;
  const y0 = (H - rh) / 2 - 4;
  return {
    x0,
    y0,
    rw,
    rh,
    seamX: x0,
    seamY: y0 + rh,
    yBottom: y0 + rh,
    yA: y0,
    yC: y0,
    hA: rh,
    hC: rh,
  };
}

interface FinishedShapeSVGProps {
  calc: CalcResult;
  width?: number;
  height?: number;
  showOuterDimensions?: boolean;
  paper?: boolean;
  idPrefix?: string;
  pad?: { l: number; r: number; t: number; b: number };
}

export function FinishedShapeSVG({
  calc,
  width = 560,
  height = 300,
  showOuterDimensions = false,
  paper = false,
  idPrefix = "sh",
  pad: customPad,
}: FinishedShapeSVGProps) {
  const pad =
    customPad ??
    (showOuterDimensions
      ? { l: 64, r: 64, t: 38, b: 36 }
      : { l: 96, r: 96, t: 52, b: 48 });
  const g = computeShapeGeom(calc, width, height, pad);
  const flange = 14;

  const stroke = paper ? "#0f172a" : "var(--fg)";
  const fill = paper ? "#e2e8f0" : "color-mix(in srgb, var(--primary) 16%, var(--surface))";
  const accent = paper ? "#1d4ed8" : "var(--primary)";
  const err = paper ? "#dc2626" : "var(--danger)";
  const dim = paper ? "#475569" : "var(--fg-muted)";

  const orderMap = {
    left: [1, 4, 3, 2],
    top: [2, 1, 4, 3],
    right: [3, 2, 1, 4],
    bottom: [4, 3, 2, 1],
  } as const;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full block select-none">
      <defs>
        <marker
          id={`${idPrefix}-arr`}
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M0,1 L8,4 L0,7 Z" fill={dim} />
        </marker>
      </defs>

      {calc.shape === "ro" && (
        <>
          <rect
            x={g.x0}
            y={g.y0}
            width={g.rw}
            height={g.rh}
            fill={fill}
            stroke={stroke}
            strokeWidth={2}
          />
          <rect
            x={g.x0 + flange}
            y={g.y0 + flange}
            width={g.rw - flange * 2}
            height={g.rh - flange * 2}
            fill="none"
            stroke={stroke}
            strokeWidth={1.1}
            strokeDasharray="4 2"
          />
          <line x1={g.x0} y1={g.y0} x2={g.x0 + flange} y2={g.y0 + flange} stroke={stroke} strokeWidth={1.1} />
          <line x1={g.x0 + g.rw} y1={g.y0} x2={g.x0 + g.rw - flange} y2={g.y0 + flange} stroke={stroke} strokeWidth={1.1} />
          <line x1={g.x0} y1={g.y0 + g.rh} x2={g.x0 + flange} y2={g.y0 + g.rh - flange} stroke={stroke} strokeWidth={1.1} />
          <line x1={g.x0 + g.rw} y1={g.y0 + g.rh} x2={g.x0 + g.rw - flange} y2={g.y0 + g.rh - flange} stroke={stroke} strokeWidth={1.1} />

          {/* Red seam line */}
          {calc.seamSide === "left" && (
            <line x1={g.x0 - 7} y1={g.seamY} x2={g.x0 + flange + 7} y2={g.seamY} stroke={err} strokeWidth={3.2} />
          )}
          {calc.seamSide === "right" && (
            <line x1={g.x0 + g.rw - flange - 7} y1={g.seamY} x2={g.x0 + g.rw + 7} y2={g.seamY} stroke={err} strokeWidth={3.2} />
          )}
          {calc.seamSide === "top" && (
            <line x1={g.seamX} y1={g.y0 - 7} x2={g.seamX} y2={g.y0 + flange + 7} stroke={err} strokeWidth={3.2} />
          )}
          {calc.seamSide === "bottom" && (
            <line x1={g.seamX} y1={g.y0 + g.rh - flange - 7} x2={g.seamX} y2={g.y0 + g.rh + 7} stroke={err} strokeWidth={3.2} />
          )}

          {/* Inner unfolded labels */}
          {calc.isVertSeam ? (
            <>
              <text x={g.x0 + g.rw / 2} y={g.y0 + flange + 15} textAnchor="middle" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
                A&apos;={fmtNum(calc.Ap)}
              </text>
              <text x={g.x0 + g.rw / 2} y={g.y0 + g.rh - flange - 6} textAnchor="middle" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
                A&apos;={fmtNum(calc.Ap)}
              </text>
              <text
                x={calc.seamSide === "left" ? g.x0 + g.rw - flange - 6 : g.x0 + flange + 6}
                y={g.y0 + g.rh / 2 + 4}
                textAnchor={calc.seamSide === "left" ? "end" : "start"}
                fontSize="12"
                fontWeight="700"
                fill={accent}
                className="mono-num"
              >
                B&apos;={fmtNum(calc.Bp)}
              </text>
            </>
          ) : (
            <>
              <text x={g.x0 + flange + 6} y={g.y0 + g.rh / 2 + 4} textAnchor="start" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
                B&apos;={fmtNum(calc.Bp)}
              </text>
              <text x={g.x0 + g.rw - flange - 6} y={g.y0 + g.rh / 2 + 4} textAnchor="end" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
                B&apos;={fmtNum(calc.Bp)}
              </text>
              <text
                x={g.x0 + g.rw / 2}
                y={calc.seamSide === "top" ? g.y0 + g.rh - flange - 6 : g.y0 + flange + 15}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill={accent}
                className="mono-num"
              >
                A&apos;={fmtNum(calc.Ap)}
              </text>
            </>
          )}

          {/* Bend order badges */}
          {[
            { cx: g.x0 + 9, cy: g.y0 + 9, n: orderMap[calc.seamSide][0] },
            { cx: g.x0 + g.rw - 9, cy: g.y0 + 9, n: orderMap[calc.seamSide][1] },
            { cx: g.x0 + g.rw - 9, cy: g.y0 + g.rh - 9, n: orderMap[calc.seamSide][2] },
            { cx: g.x0 + 9, cy: g.y0 + g.rh - 9, n: orderMap[calc.seamSide][3] },
          ].map((b) => (
            <g key={b.n}>
              <circle cx={b.cx} cy={b.cy} r={9} fill={err} />
              <text x={b.cx} y={b.cy + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff">
                {b.n}
              </text>
            </g>
          ))}

          {showOuterDimensions && (
            <>
              <line x1={g.x0} y1={g.y0 - 18} x2={g.x0} y2={g.y0 - 3} stroke={dim} strokeWidth={1} />
              <line x1={g.x0 + g.rw} y1={g.y0 - 18} x2={g.x0 + g.rw} y2={g.y0 - 3} stroke={dim} strokeWidth={1} />
              <line x1={g.x0 + 3} y1={g.y0 - 12} x2={g.x0 + g.rw - 3} y2={g.y0 - 12} stroke={dim} strokeWidth={1.2} markerStart={`url(#${idPrefix}-arr)`} markerEnd={`url(#${idPrefix}-arr)`} />
              <text x={g.x0 + g.rw / 2} y={g.y0 - 17} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={stroke} className="mono-num">
                A={fmtNum(calc.A)}
              </text>

              <line x1={g.x0 + g.rw + 3} y1={g.y0} x2={g.x0 + g.rw + 20} y2={g.y0} stroke={dim} strokeWidth={1} />
              <line x1={g.x0 + g.rw + 3} y1={g.y0 + g.rh} x2={g.x0 + g.rw + 20} y2={g.y0 + g.rh} stroke={dim} strokeWidth={1} />
              <line x1={g.x0 + g.rw + 14} y1={g.y0 + 3} x2={g.x0 + g.rw + 14} y2={g.y0 + g.rh - 3} stroke={dim} strokeWidth={1.2} markerStart={`url(#${idPrefix}-arr)`} markerEnd={`url(#${idPrefix}-arr)`} />
              <text x={g.x0 + g.rw + 19} y={g.y0 + g.rh / 2 + 4} textAnchor="start" fontSize="11.5" fontWeight="700" fill={stroke} className="mono-num">
                B={fmtNum(calc.B)}
              </text>

              <text x={g.x0 + g.rw / 2} y={g.y0 + g.rh + 22} textAnchor="middle" fontSize="11" fontWeight="700" fill={err} className="mono-num">
                C={fmtNum(calc.C)} / D={fmtNum(calc.D)}
              </text>
            </>
          )}
        </>
      )}

      {calc.shape === "ko" && (
        <>
          <polygon
            points={[
              [g.x0, g.yA],
              [g.x0 + flange, g.yA],
              [g.x0 + flange, g.yBottom - flange],
              [g.x0 + g.rw - flange, g.yBottom - flange],
              [g.x0 + g.rw - flange, g.yC],
              [g.x0 + g.rw, g.yC],
              [g.x0 + g.rw, g.yBottom],
              [g.x0, g.yBottom],
            ]
              .map((p) => p.join(","))
              .join(" ")}
            fill={fill}
            stroke={stroke}
            strokeWidth={2}
          />
          <line x1={g.x0} y1={g.yBottom} x2={g.x0 + flange} y2={g.yBottom - flange} stroke={stroke} strokeWidth={1.1} />
          <line x1={g.x0 + g.rw} y1={g.yBottom} x2={g.x0 + g.rw - flange} y2={g.yBottom - flange} stroke={stroke} strokeWidth={1.1} />
          <text x={g.x0 + flange + 7} y={g.yA + g.hA / 2} textAnchor="start" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
            A&apos;={fmtNum(calc.Ap)}
          </text>
          <text x={g.x0 + g.rw / 2} y={g.yBottom - flange - 7} textAnchor="middle" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
            B&apos;={fmtNum(calc.Bp)}
          </text>
          <text x={g.x0 + g.rw - flange - 7} y={g.yC + g.hC / 2} textAnchor="end" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
            C&apos;={fmtNum(calc.Cp)}
          </text>
          <circle cx={g.x0 + 9} cy={g.yBottom - 9} r={9} fill={err} />
          <text x={g.x0 + 9} y={g.yBottom - 5} textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff">
            1
          </text>
          <circle cx={g.x0 + g.rw - 9} cy={g.yBottom - 9} r={9} fill={err} />
          <text x={g.x0 + g.rw - 9} y={g.yBottom - 5} textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff">
            2
          </text>
          {showOuterDimensions && (
            <>
              <text x={g.x0 - 8} y={g.yA + g.hA / 2 + 4} textAnchor="end" fontSize="11.5" fontWeight="700" fill={stroke} className="mono-num">
                A={fmtNum(calc.A)}
              </text>
              <text x={g.x0 + g.rw / 2} y={g.yBottom + 20} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={stroke} className="mono-num">
                B={fmtNum(calc.B)}
              </text>
              <text x={g.x0 + g.rw + 8} y={g.yC + g.hC / 2 + 4} textAnchor="start" fontSize="11.5" fontWeight="700" fill={stroke} className="mono-num">
                C={fmtNum(calc.C)}
              </text>
            </>
          )}
        </>
      )}

      {calc.shape === "l" && (
        <>
          <polygon
            points={[
              [g.x0, g.y0],
              [g.x0 + flange, g.y0],
              [g.x0 + flange, g.y0 + g.rh - flange],
              [g.x0 + g.rw, g.y0 + g.rh - flange],
              [g.x0 + g.rw, g.y0 + g.rh],
              [g.x0, g.y0 + g.rh],
            ]
              .map((p) => p.join(","))
              .join(" ")}
            fill={fill}
            stroke={stroke}
            strokeWidth={2}
          />
          <line x1={g.x0} y1={g.y0 + g.rh} x2={g.x0 + flange} y2={g.y0 + g.rh - flange} stroke={stroke} strokeWidth={1.1} />
          <text x={g.x0 + flange + 8} y={g.y0 + g.rh / 2} textAnchor="start" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
            A&apos;={fmtNum(calc.Ap)}
          </text>
          <text x={g.x0 + g.rw / 2 + 4} y={g.y0 + g.rh - flange - 8} textAnchor="middle" fontSize="12" fontWeight="700" fill={accent} className="mono-num">
            B&apos;={fmtNum(calc.Bp)}
          </text>
          <circle cx={g.x0 + 9} cy={g.y0 + g.rh - 9} r={9} fill={err} />
          <text x={g.x0 + 9} y={g.y0 + g.rh - 5} textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff">
            1
          </text>
          {showOuterDimensions && (
            <>
              <text x={g.x0 - 8} y={g.y0 + g.rh / 2 + 4} textAnchor="end" fontSize="11.5" fontWeight="700" fill={stroke} className="mono-num">
                A={fmtNum(calc.A)}
              </text>
              <text x={g.x0 + g.rw / 2} y={g.y0 + g.rh + 20} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={stroke} className="mono-num">
                B={fmtNum(calc.B)}
              </text>
            </>
          )}
        </>
      )}
    </svg>
  );
}

interface UnfoldedNotchSVGProps {
  calc: CalcResult;
  dimMode?: "both" | "cum";
  paper?: boolean;
  width?: number;
  height?: number;
  idPrefix?: string;
}

export function UnfoldedNotchSVG({
  calc,
  dimMode = "both",
  paper = false,
  width = 660,
  height,
  idPrefix = "uf",
}: UnfoldedNotchSVGProps) {
  const effectiveHeight = height ?? (dimMode === "both" ? 150 : 114);
  const totalText = fmtNum(calc.totalL);
  const endLabelW = Math.max(36, Math.ceil(totalText.length * 7.5 + 8));

  const leftX = 38;
  const rightX = width - Math.max(46, Math.ceil(endLabelW / 2 + 16));
  const barW = Math.max(160, rightX - leftX);
  const barY = 38;
  const barH = 24;
  const flangeH = 7;

  const total = Math.max(1, calc.totalL);
  const notchLabels = calc.notches.map((n) => fmtNum(n.pos));
  const pillWidths = notchLabels.map((lbl) =>
    Math.max(44, Math.ceil(lbl.length * 7.4 + 12))
  );

  // Two-pass non-overlapping solver so notches, pills, and 0 / totalL labels never collide
  const notchXs = calc.notches.map((n) => leftX + (n.pos / total) * barW);
  const nCount = notchXs.length;
  if (nCount > 0) {
    const leftClear = Math.max(48, 18 + pillWidths[0] / 2);
    const rightClear = Math.max(
      52,
      Math.ceil(endLabelW / 2 + pillWidths[nCount - 1] / 2 + 10)
    );
    const pairGaps: number[] = [];
    for (let i = 1; i < nCount; i++) {
      pairGaps.push(Math.ceil((pillWidths[i - 1] + pillWidths[i]) / 2 + 8));
    }

    const totalMinInternal = pairGaps.reduce((a, b) => a + b, 0);
    const availableSpan = Math.max(1, rightX - rightClear - (leftX + leftClear));

    if (totalMinInternal > availableSpan && nCount > 1) {
      const step = availableSpan / (nCount - 1);
      for (let i = 0; i < nCount; i++) {
        notchXs[i] = leftX + leftClear + step * i;
      }
    } else {
      // Forward pass
      notchXs[0] = Math.max(leftX + leftClear, notchXs[0]);
      for (let i = 1; i < nCount; i++) {
        notchXs[i] = Math.max(notchXs[i - 1] + pairGaps[i - 1], notchXs[i]);
      }
      // Backward pass
      notchXs[nCount - 1] = Math.min(rightX - rightClear, notchXs[nCount - 1]);
      for (let i = nCount - 2; i >= 0; i--) {
        notchXs[i] = Math.min(notchXs[i + 1] - pairGaps[i], notchXs[i]);
      }
      // Final safety clamp
      notchXs[0] = Math.max(leftX + leftClear, notchXs[0]);
    }
  }

  let pathD = `M ${leftX} ${barY}`;
  notchXs.forEach((nx) => {
    pathD += ` L ${nx - 9} ${barY} L ${nx} ${barY + barH - flangeH} L ${nx + 9} ${barY}`;
  });
  pathD += ` L ${rightX} ${barY} L ${rightX} ${barY + barH} L ${leftX} ${barY + barH} Z`;

  const stroke = paper ? "#0f172a" : "var(--fg)";
  const fill = paper ? "#e2e8f0" : "color-mix(in srgb, var(--primary) 16%, var(--surface))";
  const inner = paper ? "#cbd5e1" : "color-mix(in srgb, var(--primary) 32%, var(--surface))";
  const acc = paper ? "#1d4ed8" : "var(--primary)";
  const err = paper ? "#dc2626" : "var(--danger)";
  const muted = paper ? "#64748b" : "var(--fg-muted)";
  const bgPill = paper ? "#ffffff" : "var(--surface-muted)";
  const errBg = paper ? "#fee2e2" : "color-mix(in srgb, var(--danger) 14%, var(--surface))";

  const segY = barY + barH + 13;
  const cumY = dimMode === "both" ? segY + 59 : barY + barH + 34;
  const bounds = [leftX, ...notchXs, rightX];

  const totalPillText = `全長 L = ${totalText} mm`;
  const totalPillW = Math.max(136, Math.ceil(totalPillText.length * 9 + 16));
  const barCenterX = (leftX + rightX) / 2;

  return (
    <svg viewBox={`0 0 ${width} ${effectiveHeight}`} className="w-full h-auto block select-none">
      <defs>
        <marker id={`${idPrefix}-m`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M0,1 L8,4 L0,7 Z" fill={muted} />
        </marker>
        <marker id={`${idPrefix}-p`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M0,1 L8,4 L0,7 Z" fill={acc} />
        </marker>
      </defs>

      {/* Total L */}
      <line x1={leftX} y1={11} x2={leftX} y2={barY - 2} stroke={acc} strokeWidth={1} strokeDasharray="3 2" />
      <line x1={rightX} y1={11} x2={rightX} y2={barY - 2} stroke={acc} strokeWidth={1} strokeDasharray="3 2" />
      <line x1={leftX + 3} y1={16} x2={rightX - 3} y2={16} stroke={acc} strokeWidth={1.5} markerStart={`url(#${idPrefix}-p)`} markerEnd={`url(#${idPrefix}-p)`} />
      <rect x={barCenterX - totalPillW / 2} y={6} width={totalPillW} height={19} rx={4} fill={bgPill} />
      <text x={barCenterX} y={20} textAnchor="middle" fontSize="13" fontWeight="800" fill={acc} className="mono-num">
        {totalPillText}
      </text>

      {/* Angle bar + V notches */}
      <path d={pathD} fill={fill} stroke={stroke} strokeWidth={1.8} />
      <rect x={leftX} y={barY + barH - flangeH} width={barW} height={flangeH} fill={inner} stroke={stroke} strokeWidth={1.1} />

      {/* Notch guides + bend order badges */}
      {calc.notches.map((n, i) => {
        const nx = notchXs[i];
        return (
          <g key={n.index}>
            <line x1={nx} y1={barY - 5} x2={nx} y2={cumY - 14} stroke={err} strokeWidth={1.1} strokeDasharray="3 2" />
            <circle cx={nx} cy={barY + 2} r={8} fill={err} />
            <text x={nx} y={barY + 5.5} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#fff">
              {n.bendOrder}
            </text>
          </g>
        );
      })}

      {/* Segment lengths (2-line key + value so narrow segments never clip or collide) */}
      {dimMode === "both" && (
        <>
          <line x1={leftX} y1={barY + barH + 2} x2={leftX} y2={segY + 6} stroke={muted} strokeWidth={1} />
          <line x1={rightX} y1={barY + barH + 2} x2={rightX} y2={segY + 6} stroke={muted} strokeWidth={1} />
          {calc.segments.map((seg, i) => {
            const x1 = bounds[i];
            const x2 = bounds[i + 1];
            const mid = (x1 + x2) / 2;
            return (
              <g key={`${seg.key}-${i}`}>
                <line x1={x1 + 3} y1={segY} x2={x2 - 3} y2={segY} stroke={muted} strokeWidth={1.1} markerStart={`url(#${idPrefix}-m)`} markerEnd={`url(#${idPrefix}-m)`} />
                <text x={mid} y={segY + 13} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={muted} className="mono-num">
                  {seg.key}
                </text>
                <text x={mid} y={segY + 26} textAnchor="middle" fontSize="11.5" fontWeight="800" fill={stroke} className="mono-num">
                  {fmtNum(seg.val)}
                </text>
              </g>
            );
          })}
        </>
      )}

      {/* Cumulative notch ruler baseline + safe inset end labels */}
      <line x1={leftX} y1={cumY - 14} x2={leftX} y2={cumY - 9} stroke={muted} strokeWidth={1} />
      <line x1={rightX} y1={cumY - 14} x2={rightX} y2={cumY - 9} stroke={muted} strokeWidth={1} />

      <text x={leftX} y={cumY} textAnchor="middle" fontSize="11.5" fontWeight="800" fill={muted} className="mono-num">
        0
      </text>
      <text x={rightX} y={cumY} textAnchor="middle" fontSize="11.5" fontWeight="800" fill={acc} className="mono-num">
        {totalText}
      </text>
      {calc.notches.map((n, i) => {
        const nx = notchXs[i];
        const pw = pillWidths[i];
        return (
          <g key={`cum-${n.index}`}>
            <rect x={nx - pw / 2} y={cumY - 13} width={pw} height={18} rx={4} fill={errBg} stroke={err} strokeWidth={1} />
            <text x={nx} y={cumY} textAnchor="middle" fontSize="11.5" fontWeight="800" fill={err} className="mono-num">
              {notchLabels[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function DrawingThumbSVG({ item }: { item: DrawingRow }) {
  const fill = "color-mix(in srgb, var(--primary) 20%, var(--surface))";
  const st = "var(--fg)";
  const err = "var(--danger)";

  if (item.shape === "ro") {
    const ratio = Math.max(0.55, Math.min(1.8, item.dim_a / Math.max(1, item.dim_b)));
    let w = 44;
    let h = w / ratio;
    if (h > 32) {
      h = 32;
      w = h * ratio;
    }
    const x = (56 - w) / 2;
    const y = (40 - h) / 2;
    const side = item.seam_side || "left";
    const tot = side === "left" || side === "right" ? item.dim_b : item.dim_a;
    const r = Math.max(0.2, Math.min(0.8, (item.dim_c || tot / 2) / Math.max(1, tot)));
    return (
      <svg viewBox="0 0 56 40" className="w-full h-full block">
        <rect x={x} y={y} width={w} height={h} fill={fill} stroke={st} strokeWidth={1.6} />
        {side === "left" && <line x1={x - 3} y1={y + h - h * r} x2={x + 6} y2={y + h - h * r} stroke={err} strokeWidth={2.4} />}
        {side === "right" && <line x1={x + w - 6} y1={y + h * r} x2={x + w + 3} y2={y + h * r} stroke={err} strokeWidth={2.4} />}
        {side === "top" && <line x1={x + w * r} y1={y - 3} x2={x + w * r} y2={y + 6} stroke={err} strokeWidth={2.4} />}
        {side === "bottom" && <line x1={x + w - w * r} y1={y + h - 6} x2={x + w - w * r} y2={y + h + 3} stroke={err} strokeWidth={2.4} />}
      </svg>
    );
  }
  if (item.shape === "ko") {
    return (
      <svg viewBox="0 0 56 40" className="w-full h-full block">
        <path d="M10 8 L16 8 L16 28 L40 28 L40 8 L46 8 L46 34 L10 34 Z" fill={fill} stroke={st} strokeWidth={1.5} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 56 40" className="w-full h-full block">
      <path d="M14 6 L20 6 L20 28 L44 28 L44 34 L14 34 Z" fill={fill} stroke={st} strokeWidth={1.5} />
    </svg>
  );
}
