import type { DrawingDraft, SeamSide, ShapeType, Thickness } from "@/types/database";

export type DimField = "dim_a" | "dim_b" | "dim_c" | "dim_d";

export function getDimRange(
  shape: ShapeType,
  seamSide: SeamSide,
  dimA: number,
  dimB: number,
  key: DimField
): { min: number; max: number } {
  if (shape === "ro") {
    if (key === "dim_a" || key === "dim_b") {
      return { min: 40, max: 5000 };
    }
    const isVert = seamSide === "left" || seamSide === "right";
    const seamTotal = Math.max(40, isVert ? dimB : dimA);
    return { min: 10, max: Math.max(10, seamTotal - 10) };
  }
  return { min: 20, max: 5000 };
}

export function switchShapePreservingDims(
  prev: DrawingDraft,
  nextShape: ShapeType
): { next: DrawingDraft; note: string } {
  if (prev.shape === nextShape) return { next: prev, note: "" };
  const shapeName = SHAPE_META[nextShape].name;
  if (nextShape === "l") {
    const a = Math.max(20, prev.dim_a);
    const b = Math.max(20, prev.dim_b);
    return {
      next: { ...prev, shape: "l", dim_a: a, dim_b: b },
      note: `${shapeName}へ切替（A=${fmtNum(a)}・B=${fmtNum(b)}を引き継ぎ）`,
    };
  }
  if (nextShape === "ko") {
    const a = Math.max(20, prev.dim_a);
    const b = Math.max(20, prev.dim_b);
    const c = prev.shape === "l" ? a : Math.max(20, prev.dim_c || a);
    return {
      next: { ...prev, shape: "ko", dim_a: a, dim_b: b, dim_c: c },
      note: `${shapeName}へ切替（A=${fmtNum(a)}・B=${fmtNum(b)}・C=${fmtNum(c)}を引き継ぎ）`,
    };
  }
  const a = Math.max(40, prev.dim_a);
  const b = Math.max(40, prev.dim_b);
  const side: SeamSide = prev.seam_side || "left";
  const seamTotal = side === "left" || side === "right" ? b : a;
  let c = prev.dim_c;
  if (!Number.isFinite(c) || c < 10 || c > seamTotal - 10) {
    c = Math.max(10, Math.min(seamTotal - 10, Math.round(seamTotal / 3 / 10) * 10 || 10));
  }
  const d = Math.max(10, seamTotal - c);
  return {
    next: { ...prev, shape: "ro", dim_a: a, dim_b: b, dim_c: c, dim_d: d, seam_side: side },
    note: `${shapeName}へ切替（A=${fmtNum(a)}・B=${fmtNum(b)}を引き継ぎ／C=${fmtNum(c)}・D=${fmtNum(d)}）`,
  };
}

export interface BendConstant {
  t: Thickness;
  R: number;
  alpha: number;
  beta: number;
}

/** MW-50 カタログ26ページ 表1：板厚別 曲げ定数表 */
export const TABLE_1: Record<Thickness, BendConstant> = {
  3: { t: 3, R: 3, alpha: 7, beta: 3.5 },
  4: { t: 4, R: 3, alpha: 8, beta: 4 },
  5: { t: 5, R: 5, alpha: 12, beta: 6 },
  6: { t: 6, R: 5, alpha: 12.5, beta: 6.5 },
  8: { t: 8, R: 8, alpha: 19, beta: 9.5 },
  9: { t: 9, R: 8, alpha: 19.5, beta: 10 },
};

export const THICKNESS_LIST: Thickness[] = [3, 4, 5, 6, 8, 9];

export interface AngleSizeSpec {
  id: string;
  label: string;
  width: number;
  thickness: Thickness;
  minS: number;
}

/** MW-50 カタログ26ページ右上：アングル材サイズ別 最小S寸法表 */
export const ANGLE_SIZES: AngleSizeSpec[] = [
  { id: "25x25x3", label: "25×25×3", width: 25, thickness: 3, minS: 175 },
  { id: "30x30x3", label: "30×30×3", width: 30, thickness: 3, minS: 180 },
  { id: "40x40x3", label: "40×40×3", width: 40, thickness: 3, minS: 190 },
  { id: "40x40x5", label: "40×40×5", width: 40, thickness: 5, minS: 200 },
  { id: "45x45x4", label: "45×45×4", width: 45, thickness: 4, minS: 200 },
  { id: "45x45x5", label: "45×45×5", width: 45, thickness: 5, minS: 205 },
  { id: "50x50x4", label: "50×50×4", width: 50, thickness: 4, minS: 205 },
  { id: "50x50x5", label: "50×50×5", width: 50, thickness: 5, minS: 210 },
  { id: "50x50x6", label: "50×50×6", width: 50, thickness: 6, minS: 210 },
  { id: "60x60x4", label: "60×60×4", width: 60, thickness: 4, minS: 215 },
  { id: "60x60x5", label: "60×60×5", width: 60, thickness: 5, minS: 220 },
  { id: "60x60x6", label: "60×60×6", width: 60, thickness: 6, minS: 225 },
  { id: "65x65x6", label: "65×65×6", width: 65, thickness: 6, minS: 225 },
  { id: "65x65x8", label: "65×65×8", width: 65, thickness: 8, minS: 230 },
  { id: "70x70x6", label: "70×70×6", width: 70, thickness: 6, minS: 230 },
  { id: "75x75x6", label: "75×75×6", width: 75, thickness: 6, minS: 240 },
  { id: "75x75x9", label: "75×75×9", width: 75, thickness: 9, minS: 240 },
];

