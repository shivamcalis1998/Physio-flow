"use client";

/**
 * 2D anatomical body chart (front / back) with clickable regions.
 *
 * Used in two places:
 *  - the Anatomy Explorer, as the graceful fallback when the 3D model / WebGL
 *    is unavailable;
 *  - the Patient Body Map, as the primary pain-charting surface.
 *
 * Regions map to the BodyRegion ids in `lib/anatomy/types`. Left/right limbs
 * share a region but carry a distinct `side`. Positions are reported
 * normalised (0..1) so a saved map redraws exactly.
 */

import { cn } from "@/lib/utils";
import type { BodyRegion } from "@/lib/anatomy/types";
import type { BodyView, BodySide } from "@/lib/supabase/database.types";

const VB_W = 220;
const VB_H = 520;

type Shape =
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number }
  | { kind: "rect"; x: number; y: number; w: number; h: number; r?: number }
  | { kind: "path"; d: string };

interface Part {
  region: BodyRegion;
  label: string;
  anchor: [number, number];
  shape: Shape;
}

/* Central parts (drawn once, side = 'central'). Smooth, anatomical outline. */
const FRONT_CENTRAL: Part[] = [
  { region: "head", label: "Head", anchor: [110, 44], shape: { kind: "ellipse", cx: 110, cy: 44, rx: 23, ry: 27 } },
  { region: "neck", label: "Neck", anchor: [110, 76], shape: { kind: "rect", x: 100, y: 64, w: 20, h: 18, r: 9 } },
  { region: "chest", label: "Chest / trunk", anchor: [110, 168], shape: { kind: "path", d: "M74 92 C74 86 80 83 88 85 L132 85 C140 83 146 86 146 92 L148 150 C149 196 140 234 126 244 L94 244 C80 234 71 196 72 150 Z" } },
  { region: "pelvis", label: "Pelvis", anchor: [110, 270], shape: { kind: "path", d: "M84 244 L136 244 L132 288 C131 296 125 300 118 300 L102 300 C95 300 89 296 88 288 Z" } },
];

const BACK_CENTRAL: Part[] = [
  { region: "head", label: "Head", anchor: [110, 44], shape: { kind: "ellipse", cx: 110, cy: 44, rx: 23, ry: 27 } },
  { region: "neck", label: "Neck", anchor: [110, 76], shape: { kind: "rect", x: 100, y: 64, w: 20, h: 18, r: 9 } },
  { region: "upper-back", label: "Upper back", anchor: [110, 122], shape: { kind: "path", d: "M74 92 C74 86 80 83 88 85 L132 85 C140 83 146 86 146 92 L147 162 L73 162 Z" } },
  { region: "lower-back", label: "Lower back", anchor: [110, 205], shape: { kind: "path", d: "M73 162 L147 162 C148 200 140 234 126 244 L94 244 C80 234 72 200 73 162 Z" } },
  { region: "pelvis", label: "Glutes / pelvis", anchor: [110, 270], shape: { kind: "path", d: "M84 244 L136 244 L132 288 C131 296 125 300 118 300 L102 300 C95 300 89 296 88 288 Z" } },
];

/* Side parts (drawn as-is for LEFT, mirrored for RIGHT). Capsule limbs. */
const FRONT_SIDE: Part[] = [
  { region: "shoulder", label: "Shoulder", anchor: [68, 98], shape: { kind: "ellipse", cx: 68, cy: 98, rx: 16, ry: 13 } },
  { region: "upper-arm", label: "Upper arm", anchor: [56, 134], shape: { kind: "rect", x: 48, y: 102, w: 17, h: 64, r: 8.5 } },
  { region: "elbow", label: "Elbow", anchor: [55, 170], shape: { kind: "ellipse", cx: 55, cy: 170, rx: 9, ry: 9 } },
  { region: "forearm", label: "Forearm", anchor: [51, 204], shape: { kind: "rect", x: 44, y: 176, w: 15, h: 56, r: 7.5 } },
  { region: "wrist", label: "Wrist", anchor: [50, 236], shape: { kind: "ellipse", cx: 50, cy: 236, rx: 7, ry: 7 } },
  { region: "hand", label: "Hand", anchor: [48, 256], shape: { kind: "ellipse", cx: 48, cy: 256, rx: 10, ry: 13 } },
  { region: "thigh", label: "Thigh", anchor: [95, 332], shape: { kind: "rect", x: 84, y: 292, w: 22, h: 80, r: 11 } },
  { region: "knee", label: "Knee", anchor: [95, 384], shape: { kind: "ellipse", cx: 95, cy: 384, rx: 13, ry: 12 } },
  { region: "leg", label: "Lower leg", anchor: [94, 430], shape: { kind: "rect", x: 85, y: 398, w: 18, h: 64, r: 9 } },
  { region: "ankle", label: "Ankle", anchor: [92, 470], shape: { kind: "ellipse", cx: 92, cy: 470, rx: 8, ry: 8 } },
  { region: "foot", label: "Foot", anchor: [90, 492], shape: { kind: "ellipse", cx: 90, cy: 492, rx: 12, ry: 9 } },
];

const BACK_SIDE: Part[] = FRONT_SIDE.map((p) =>
  p.region === "knee"
    ? { ...p, label: "Back of knee" }
    : p.region === "leg"
    ? { ...p, label: "Calf" }
    : p
);

