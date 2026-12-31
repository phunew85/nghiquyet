import {
  Box,
  Layers,
  Pause,
  PieChart,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QUESTION_GROUPS, TOTAL_QUESTIONS } from '../data/questions';
import {
  aggregateReportData,
  getClassificationLabel,
} from '../lib/stats';
import { EvaluationSubmission, ReportSettings } from '../types';

interface Analytics3DViewProps {
  submissions: EvaluationSubmission[];
  settings: ReportSettings;
}

type ChartMode = 'bars3d' | 'scatter4d' | 'donut3d' | 'branch3d';
type BarScope = 'groups' | 'questions';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Projected {
  sx: number;
  sy: number;
  depth: number;
}

interface HoverTip {
  x: number;
  y: number;
  title: string;
  lines: string[];
  accent: string;
}

interface BarHit {
  cx: number;
  cy: number;
  r: number;
  depth: number;
  tip: Omit<HoverTip, 'x' | 'y'>;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shadeHex(hex: string, factor: number, alpha = 1): string {
  const [r, g, b] = hexToRgb(hex);
  const cr = Math.min(255, Math.max(0, Math.round(r * factor)));
  const cg = Math.min(255, Math.max(0, Math.round(g * factor)));
  const cb = Math.min(255, Math.max(0, Math.round(b * factor)));
  return alpha < 1 ? `rgba(${cr},${cg},${cb},${alpha})` : `rgb(${cr},${cg},${cb})`;
}

function getSubTimestampMs(s: EvaluationSubmission, fallbackIdx: number): number {
  const ts = s.createdAt;
  if (ts && typeof ts.toDate === 'function') {
    try {
      return ts.toDate().getTime();
    } catch {
      return fallbackIdx;
    }
  }
  return fallbackIdx;
}

function projectPoint(
  p: Vec3,
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number
): Projected {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  // Rotate around Y axis (yaw)
  const x1 = p.x * cosY - p.z * sinY;
  const z1 = p.x * sinY + p.z * cosY;

  // Rotate around X axis (pitch)
  const y2 = p.y * cosP - z1 * sinP;
  const z2 = p.y * sinP + z1 * cosP;

  // Subtle perspective
  const camDist = 920;
  const persp = camDist / (camDist + z2);

  return {
    sx: cx + x1 * scale * persp,
    sy: cy - y2 * scale * persp,
    depth: z2,
  };
}

function drawQuad(
  ctx: CanvasRenderingContext2D,
  pts: Projected[],
  fill: string,
  stroke?: string
) {
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
}

interface BoxFace {
  pts: Projected[];
  depth: number;
  fill: string;
  stroke: string;
}

function build3DBoxFaces(
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  color: string,
  proj: (p: Vec3) => Projected,
  alpha = 1
): BoxFace[] {
  const v000 = proj({ x: x0, y: y0, z: z0 });
  const v100 = proj({ x: x1, y: y0, z: z0 });
  const v101 = proj({ x: x1, y: y0, z: z1 });
  const v001 = proj({ x: x0, y: y0, z: z1 });

  const v010 = proj({ x: x0, y: y1, z: z0 });
  const v110 = proj({ x: x1, y: y1, z: z0 });
  const v111 = proj({ x: x1, y: y1, z: z1 });
  const v011 = proj({ x: x0, y: y1, z: z1 });

  const avg = (...arr: Projected[]) => arr.reduce((s, a) => s + a.depth, 0) / arr.length;
  const stroke = shadeHex(color, 0.55, alpha * 0.45);

  return [
    { pts: [v010, v110, v111, v011], depth: avg(v010, v110, v111, v011), fill: shadeHex(color, 1.18, alpha), stroke }, // top
    { pts: [v000, v100, v110, v010], depth: avg(v000, v100, v110, v010), fill: shadeHex(color, 0.92, alpha), stroke }, // front
    { pts: [v001, v101, v111, v011], depth: avg(v001, v101, v111, v011), fill: shadeHex(color, 0.72, alpha), stroke }, // back
    { pts: [v100, v101, v111, v110], depth: avg(v100, v101, v111, v110), fill: shadeHex(color, 0.82, alpha), stroke }, // right
    { pts: [v000, v001, v011, v010], depth: avg(v000, v001, v011, v010), fill: shadeHex(color, 1.0, alpha), stroke }, // left
  ];
}

export function Analytics3DView({ submissions, settings }: Analytics3DViewProps) {
  const [mode, setMode] = useState<ChartMode>('bars3d');
  const [barScope, setBarScope] = useState<BarScope>('groups');
  const [darkStage, setDarkStage] = useState(false);

  // Orbit camera state
  const [yaw, setYaw] = useState(-0.62);
  const [pitch, setPitch] = useState(0.46);
  const [zoom, setZoom] = useState(1);

  // 4D Timeline playback state
  const orderedSubmissions = useMemo(() => {
    return [...submissions]
      .map((s, idx) => ({ s, t: getSubTimestampMs(s, idx) }))
      .sort((a, b) => a.t - b.t)
      .map((x) => x.s);
  }, [submissions]);

  const [sliceCount, setSliceCount] = useState<number>(orderedSubmissions.length);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setSliceCount((prev) => {
      if (orderedSubmissions.length === 0) return 0;
      if (prev === 0 || prev > orderedSubmissions.length) return orderedSubmissions.length;
      return prev;
    });
  }, [orderedSubmissions.length]);

  useEffect(() => {
    if (!playing) return;
    if (orderedSubmissions.length === 0) {
      setPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setSliceCount((prev) => {
        if (prev >= orderedSubmissions.length) {
          setPlaying(false);
          return orderedSubmissions.length;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [playing, orderedSubmissions.length]);

  const activeSubs = useMemo(() => {
    if (orderedSubmissions.length === 0) return [];
    const safeSlice = Math.max(1, Math.min(sliceCount || orderedSubmissions.length, orderedSubmissions.length));
    return orderedSubmissions.slice(0, safeSlice);
  }, [orderedSubmissions, sliceCount]);

  const report = useMemo(() => aggregateReportData(activeSubs, settings), [activeSubs, settings]);

  // Dragging & hover refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ active: boolean; lx: number; ly: number }>({
    active: false,
    lx: 0,
    ly: 0,
  });
  const hitsRef = useRef<BarHit[]>([]);
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 900, h: 460 });

  useEffect(() => {
    const updateSize = () => {
      const el = wrapRef.current;
      if (!el) return;
      const w = Math.max(320, Math.floor(el.clientWidth));
      const h = w < 640 ? 360 : 470;
      setCanvasSize({ w, h });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);

  const branchComparisons = useMemo(() => {
    const map = new Map<string, EvaluationSubmission[]>();
    for (const s of activeSubs) {
      const key = (s.partyCell || settings.branchName || 'Chi bộ 1').trim();
      const arr = map.get(key) || [];
      arr.push(s);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([name, list]) => {
      const nonExempt = list.filter((s) => !s.isExempt);
      const graded = nonExempt.filter((s) => s.isGraded && s.status !== 'returned');
      const avgQuizPct =
        nonExempt.length > 0
          ? (nonExempt.reduce((sum, s) => sum + s.correctCount, 0) /
              (nonExempt.length * TOTAL_QUESTIONS)) *
            100
          : 0;
      const avgScore =
        graded.length > 0
          ? graded.reduce((sum, s) => sum + s.totalScore, 0) / graded.length
          : 0;
      const goodPct =
        graded.length > 0
          ? (graded.filter((s) => s.classification === 'tot').length / graded.length) * 100
          : 0;
      return {
        name,
        count: list.length,
        avgQuizPct: Number(avgQuizPct.toFixed(1)),
        avgScore: Number(avgScore.toFixed(1)),
        goodPct: Number(goodPct.toFixed(1)),
      };
    });
  }, [activeSubs, settings.branchName]);

  const drawScene = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { w, h } = canvasSize;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (darkStage) {
      bgGrad.addColorStop(0, '#181414');
      bgGrad.addColorStop(1, '#291718');
    } else {
      bgGrad.addColorStop(0, '#FFFFFF');
      bgGrad.addColorStop(1, '#F6F2EB');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const gridStroke = darkStage ? 'rgba(212,175,55,0.18)' : 'rgba(143,21,25,0.12)';
    const labelColor = darkStage ? '#F5EFE6' : '#292524';
    const mutedColor = darkStage ? '#C7B8AC' : '#78716C';

    if (activeSubs.length === 0) {
      hitsRef.current = [];
      ctx.fillStyle = mutedColor;
      ctx.font = '500 14px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Chưa có dữ liệu phiếu đánh giá để hiển thị biểu đồ 3D / 4D.', w / 2, h / 2);
      return;
    }

    const scaleBase = Math.min(w / 620, h / 460) * zoom;
    const cx = w / 2;
    const cy = h * 0.56;
    const proj = (p: Vec3) => projectPoint(p, yaw, pitch, scaleBase, cx, cy);
    const hits: BarHit[] = [];

    // -------- MODE 1: 3D BAR MATRIX --------
    if (mode === 'bars3d') {
      const seriesLabels = ['Chọn A', 'Chọn B', 'Chọn C', 'Trả lời đúng'];
      const seriesColors = ['#2563EB', '#D97706', '#7C3AED', '#16A34A'];

      const items =
        barScope === 'groups'
          ? report.groupSummaries.map((g, i) => {
              const gStats = report.questionStats.filter((q) => q.groupId === g.groupId);
              const cA = gStats.reduce((s, x) => s + x.countA, 0);
              const cB = gStats.reduce((s, x) => s + x.countB, 0);
              const cC = gStats.reduce((s, x) => s + x.countC, 0);
              return {
                label: `Nhóm ${i + 1}`,
                fullLabel: g.shortTitle,
                vals: [cA, cB, cC, g.correctResponses],
                pct: g.percentCorrect,
              };
            })
          : report.questionStats.map((q) => ({
              label: `C${q.number}`,
              fullLabel: `Nhóm ${q.groupId} · Câu ${q.number} (Đáp án: ${q.correct})`,
              vals: [q.countA, q.countB, q.countC, q.correctCount],
              pct: q.totalAnswered > 0 ? Number(((q.correctCount / q.totalAnswered) * 100).toFixed(1)) : 0,
            }));

      const cols = items.length;
      const rows = barScope === 'groups' ? 4 : 1; // 36 questions plot Correct count as rich 3D bar forest
      const maxVal = Math.max(
        1,
        ...items.flatMap((it) => (rows === 4 ? it.vals : [it.vals[3], it.vals[0] + it.vals[1] + it.vals[2]]))
      );

      const spanX = barScope === 'groups' ? 320 : 390;
      const spanZ = barScope === 'groups' ? 210 : 120;
      const maxH = 190;

      // Ground plane
      const floor = [
        proj({ x: -spanX / 2 - 22, y: -60, z: -spanZ / 2 - 22 }),
        proj({ x: spanX / 2 + 22, y: -60, z: -spanZ / 2 - 22 }),
        proj({ x: spanX / 2 + 22, y: -60, z: spanZ / 2 + 22 }),
        proj({ x: -spanX / 2 - 22, y: -60, z: spanZ / 2 + 22 }),
      ];
      drawQuad(ctx, floor, darkStage ? 'rgba(255,255,255,0.03)' : 'rgba(143,21,25,0.035)', gridStroke);

      // Horizontal reference grid lines on floor
      for (let i = 0; i <= 4; i++) {
        const z = -spanZ / 2 + (spanZ * i) / 4;
        const a = proj({ x: -spanX / 2 - 14, y: -60, z });
        const b = proj({ x: spanX / 2 + 14, y: -60, z });
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.strokeStyle = gridStroke;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // Draw bars sorted by depth
      const allBars: { faces: BoxFace[]; depth: number }[] = [];

      if (barScope === 'groups') {
        const cellX = spanX / cols;
        const cellZ = spanZ / rows;
        const bw = cellX * 0.44;
        const bd = cellZ * 0.44;

        items.forEach((it, ci) => {
          const xCenter = -spanX / 2 + (ci + 0.5) * cellX;
          it.vals.forEach((val, ri) => {
            const zCenter = -spanZ / 2 + (ri + 0.5) * cellZ;
            const barH = Math.max(4, (val / maxVal) * maxH);
            const faces = build3DBoxFaces(
              xCenter - bw / 2,
              xCenter + bw / 2,
              zCenter - bd / 2,
              zCenter + bd / 2,
              -60,
              -60 + barH,
              seriesColors[ri],
              proj
            );
            const topCenter = proj({ x: xCenter, y: -60 + barH / 2, z: zCenter });
            allBars.push({ faces, depth: topCenter.depth });
            hits.push({
              cx: topCenter.sx,
              cy: topCenter.sy,
              r: 18 * scaleBase,
              depth: topCenter.depth,
              tip: {
                title: `${it.label} · ${seriesLabels[ri]}`,
                lines: [
                  it.fullLabel,
                  `Số lượt: ${val}`,
                  `Tỷ lệ đúng cả nhóm: ${it.pct}%`,
                ],
                accent: seriesColors[ri],
              },
            });
          });
        });
      } else {
        // 36 questions in 6x6 3D grid matrix!
        const gridCols = 6;
        const gridRows = 6;
        const cellX = spanX / gridCols;
        const cellZ = (spanZ * 1.9) / gridRows;
        const bw = cellX * 0.48;
        const bd = cellZ * 0.48;

        items.forEach((it, idx) => {
          const ci = idx % gridCols;
          const ri = Math.floor(idx / gridCols);
          const xCenter = -spanX / 2 + (ci + 0.5) * cellX;
          const zCenter = -(spanZ * 1.9) / 2 + (ri + 0.5) * cellZ;
          const correct = it.vals[3];
          const barH = Math.max(5, (correct / maxVal) * maxH);
          const color =
            it.pct >= 85 ? '#166534' : it.pct >= 65 ? '#D97706' : '#B91C1C';
          const faces = build3DBoxFaces(
            xCenter - bw / 2,
            xCenter + bw / 2,
            zCenter - bd / 2,
            zCenter + bd / 2,
            -60,
            -60 + barH,
            color,
            proj
          );
          const cPt = proj({ x: xCenter, y: -60 + barH / 2, z: zCenter });
          allBars.push({ faces, depth: cPt.depth });
          hits.push({
            cx: cPt.sx,
            cy: cPt.sy,
            r: 14 * scaleBase,
            depth: cPt.depth,
            tip: {
              title: `Câu ${idx + 1}/36`,
              lines: [
                it.fullLabel,
                `Chọn A: ${it.vals[0]} · B: ${it.vals[1]} · C: ${it.vals[2]}`,
                `Trả lời đúng: ${correct} (${it.pct}%)`,
              ],
              accent: color,
            },
          });
        });
      }

      allBars.sort((a, b) => b.depth - a.depth);
      for (const bar of allBars) {
        bar.faces.sort((a, b) => b.depth - a.depth);
        for (const f of bar.faces) {
          drawQuad(ctx, f.pts, f.fill, f.stroke);
        }
      }

      // Draw crisp floor labels for groups
      if (barScope === 'groups') {
        ctx.font = '600 11px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = labelColor;
        const cellX = spanX / cols;
        items.forEach((it, ci) => {
          const p = proj({ x: -spanX / 2 + (ci + 0.5) * cellX, y: -60, z: spanZ / 2 + 28 });
          ctx.fillText(it.label, p.sx, p.sy);
        });
        ctx.font = '500 10.5px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.fillStyle = mutedColor;
        const cellZ = spanZ / rows;
        seriesLabels.forEach((lbl, ri) => {
          const p = proj({ x: spanX / 2 + 34, y: -60, z: -spanZ / 2 + (ri + 0.5) * cellZ });
          ctx.fillText(lbl, p.sx, p.sy);
        });
      } else {
        ctx.font = '500 11px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.fillStyle = mutedColor;
        ctx.textAlign = 'center';
        ctx.fillText('Ma trận 3D 36 câu hỏi (6 × 6) · Màu theo tỷ lệ trả lời đúng', cx, h - 16);
      }
    }

    // -------- MODE 2: 4D SCATTER CUBE (Học tập × Nhận thức × Tuyên truyền × Thời gian/Xếp loại) --------
    else if (mode === 'scatter4d') {
      const size = 210;
      const half = size / 2;
      const baseY = -68;

      // Back cube wireframe
      const c = (x: number, y: number, z: number) => proj({ x, y, z });
      const drawEdge = (a: Projected, b: Projected, col = gridStroke, lw = 1) => {
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
      };

      // Floor plane
      drawQuad(
        ctx,
        [c(-half, baseY, -half), c(half, baseY, -half), c(half, baseY, half), c(-half, baseY, half)],
        darkStage ? 'rgba(255,255,255,0.03)' : 'rgba(143,21,25,0.03)',
        gridStroke
      );

      // Floor grid
      for (let i = 1; i < 4; i++) {
        const t = -half + (size * i) / 4;
        drawEdge(c(t, baseY, -half), c(t, baseY, half));
        drawEdge(c(-half, baseY, t), c(half, baseY, t));
      }

      // 3 Principal Axes
      drawEdge(c(-half, baseY, -half), c(half + 18, baseY, -half), '#8F1519', 1.8);
      drawEdge(c(-half, baseY, -half), c(-half, baseY + size + 14, -half), '#1D4ED8', 1.8);
      drawEdge(c(-half, baseY, -half), c(-half, baseY, half + 18), '#166534', 1.8);

      ctx.font = '600 11px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = darkStage ? '#FCA5A5' : '#8F1519';
      const axX = c(half + 42, baseY, -half);
      ctx.fillText('Học tập (/50)', axX.sx, axX.sy);

      ctx.fillStyle = darkStage ? '#93C5FD' : '#1D4ED8';
      const axY = c(-half, baseY + size + 26, -half);
      ctx.fillText('Nhận thức (/40)', axY.sx, axY.sy);

      ctx.fillStyle = darkStage ? '#86EFAC' : '#166534';
      const axZ = c(-half, baseY, half + 38);
      ctx.fillText('Tuyên truyền (/10)', axZ.sx, axZ.sy);

      // Plot each submission node
      const nodes = activeSubs
        .filter((s) => !s.isExempt)
        .map((s, idx) => {
          const study = s.isGraded ? s.scoreStudy : 0;
          const aware = s.isGraded ? s.scoreAwareness : Math.round((s.correctCount / TOTAL_QUESTIONS) * 40);
          const prop = s.isGraded ? s.scorePropaganda : 0;
          const px = -half + (study / 50) * size;
          const py = baseY + (aware / 40) * size;
          const pz = -half + (prop / 10) * size;
          const pt3 = proj({ x: px, y: py, z: pz });
          const foot = proj({ x: px, y: baseY, z: pz });
          const color =
            s.status === 'returned'
              ? '#D97706'
              : !s.isGraded
                ? '#64748B'
                : s.classification === 'tot'
                  ? '#166534'
                  : s.classification === 'dat'
                    ? '#1D4ED8'
                    : '#B91C1C';
          const radius = (s.isGraded ? 6 + (s.totalScore / 100) * 6 : 6) * scaleBase;
          return { s, idx, pt3, foot, color, radius, study, aware, prop };
        })
        .sort((a, b) => b.pt3.depth - a.pt3.depth);

      for (const n of nodes) {
        // Drop line to base plane for true 3D depth cue
        ctx.beginPath();
        ctx.setLineDash([3, 3]);
        ctx.moveTo(n.foot.sx, n.foot.sy);
        ctx.lineTo(n.pt3.sx, n.pt3.sy);
        ctx.strokeStyle = shadeHex(n.color, 1, 0.32);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);

        // Floor shadow dot
        ctx.beginPath();
        ctx.ellipse(n.foot.sx, n.foot.sy, n.radius * 0.55, n.radius * 0.32, 0, 0, Math.PI * 2);
        ctx.fillStyle = shadeHex(n.color, 0.8, 0.28);
        ctx.fill();

        // 3D glossy node sphere
        const grad = ctx.createRadialGradient(
          n.pt3.sx - n.radius * 0.32,
          n.pt3.sy - n.radius * 0.32,
          n.radius * 0.12,
          n.pt3.sx,
          n.pt3.sy,
          n.radius
        );
        grad.addColorStop(0, shadeHex(n.color, 1.55, 1));
        grad.addColorStop(0.65, n.color);
        grad.addColorStop(1, shadeHex(n.color, 0.55, 1));

        ctx.beginPath();
        ctx.arc(n.pt3.sx, n.pt3.sy, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = darkStage ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1;
        ctx.stroke();

        hits.push({
          cx: n.pt3.sx,
          cy: n.pt3.sy,
          r: Math.max(12, n.radius + 4),
          depth: n.pt3.depth,
          tip: {
            title: n.s.fullName.toLocaleUpperCase('vi-VN'),
            lines: [
              `${n.s.partyCell} · Thứ tự nộp #${n.idx + 1}`,
              `HT: ${n.s.isGraded ? n.study : '—'}/50 · NT: ${n.s.isGraded ? n.aware : `${n.aware}*`}/40 · TT: ${n.s.isGraded ? n.prop : '—'}/10`,
              n.s.isGraded
                ? `Tổng: ${n.s.totalScore}/100 (${getClassificationLabel(n.s.classification)})`
                : `Chưa chấm (${n.s.correctCount}/36 câu đúng)`,
            ],
            accent: n.color,
          },
        });
      }
    }

    // -------- MODE 3: 3D EXTRUDED DONUT --------
    else if (mode === 'donut3d') {
      const pending = activeSubs.filter((s) => !s.isExempt && !s.isGraded && s.status !== 'returned').length;
      const exempt = activeSubs.filter((s) => s.isExempt).length;
      const segments = [
        { label: 'Tốt (80–100 điểm)', value: report.ratedGood, color: '#166534' },
        { label: 'Đạt yêu cầu (70–<80)', value: report.ratedPass, color: '#1D4ED8' },
        { label: 'Chưa đạt (<70)', value: report.ratedFail, color: '#B91C1C' },
        { label: 'Trả lại bổ sung', value: report.returnedCount, color: '#D97706' },
        { label: 'Chờ chấm điểm', value: pending, color: '#64748B' },
        { label: 'Miễn đánh giá', value: exempt, color: '#A8A29E' },
      ].filter((x) => x.value > 0);

      const total = segments.reduce((s, x) => s + x.value, 0) || 1;
      const outerR = 135 * scaleBase;
      const innerR = 72 * scaleBase;
      const squashY = Math.max(0.32, Math.min(0.75, Math.sin(Math.abs(pitch)) + 0.14));
      const thickness = 38 * scaleBase;
      const centerX = w * 0.43;
      const centerY = h * 0.48;

      let startA = yaw;
      const segArcs = segments.map((seg) => {
        const angle = (seg.value / total) * Math.PI * 2;
        const mid = startA + angle / 2;
        const item = { ...seg, startA, endA: startA + angle, mid };
        startA += angle;
        return item;
      });

      // Draw extruded vertical wall slices back-to-front
      const stepsPerSeg = 40;
      const slices: Array<{ a0: number; a1: number; seg: (typeof segArcs)[number]; depth: number }> = [];
      for (const seg of segArcs) {
        const count = Math.max(6, Math.round(((seg.endA - seg.startA) / (Math.PI * 2)) * stepsPerSeg * 3));
        const dA = (seg.endA - seg.startA) / count;
        for (let i = 0; i < count; i++) {
          const a0 = seg.startA + i * dA;
          const a1 = a0 + dA;
          const mid = (a0 + a1) / 2;
          slices.push({ a0, a1, seg, depth: Math.sin(mid) });
        }
      }
      slices.sort((a, b) => a.depth - b.depth);

      // Outer extruded sides
      for (const sl of slices) {
        const x0 = centerX + Math.cos(sl.a0) * outerR;
        const y0 = centerY + Math.sin(sl.a0) * outerR * squashY;
        const x1 = centerX + Math.cos(sl.a1) * outerR;
        const y1 = centerY + Math.sin(sl.a1) * outerR * squashY;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1, y1 + thickness);
        ctx.lineTo(x0, y0 + thickness);
        ctx.closePath();
        ctx.fillStyle = shadeHex(sl.seg.color, 0.72);
        ctx.fill();
      }

      // Top ring faces
      for (const seg of segArcs) {
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, outerR, outerR * squashY, 0, seg.startA, seg.endA);
        ctx.ellipse(centerX, centerY, innerR, innerR * squashY, 0, seg.endA, seg.startA, true);
        ctx.closePath();
        ctx.fillStyle = seg.color;
        ctx.fill();
        ctx.strokeStyle = darkStage ? '#1F1A1A' : '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        const hx = centerX + Math.cos(seg.mid) * ((outerR + innerR) / 2);
        const hy = centerY + Math.sin(seg.mid) * ((outerR + innerR) / 2) * squashY;
        hits.push({
          cx: hx,
          cy: hy,
          r: 28 * scaleBase,
          depth: -Math.sin(seg.mid),
          tip: {
            title: seg.label,
            lines: [
              `Số lượng: ${seg.value} đồng chí`,
              `Tỷ trọng: ${((seg.value / total) * 100).toFixed(1)}%`,
            ],
            accent: seg.color,
          },
        });
      }

      // Center KPI label inside ring
      ctx.fillStyle = labelColor;
      ctx.textAlign = 'center';
      ctx.font = '700 22px "IBM Plex Mono", monospace';
      ctx.fillText(String(activeSubs.length), centerX, centerY + 4);
      ctx.fillStyle = mutedColor;
      ctx.font = '500 11px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText('tổng số phiếu', centerX, centerY + 20);

      // Clean legend on the right
      const lx = Math.min(w - 205, centerX + outerR + 36);
      let ly = h * 0.25;
      ctx.textAlign = 'left';
      for (const seg of segArcs) {
        ctx.fillStyle = seg.color;
        ctx.fillRect(lx, ly - 9, 11, 11);
        ctx.fillStyle = labelColor;
        ctx.font = '600 11.5px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.fillText(seg.label, lx + 18, ly);
        ctx.fillStyle = mutedColor;
        ctx.font = '500 11px "IBM Plex Mono", monospace';
        ctx.fillText(`${seg.value} (${((seg.value / total) * 100).toFixed(1)}%)`, lx + 18, ly + 15);
        ly += 40;
      }
    }

    // -------- MODE 4: 3D BRANCH COMPARISON --------
    else if (mode === 'branch3d') {
      const cols = Math.max(1, branchComparisons.length);
      const metrics = [
        { key: 'avgQuizPct' as const, label: 'Đúng TN (%)', color: '#8F1519' },
        { key: 'avgScore' as const, label: 'Điểm TB (/100)', color: '#1D4ED8' },
        { key: 'goodPct' as const, label: 'Tỷ lệ Tốt (%)', color: '#166534' },
      ];
      const spanX = Math.min(340, cols * 115);
      const spanZ = 165;
      const maxH = 195;

      drawQuad(
        ctx,
        [
          proj({ x: -spanX / 2 - 26, y: -62, z: -spanZ / 2 - 22 }),
          proj({ x: spanX / 2 + 26, y: -62, z: -spanZ / 2 - 22 }),
          proj({ x: spanX / 2 + 26, y: -62, z: spanZ / 2 + 22 }),
          proj({ x: -spanX / 2 - 26, y: -62, z: spanZ / 2 + 22 }),
        ],
        darkStage ? 'rgba(255,255,255,0.03)' : 'rgba(143,21,25,0.035)',
        gridStroke
      );

      const cellX = spanX / cols;
      const cellZ = spanZ / metrics.length;
      const bw = Math.min(36, cellX * 0.45);
      const bd = cellZ * 0.45;
      const allBars: { faces: BoxFace[]; depth: number }[] = [];

      branchComparisons.forEach((b, ci) => {
        const xc = -spanX / 2 + (ci + 0.5) * cellX;
        metrics.forEach((m, ri) => {
          const zc = -spanZ / 2 + (ri + 0.5) * cellZ;
          const val = b[m.key];
          const bh = Math.max(5, (val / 100) * maxH);
          const faces = build3DBoxFaces(
            xc - bw / 2,
            xc + bw / 2,
            zc - bd / 2,
            zc + bd / 2,
            -62,
            -62 + bh,
            m.color,
            proj
          );
          const cPt = proj({ x: xc, y: -62 + bh / 2, z: zc });
          allBars.push({ faces, depth: cPt.depth });
          hits.push({
            cx: cPt.sx,
            cy: cPt.sy,
            r: 22 * scaleBase,
            depth: cPt.depth,
            tip: {
              title: `${b.name} · ${m.label}`,
              lines: [
                `Số phiếu: ${b.count}`,
                `Giá trị: ${val}${m.key === 'avgScore' ? '/100' : '%'}`,
              ],
              accent: m.color,
            },
          });
        });

        const lblPt = proj({ x: xc, y: -62, z: spanZ / 2 + 28 });
        ctx.font = '600 11px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = labelColor;
        ctx.fillText(b.name, lblPt.sx, lblPt.sy);
      });

      allBars.sort((a, b) => b.depth - a.depth);
      for (const bar of allBars) {
        bar.faces.sort((a, b) => b.depth - a.depth);
        for (const f of bar.faces) drawQuad(ctx, f.pts, f.fill, f.stroke);
      }

      metrics.forEach((m, ri) => {
        const p = proj({ x: spanX / 2 + 44, y: -62, z: -spanZ / 2 + (ri + 0.5) * cellZ });
        ctx.font = '500 10.5px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = m.color;
        ctx.fillText(m.label, p.sx - 12, p.sy);
      });
    }

    hitsRef.current = hits;
  }, [activeSubs, barScope, branchComparisons, canvasSize, darkStage, mode, pitch, report, yaw, zoom]);

  useEffect(() => {
    drawScene();
  }, [drawScene]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, lx: e.clientX, ly: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.lx;
      const dy = e.clientY - dragRef.current.ly;
      dragRef.current.lx = e.clientX;
      dragRef.current.ly = e.clientY;
      setYaw((prev) => prev + dx * 0.0085);
      setPitch((prev) => Math.max(0.18, Math.min(1.22, prev + dy * 0.007)));
      setHoverTip(null);
      return;
    }

    // Hover hit test (closest front-most node/bar)
    let best: BarHit | null = null;
    let bestDist = Infinity;
    for (const h of hitsRef.current) {
      const d = Math.hypot(mx - h.cx, my - h.cy);
      if (d <= h.r && d < bestDist) {
        best = h;
        bestDist = d;
      }
    }
    if (best) {
      setHoverTip({
        x: Math.min(rect.width - 240, Math.max(12, mx + 14)),
        y: Math.max(12, Math.min(rect.height - 96, my - 12)),
        ...best.tip,
      });
    } else {
      setHoverTip(null);
    }
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const resetCamera = () => {
    setYaw(-0.62);
    setPitch(0.46);
    setZoom(1);
  };

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="bg-white border border-[#E5E0D8] rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'bars3d', label: 'Cột 3D Trắc nghiệm', icon: Box },
              { id: 'scatter4d', label: 'Không gian 4D Điểm số', icon: Layers },
              { id: 'donut3d', label: 'Vòng nổi 3D Xếp loại', icon: PieChart },
              { id: 'branch3d', label: 'So sánh 3D Chi bộ', icon: Box },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id);
                  setHoverTip(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#8F1519] text-white'
                    : 'bg-[#F5F2ED] text-[#44403C] hover:bg-[#EAE5DC]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'bars3d' && (
            <div className="flex items-center gap-1 bg-[#F5F2ED] p-0.5 rounded-md">
              <button
                type="button"
                onClick={() => setBarScope('groups')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  barScope === 'groups' ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                }`}
              >
                5 Nhóm
              </button>
              <button
                type="button"
                onClick={() => setBarScope('questions')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  barScope === 'questions' ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                }`}
              >
                36 Câu
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.12).toFixed(2))))}
            title="Thu nhỏ"
            className="p-1.5 border border-[#D6D0C6] rounded-md text-[#44403C] hover:bg-[#F5F2ED] cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.12).toFixed(2))))}
            title="Phóng to"
            className="p-1.5 border border-[#D6D0C6] rounded-md text-[#44403C] hover:bg-[#F5F2ED] cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={resetCamera}
            title="Đặt lại góc nhìn"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#D6D0C6] rounded-md text-[#44403C] hover:bg-[#F5F2ED] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Góc chuẩn</span>
          </button>
          <button
            type="button"
            onClick={() => setDarkStage((d) => !d)}
            className="px-2.5 py-1.5 text-xs border border-[#D6D0C6] rounded-md text-[#44403C] hover:bg-[#F5F2ED] cursor-pointer"
          >
            {darkStage ? 'Nền sáng' : 'Nền tối'}
          </button>
        </div>
      </div>

      {/* Interactive 3D / 4D Canvas */}
      <div
        ref={wrapRef}
        className={`relative border rounded-lg overflow-hidden select-none ${
          darkStage ? 'border-[#3A2829] bg-[#181414]' : 'border-[#E5E0D8] bg-white'
        }`}
      >
        <canvas
          ref={canvasRef}
          style={{ width: canvasSize.w, height: canvasSize.h, touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            dragRef.current.active = false;
            setHoverTip(null);
          }}
          className="block cursor-grab active:cursor-grabbing"
        />

        {/* Subtle interactive instruction */}
        <div
          className={`pointer-events-none absolute top-3 left-3 text-[11px] font-medium ${
            darkStage ? 'text-[#E5D7CE]/80' : 'text-[#78716C]'
          }`}
        >
          Kéo chuột để xoay 3D · Di chuột lên khối để xem chi tiết
        </div>

        {/* Dynamic hover tooltip */}
        {hoverTip && (
          <div
            style={{ left: hoverTip.x, top: hoverTip.y }}
            className="pointer-events-none absolute z-10 w-[228px] bg-[#1C1917]/95 text-white rounded-md px-3 py-2.5 shadow-lg border border-[#D4AF37]/40 text-xs space-y-1"
          >
            <div className="font-bold text-[#FDE047] truncate">{hoverTip.title}</div>
            {hoverTip.lines.map((line, idx) => (
              <div key={idx} className="text-[#F5EFE6]/90 leading-snug">
                {line}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4th Dimension: Chronological Time-Slice Scrubber */}
      <div className="bg-white border border-[#E5E0D8] rounded-lg px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={orderedSubmissions.length === 0}
            onClick={() => {
              if (sliceCount >= orderedSubmissions.length && !playing) {
                setSliceCount(1);
              }
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? 'Tạm dừng' : 'Phát diễn biến 4D'}</span>
          </button>
          <button
            type="button"
            disabled={orderedSubmissions.length === 0}
            onClick={() => {
              setPlaying(false);
              setSliceCount(orderedSubmissions.length);
            }}
            className="px-2.5 py-1.5 text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            Hiện tất cả
          </button>
        </div>

        <div className="flex-1 flex items-center gap-3 min-w-0">
          <span className="text-xs text-[#57534E] whitespace-nowrap">Chiều thời gian nộp:</span>
          <input
            type="range"
            min={orderedSubmissions.length === 0 ? 0 : 1}
            max={orderedSubmissions.length || 1}
            value={orderedSubmissions.length === 0 ? 0 : Math.min(sliceCount, orderedSubmissions.length)}
            disabled={orderedSubmissions.length === 0}
            onChange={(e) => {
              setPlaying(false);
              setSliceCount(Number(e.target.value));
            }}
            className="flex-1 accent-[#8F1519] cursor-pointer"
          />
          <span className="font-mono tabular-nums text-xs font-semibold text-[#8F1519] whitespace-nowrap">
            {activeSubs.length}/{orderedSubmissions.length} phiếu
          </span>
        </div>
      </div>

      {/* Camera preset strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
        <div className="flex flex-wrap items-center gap-3">
          <span>Góc nhìn nhanh:</span>
          <button
            type="button"
            onClick={() => {
              setYaw(-0.62);
              setPitch(0.46);
            }}
            className="underline hover:text-[#8F1519] cursor-pointer"
          >
            Phối cảnh chéo
          </button>
          <button
            type="button"
            onClick={() => {
              setYaw(0);
              setPitch(0.2);
            }}
            className="underline hover:text-[#8F1519] cursor-pointer"
          >
            Chính diện
          </button>
          <button
            type="button"
            onClick={() => {
              setYaw(-0.55);
              setPitch(1.1);
            }}
            className="underline hover:text-[#8F1519] cursor-pointer"
          >
            Từ trên cao
          </button>
        </div>
        <div className="tabular-nums">
          Dữ liệu đang hiển thị: <strong>{report.totalQuizResponses}</strong> lượt trả lời · Tỷ lệ đúng:{' '}
          <strong className="text-[#8F1519]">{report.overallQuizPercent.toFixed(1)}%</strong>
        </div>
      </div>
    </div>
  );
}