export const SHAPE_META: Record<
  ShapeType,
  { name: string; sub: string; bends: number }
> = {
  ro: { name: "ロ形", sub: "4ヶ所曲げ・枠型", bends: 4 },
  ko: { name: "コ形", sub: "2ヶ所曲げ・U型", bends: 2 },
  l: { name: "L形", sub: "1ヶ所曲げ・L型", bends: 1 },
};

export const SEAM_SIDE_LABELS: Record<SeamSide, string> = {
  left: "左辺",
  top: "上辺",
  right: "右辺",
  bottom: "下辺",
};

export const CIRCLED_NUMS = ["", "①", "②", "③", "④"];

export function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function findAngleSpec(angleSize: string, thickness: Thickness): AngleSizeSpec {
  return (
    ANGLE_SIZES.find((s) => s.id === angleSize) ??
    ANGLE_SIZES.find((s) => s.thickness === thickness) ??
    ANGLE_SIZES[7]
  );
}

export interface UnfoldedSegment {
  key: string;
  label: string;
  val: number;
  outer: number;
}

export interface NotchPoint {
  index: number;
  pos: number;
  bendOrder: number;
  corner: string;
}

export interface CalcResult {
  constant: BendConstant;
  shape: ShapeType;
  A: number;
  B: number;
  C: number;
  D: number;
  seamSide: SeamSide;
  isVertSeam: boolean;
  seamTotal: number;
  Ap: number;
  Bp: number;
  Cp: number;
  Dp: number;
  segments: UnfoldedSegment[];
  notches: NotchPoint[];
  totalL: number;
  outerSum: number;
  formulas: string[];
  summaryFormula: string;
}

export interface CalcInput {
  shape: ShapeType;
  thickness: Thickness;
  dim_a: number;
  dim_b: number;
  dim_c: number;
  dim_d: number;
  seam_side: SeamSide;
}

