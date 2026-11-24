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

/* Central parts (drawn once, side = 'central'). */
const FRONT_CENTRAL: Part[] = [
  { region: "head", label: "Head", anchor: [110, 44], shape: { kind: "ellipse", cx: 110, cy: 44, rx: 24, ry: 28 } },
  { region: "neck", label: "Neck", anchor: [110, 78], shape: { kind: "rect", x: 99, y: 68, w: 22, h: 20, r: 6 } },
  { region: "chest", label: "Chest / trunk", anchor: [110, 170], shape: { kind: "path", d: "M72 90 L148 90 L150 150 Q150 215 138 244 L82 244 Q70 215 70 150 Z" } },
  { region: "pelvis", label: "Pelvis", anchor: [110, 266], shape: { kind: "path", d: "M80 246 L140 246 L136 292 L84 292 Z" } },
];

const BACK_CENTRAL: Part[] = [
  { region: "head", label: "Head", anchor: [110, 44], shape: { kind: "ellipse", cx: 110, cy: 44, rx: 24, ry: 28 } },
  { region: "neck", label: "Neck", anchor: [110, 78], shape: { kind: "rect", x: 99, y: 68, w: 22, h: 20, r: 6 } },
  { region: "upper-back", label: "Upper back", anchor: [110, 140], shape: { kind: "path", d: "M72 90 L148 90 L150 150 L70 150 Z" } },
  { region: "lower-back", label: "Lower back", anchor: [110, 200], shape: { kind: "path", d: "M70 150 L150 150 Q150 215 138 244 L82 244 Q70 215 70 150 Z" } },
  { region: "pelvis", label: "Glutes / pelvis", anchor: [110, 270], shape: { kind: "path", d: "M80 246 L140 246 L136 294 L84 294 Z" } },
];

/* Side parts (drawn as-is for LEFT, mirrored for RIGHT). */
const FRONT_SIDE: Part[] = [
  { region: "shoulder", label: "Shoulder", anchor: [66, 96], shape: { kind: "ellipse", cx: 66, cy: 96, rx: 16, ry: 13 } },
  { region: "upper-arm", label: "Upper arm", anchor: [55, 140], shape: { kind: "path", d: "M50 100 L66 104 L60 170 L44 166 Z" } },
  { region: "elbow", label: "Elbow", anchor: [52, 176], shape: { kind: "ellipse", cx: 52, cy: 176, rx: 10, ry: 9 } },
  { region: "forearm", label: "Forearm", anchor: [47, 210], shape: { kind: "path", d: "M44 184 L60 182 L54 236 L39 232 Z" } },
  { region: "wrist", label: "Wrist", anchor: [47, 246], shape: { kind: "ellipse", cx: 47, cy: 246, rx: 8, ry: 7 } },
  { region: "hand", label: "Hand", anchor: [46, 266], shape: { kind: "ellipse", cx: 46, cy: 266, rx: 10, ry: 14 } },
  { region: "thigh", label: "Thigh", anchor: [95, 330], shape: { kind: "path", d: "M86 294 L108 294 L106 372 L82 368 Z" } },
  { region: "knee", label: "Knee", anchor: [95, 388], shape: { kind: "ellipse", cx: 95, cy: 388, rx: 14, ry: 13 } },
  { region: "leg", label: "Lower leg", anchor: [93, 430], shape: { kind: "path", d: "M85 400 L104 400 L100 464 L84 462 Z" } },
  { region: "ankle", label: "Ankle", anchor: [92, 474], shape: { kind: "ellipse", cx: 92, cy: 474, rx: 8, ry: 8 } },
  { region: "foot", label: "Foot", anchor: [90, 496], shape: { kind: "path", d: "M82 484 L102 484 L104 506 L78 506 Z" } },
];

const BACK_SIDE: Part[] = FRONT_SIDE.map((p) =>
  p.region === "elbow"
    ? { ...p, label: "Elbow" }
    : p.region === "knee"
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
  marks = [],
  interactive = false,
  onPick,
  className,
}: BodySilhouetteProps) {
  const central = view === "front" ? FRONT_CENTRAL : BACK_CENTRAL;
  const side = view === "front" ? FRONT_SIDE : BACK_SIDE;

  const isHot = (region: BodyRegion, s: BodySide) =>
    highlightRegion === region && (!highlightSide || highlightSide === "central" || highlightSide === s);

  const partClass = (region: BodyRegion, s: BodySide) =>
    cn(
      "transition-colors duration-200",
      isHot(region, s)
        ? "fill-[hsl(var(--primary))]"
        : "fill-[hsl(var(--muted))] hover:fill-[hsl(var(--accent))]",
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
      {/* soft base outline */}
      <g className="fill-[hsl(var(--secondary))]" opacity={0.5}>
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

      {/* interactive / highlightable regions */}
      <g stroke="hsl(var(--background))" strokeWidth={1}>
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