function ShapeEl({
  shape,
  className,
  onClick,
  style,
  children,
}: {
  shape: Shape;
  className?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  const common = { className, onClick, style };
  if (shape.kind === "ellipse")
    return (
      <ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...common}>
        {children}
      </ellipse>
    );
  if (shape.kind === "rect")
    return (
      <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} {...common}>
        {children}
      </rect>
    );
  return (
    <path d={shape.d} {...common}>
      {children}
    </path>
  );
}

export interface BodyMark {
  region: BodyRegion;
  side: BodySide;
  view: BodyView;
  pos_x: number;
  pos_y: number;
  painScore?: number | null;
}

function severityColor(score?: number | null): string {
  if (score == null) return "hsl(var(--info))";
  if (score >= 7) return "hsl(var(--destructive))";
  if (score >= 4) return "hsl(var(--warning))";
  return "hsl(var(--success))";
}

export interface BodySilhouetteProps {
  view: BodyView;
  /** Highlight these regions (e.g. the selected structure's region). */
  highlightRegion?: BodyRegion | null;
  highlightSide?: BodySide | null;
  /** Highlight several regions at once (e.g. a patient's affected areas). */
  highlightRegions?: BodyRegion[];
  /** Saved/placed marks to overlay. */
  marks?: BodyMark[];
  /** When set, the chart is interactive and clicks call onPick. */
  interactive?: boolean;
  onPick?: (p: { region: BodyRegion; side: BodySide; pos_x: number; pos_y: number; label: string }) => void;
  className?: string;
}

export function BodySilhouette({
  view,
  highlightRegion,
  highlightSide,
  highlightRegions,
  marks = [],
  interactive = false,
  onPick,
  className,
}: BodySilhouetteProps) {
  const central = view === "front" ? FRONT_CENTRAL : BACK_CENTRAL;
  const side = view === "front" ? FRONT_SIDE : BACK_SIDE;
  const multi = highlightRegions && highlightRegions.length ? new Set(highlightRegions) : null;

  const isHot = (region: BodyRegion, s: BodySide) =>
    (multi?.has(region) ?? false) ||
    (highlightRegion === region &&
      (!highlightSide || highlightSide === "central" || highlightSide === s));

  const partClass = (region: BodyRegion, s: BodySide) =>
    cn(
      "transition-colors duration-200",
      isHot(region, s)
        ? "fill-[hsl(var(--info)/0.9)]"
        : "fill-transparent hover:fill-[hsl(var(--info)/0.18)]",
      interactive && "cursor-pointer"
    );

  const handlePick = (part: Part, s: BodySide, ax: number, ay: number) => {
    if (!interactive || !onPick) return;
    onPick({ region: part.region, side: s, pos_x: ax / VB_W, pos_y: ay / VB_H, label: part.label });
  };

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className={cn("h-full w-full select-none", className)}
      role="img"
      aria-label={`${view} body chart`}
    >
      <defs>
        <linearGradient id={`bf-${view}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="hsl(var(--muted))" />
          <stop offset="1" stopColor="hsl(var(--secondary))" />
        </linearGradient>
      </defs>

      {/* smooth body fill (no seams) */}
      <g fill={`url(#bf-${view})`}>
        {central.map((p, i) => (
          <ShapeEl key={`b-c-${i}`} shape={p.shape} />
        ))}
        {side.map((p, i) => (
          <ShapeEl key={`b-l-${i}`} shape={p.shape} />
        ))}
        <g transform={`translate(${VB_W},0) scale(-1,1)`}>
          {side.map((p, i) => (
            <ShapeEl key={`b-r-${i}`} shape={p.shape} />
          ))}
        </g>
      </g>

      {/* interactive / highlightable regions (transparent until hover/selected) */}
      <g>
        {central.map((p, i) => (
          <ShapeEl
            key={`c-${i}`}
            shape={p.shape}
            className={partClass(p.region, "central")}
            onClick={() => handlePick(p, "central", p.anchor[0], p.anchor[1])}
          >
            <title>{p.label}</title>
          </ShapeEl>
        ))}
        {side.map((p, i) => (
          <ShapeEl
            key={`l-${i}`}
            shape={p.shape}
            className={partClass(p.region, "left")}
            onClick={() => handlePick(p, "left", p.anchor[0], p.anchor[1])}
          >
            <title>{`${p.label} (L)`}</title>
          </ShapeEl>
        ))}
        <g transform={`translate(${VB_W},0) scale(-1,1)`}>
          {side.map((p, i) => (
            <ShapeEl
              key={`r-${i}`}
              shape={p.shape}
              className={partClass(p.region, "right")}
              onClick={() => handlePick(p, "right", VB_W - p.anchor[0], p.anchor[1])}
            >
              <title>{`${p.label} (R)`}</title>
            </ShapeEl>
          ))}
        </g>
      </g>

      {/* overlaid marks */}
      {marks
        .filter((m) => m.view === view)
        .map((m, i) => (
          <g key={`m-${i}`} className="pointer-events-none">
            <circle
              cx={m.pos_x * VB_W}
              cy={m.pos_y * VB_H}
              r={9}
              fill={severityColor(m.painScore)}
              opacity={0.28}
            />
            <circle
              cx={m.pos_x * VB_W}
              cy={m.pos_y * VB_H}
              r={4.5}
              fill={severityColor(m.painScore)}
              stroke="hsl(var(--background))"
              strokeWidth={1.5}
            />
          </g>
        ))}
    </svg>
  );
}