export function calculateAngle(input: CalcInput): CalcResult {
  const constant = TABLE_1[input.thickness] ?? TABLE_1[5];
  const { R, t, alpha, beta } = constant;
  const rt = R + t;

  if (input.shape === "ro") {
    const A = Math.max(40, Number(input.dim_a) || 400);
    const B = Math.max(40, Number(input.dim_b) || 300);
    const seamSide: SeamSide = input.seam_side || "left";
    const isVertSeam = seamSide === "left" || seamSide === "right";
    const seamTotal = isVertSeam ? B : A;
    const C = Math.max(
      10,
      Math.min(seamTotal - 10, Number(input.dim_c) || Math.round(seamTotal / 3))
    );
    const D = Math.max(10, seamTotal - C);

    const Ap = A - 2 * rt + alpha;
    const Bp = B - 2 * rt + alpha;
    const Cp = C - rt + beta;
    const Dp = D - rt + beta;
    const outerSum = 2 * A + 2 * B;

    if (isVertSeam) {
      const totalL = 2 * Ap + Bp + Cp + Dp;
      const segments: UnfoldedSegment[] = [
        { key: "C'", label: seamSide === "left" ? "左辺下 C" : "右辺上 C", val: Cp, outer: C },
        { key: "A'", label: seamSide === "left" ? "下辺 A" : "上辺 A", val: Ap, outer: A },
        { key: "B'", label: seamSide === "left" ? "右辺 B" : "左辺 B", val: Bp, outer: B },
        { key: "A'", label: seamSide === "left" ? "上辺 A" : "下辺 A", val: Ap, outer: A },
        { key: "D'", label: seamSide === "left" ? "左辺上 D" : "右辺下 D", val: Dp, outer: D },
      ];
      const corners =
        seamSide === "left"
          ? ["左下角", "右下角", "右上角", "左上角"]
          : ["右上角", "左上角", "左下角", "右下角"];
      const notches: NotchPoint[] = [
        { index: 1, pos: Cp, bendOrder: 2, corner: corners[0] },
        { index: 2, pos: Cp + Ap, bendOrder: 3, corner: corners[1] },
        { index: 3, pos: Cp + Ap + Bp, bendOrder: 4, corner: corners[2] },
        { index: 4, pos: Cp + Ap + Bp + Ap, bendOrder: 1, corner: corners[3] },
      ];
      const formulas = [
        `A' = ${fmtNum(A)} - 2(${R} + ${t}) + ${alpha} = ${fmtNum(Ap)}`,
        `B' = ${fmtNum(B)} - 2(${R} + ${t}) + ${alpha} = ${fmtNum(Bp)}`,
        `C' = ${fmtNum(C)} - (${R} + ${t}) + ${beta} = ${fmtNum(Cp)}`,
        `D' = ${fmtNum(D)} - (${R} + ${t}) + ${beta} = ${fmtNum(Dp)}`,
        `L  = 2 × ${fmtNum(Ap)} + ${fmtNum(Bp)} + ${fmtNum(Cp)} + ${fmtNum(Dp)} = ${fmtNum(totalL)} mm`,
      ];
      return {
        constant,
        shape: "ro",
        A,
        B,
        C,
        D,
        seamSide,
        isVertSeam,
        seamTotal,
        Ap,
        Bp,
        Cp,
        Dp,
        segments,
        notches,
        totalL,
        outerSum,
        formulas,
        summaryFormula: `L = 2×A'(${fmtNum(Ap)}) + B'(${fmtNum(Bp)}) + C'(${fmtNum(Cp)}) + D'(${fmtNum(Dp)}) = ${fmtNum(totalL)}mm [${SEAM_SIDE_LABELS[seamSide]}合わせ]`,
      };
    }

    // Horizontal seam (top or bottom): splits A into C and D
    const totalL = 2 * Bp + Ap + Cp + Dp;
    const segments: UnfoldedSegment[] = [
      { key: "C'", label: seamSide === "top" ? "上辺左 C" : "下辺右 C", val: Cp, outer: C },
      { key: "B'", label: seamSide === "top" ? "左辺 B" : "右辺 B", val: Bp, outer: B },
      { key: "A'", label: seamSide === "top" ? "下辺 A" : "上辺 A", val: Ap, outer: A },
      { key: "B'", label: seamSide === "top" ? "右辺 B" : "左辺 B", val: Bp, outer: B },
      { key: "D'", label: seamSide === "top" ? "上辺右 D" : "下辺左 D", val: Dp, outer: D },
    ];
    const corners =
      seamSide === "top"
        ? ["左上角", "左下角", "右下角", "右上角"]
        : ["右下角", "右上角", "左上角", "左下角"];
    const notches: NotchPoint[] = [
      { index: 1, pos: Cp, bendOrder: 2, corner: corners[0] },
      { index: 2, pos: Cp + Bp, bendOrder: 3, corner: corners[1] },
      { index: 3, pos: Cp + Bp + Ap, bendOrder: 4, corner: corners[2] },
      { index: 4, pos: Cp + Bp + Ap + Bp, bendOrder: 1, corner: corners[3] },
    ];
    const formulas = [
      `A' = ${fmtNum(A)} - 2(${R} + ${t}) + ${alpha} = ${fmtNum(Ap)}`,
      `B' = ${fmtNum(B)} - 2(${R} + ${t}) + ${alpha} = ${fmtNum(Bp)}`,
      `C' = ${fmtNum(C)} - (${R} + ${t}) + ${beta} = ${fmtNum(Cp)}`,
      `D' = ${fmtNum(D)} - (${R} + ${t}) + ${beta} = ${fmtNum(Dp)}`,
      `L  = 2 × ${fmtNum(Bp)} + ${fmtNum(Ap)} + ${fmtNum(Cp)} + ${fmtNum(Dp)} = ${fmtNum(totalL)} mm`,
    ];
    return {
      constant,
      shape: "ro",
      A,
      B,
      C,
      D,
      seamSide,
      isVertSeam,
      seamTotal,
      Ap,
      Bp,
      Cp,
      Dp,
      segments,
      notches,
      totalL,
      outerSum,
      formulas,
      summaryFormula: `L = 2×B'(${fmtNum(Bp)}) + A'(${fmtNum(Ap)}) + C'(${fmtNum(Cp)}) + D'(${fmtNum(Dp)}) = ${fmtNum(totalL)}mm [${SEAM_SIDE_LABELS[seamSide]}合わせ]`,
    };
  }

  if (input.shape === "ko") {
    const A = Math.max(20, Number(input.dim_a) || 200);
    const B = Math.max(20, Number(input.dim_b) || 400);
    const C = Math.max(20, Number(input.dim_c) || 200);
    const Ap = A - rt + beta;
    const Bp = B - 2 * rt + alpha;
    const Cp = C - rt + beta;
    const totalL = Ap + Bp + Cp;
    const outerSum = A + B + C;
    return {
      constant,
      shape: "ko",
      A,
      B,
      C,
      D: 0,
      seamSide: "left",
      isVertSeam: true,
      seamTotal: B,
      Ap,
      Bp,
      Cp,
      Dp: 0,
      segments: [
        { key: "A'", label: "左脚 A", val: Ap, outer: A },
        { key: "B'", label: "底辺 B", val: Bp, outer: B },
        { key: "C'", label: "右脚 C", val: Cp, outer: C },
      ],
      notches: [
        { index: 1, pos: Ap, bendOrder: 1, corner: "左角" },
        { index: 2, pos: Ap + Bp, bendOrder: 2, corner: "右角" },
      ],
      totalL,
      outerSum,
      formulas: [
        `A' = ${fmtNum(A)} - (${R} + ${t}) + ${beta} = ${fmtNum(Ap)}`,
        `B' = ${fmtNum(B)} - 2(${R} + ${t}) + ${alpha} = ${fmtNum(Bp)}`,
        `C' = ${fmtNum(C)} - (${R} + ${t}) + ${beta} = ${fmtNum(Cp)}`,
        `L  = ${fmtNum(Ap)} + ${fmtNum(Bp)} + ${fmtNum(Cp)} = ${fmtNum(totalL)} mm`,
      ],
      summaryFormula: `L = A'(${fmtNum(Ap)}) + B'(${fmtNum(Bp)}) + C'(${fmtNum(Cp)}) = ${fmtNum(totalL)}mm`,
    };
  }

  // L shape
  const A = Math.max(20, Number(input.dim_a) || 300);
  const B = Math.max(20, Number(input.dim_b) || 400);
  const Ap = A - rt + beta;
  const Bp = B - rt + beta;
  const totalL = Ap + Bp;
  const outerSum = A + B;
  return {
    constant,
    shape: "l",
    A,
    B,
    C: 0,
    D: 0,
    seamSide: "left",
    isVertSeam: true,
    seamTotal: B,
    Ap,
    Bp,
    Cp: 0,
    Dp: 0,
    segments: [
      { key: "A'", label: "縦辺 A", val: Ap, outer: A },
      { key: "B'", label: "横辺 B", val: Bp, outer: B },
    ],
    notches: [{ index: 1, pos: Ap, bendOrder: 1, corner: "直角コーナー" }],
    totalL,
    outerSum,
    formulas: [
      `A' = ${fmtNum(A)} - (${R} + ${t}) + ${beta} = ${fmtNum(Ap)}`,
      `B' = ${fmtNum(B)} - (${R} + ${t}) + ${beta} = ${fmtNum(Bp)}`,
      `L  = ${fmtNum(Ap)} + ${fmtNum(Bp)} = ${fmtNum(totalL)} mm`,
    ],
    summaryFormula: `L = A'(${fmtNum(Ap)}) + B'(${fmtNum(Bp)}) = ${fmtNum(totalL)}mm`,
  };
}

export function buildWorkOrderText(
  name: string,
  angleSize: string,
  quantity: number,
  calc: CalcResult
): string {
  const spec = findAngleSpec(angleSize, calc.constant.t);
  const meta = SHAPE_META[calc.shape];
  const lines = [
    `【仙敷アングル加工 加工指示書 / MW-50準拠】`,
    `部品名: ${name}`,
    `形状: ${meta.name} (${meta.sub})${calc.shape === "ro" ? ` / 合わせ目: ${SEAM_SIDE_LABELS[calc.seamSide]}` : ""}`,
    `鋼材: L-${spec.label}t (R=${calc.constant.R}, α=${calc.constant.alpha}, β=${calc.constant.beta})`,
    `製作数: ${quantity} 本 / 1本切断長 L = ${fmtNum(calc.totalL)} mm (総必要長 ${Math.round(calc.totalL * quantity).toLocaleString()} mm)`,
    ``,
    `[計算詳細]`,
    ...calc.formulas,
    ``,
    `[ノッチ罫書き位置（左端からの累積距離 / 曲げ順）]`,
    ...calc.notches.map(
      (n) =>
        `  ノッチ${n.index} (${n.corner}): ${fmtNum(n.pos)} mm  [曲げ順 ${CIRCLED_NUMS[n.bendOrder]}]`
    ),
  ];
  return lines.join("\n");
}
