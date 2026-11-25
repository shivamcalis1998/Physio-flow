"use client";

/**
 * 3D Anatomy viewer (react-three-fiber).
 *
 * Loads the segmented Z-Anatomy / BodyParts3D atlas as separate system GLBs
 * (skeleton + muscles), each mesh keeping its anatomical name, and maps every
 * mesh to a dataset structure. Supports orbit/zoom/pan (mouse + touch),
 * per-structure click + highlight, layer visibility, X-ray, isolate, named
 * camera views and reset.
 *
 * The GLBs are Draco-compressed; the decoder is self-hosted at /public/draco
 * (no external CDN). If a file is missing or WebGL is unavailable it renders
 * `fallback` (the 2D chart) — no 404, no crash.
 */

import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { resolveStructure, type ResolvedStructure } from "@/lib/anatomy/match";
import type { AnatomyLayer, CameraView } from "@/lib/anatomy/types";

type Registry = Map<string, THREE.Mesh[]>;

/** Self-hosted Draco decoder path (files copied from three/examples). */
const DRACO_PATH = "/draco/gltf/";

export interface AnatomyModelDef {
  url: string;
  layer: AnatomyLayer;
}

/** Default atlas: skeleton + muscles + joints (from nqwrc/3d-anatomy, CC BY-SA). */
export const DEFAULT_MODELS: AnatomyModelDef[] = [
  { url: process.env.NEXT_PUBLIC_ANATOMY_SKELETON_URL ?? "/anatomy/skeletal.glb", layer: "skeleton" },
  { url: process.env.NEXT_PUBLIC_ANATOMY_MUSCLES_URL ?? "/anatomy/muscular.glb", layer: "muscles" },
  { url: process.env.NEXT_PUBLIC_ANATOMY_JOINTS_URL ?? "/anatomy/joints.glb", layer: "joints" },
  // Full-body skin / surface. Drop public/anatomy/skin.glb to enable the
  // "Skin / surface" layer; it's HEAD-probed and skipped until present.
  { url: process.env.NEXT_PUBLIC_ANATOMY_SKIN_URL ?? "/anatomy/skin.glb", layer: "skin" },
];


// Per-layer highlight colours — distinct per structure type so muscle / bone /
// joint are tellable apart (and each contrasts with its own surface). These
// are also colour-vision-deficiency friendly (amber vs blue vs purple).
const LAYER_COLOR: Record<AnatomyLayer, THREE.Color> = {
  muscles: new THREE.Color("#f59e0b"), // amber — reads on red muscle
  skeleton: new THREE.Color("#1d4ed8"), // blue — reads on white bone
  joints: new THREE.Color("#9333ea"), // purple — ligaments/capsules
  skin: new THREE.Color("#1d4ed8"),
};
const HOVER = new THREE.Color("#38bdf8"); // light cyan — hover
// Bright white glow for the one SELECTED structure. A distinct, near-white
// emphasis pops out of any coloured region wash (amber/blue/purple) by
// brightness + desaturation — so it's unmistakable, and colour-blind safe.
// Colour for the one SELECTED structure, per layer. It must pop out of that
// layer's region wash: muscles glow RED (vs the amber region wash); bone/joint
// glow white (vs their blue/purple wash) — all distinct by hue + brightness.
const SELECT_COLOR: Record<AnatomyLayer, THREE.Color> = {
  muscles: new THREE.Color("#ff2d2d"), // red — pops off the amber muscle wash
  skeleton: new THREE.Color("#ff9500"), // orange — pops off the blue bone wash
  joints: new THREE.Color("#ff9500"), // orange — pops off the purple joint wash
  skin: new THREE.Color("#ff9500"),
};
const BLACK = new THREE.Color("#000000");

/**
 * Connective-tissue meshes in the muscular atlas (fascia, aponeuroses, etc.)
 * form a smooth outer "skin" that hides the muscle bellies. We hide them by
 * default so individual muscles show (écorché view); a toggle brings them back.
 */
const CONNECTIVE_WORDS = [
  "fascia", "aponeurosis", "retinaculum", "septum", "sheath", "bursa",
  "ligament", "membrane", "raphe", "trochlea", "capsule", "fat pad",
  "iliotibial", "tract", "arch", "annular", "tendon sheath", "galea",
];
function isConnective(name: string): boolean {
  const n = name.toLowerCase();
  return CONNECTIVE_WORDS.some((w) => n.includes(w));
}

interface SystemProps {
  def: AnatomyModelDef;
  registry: React.MutableRefObject<Registry>;
  layerVisible: boolean;
  showConnective: boolean;
  xray: boolean;
  isolateSet: Set<string> | null;
  isolateKey: string;
  /** True only when ONE structure is isolated — then its selection glow is off. */
  isolateSingle: boolean;
  selectedStructureId: string | null;
  highlightKey: string;
  highlightSet: Set<string>;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onLoaded: (url: string, layer: AnatomyLayer, structures: ResolvedStructure[], names: string[]) => void;
}

function setEmissive(mesh: THREE.Mesh, color: THREE.Color, intensity: number) {
  const mat = mesh.material as THREE.MeshStandardMaterial;
  if ("emissive" in mat) {
    mat.emissive = color;
    mat.emissiveIntensity = intensity;
  }
}

/** One anatomical system (one GLB). */
function SystemModel({
  def,
  registry,
  layerVisible,
  showConnective,
  xray,
  isolateSet,
  isolateKey,
  isolateSingle,
  selectedStructureId,
  highlightKey,
  highlightSet,
  onSelect,
  onHover,
  onLoaded,
}: SystemProps) {
  const { scene } = useGLTF(def.url, DRACO_PATH);
  const hlColor = LAYER_COLOR[def.layer] ?? LAYER_COLOR.skeleton;
  const selColor = SELECT_COLOR[def.layer] ?? SELECT_COLOR.skeleton;

  const { root, meshes } = useMemo(() => {
    const root = scene.clone(true);
    const meshes: { mesh: THREE.Mesh; structureId: string; connective: boolean }[] = [];
    const names: string[] = [];
    const byId = new Map<string, ResolvedStructure>();
    root.traverse((obj: THREE.Object3D) => {
      const mesh = obj as THREE.Mesh;
      if (!(mesh as THREE.Mesh).isMesh) return;
      // IMPORTANT: three.js sanitises mesh.name (strips the ".l"/".r" dots), so
      // use the ORIGINAL name kept in userData.name for correct side detection.
      const rawName =
        (mesh.userData?.name as string) || (mesh.parent?.userData?.name as string) || mesh.name;
      names.push(rawName);
      // Resolve EVERY mesh to a structure (curated or derived) so all parts
      // are selectable + focusable.
      const resolved = resolveStructure(rawName, def.layer);
      const structureId = resolved.id;
      const connective = def.layer === "muscles" && isConnective(rawName);
      const src = mesh.material as THREE.Material | THREE.Material[];
      const mat = (Array.isArray(src) ? src[0] : src).clone();
      mesh.material = mat;
      // Fascia/connective tissue is surface only — not individually selectable,
      // listed or focusable (keeps the list to real muscles/bones).
      mesh.userData.structureId = connective ? "" : structureId;
      meshes.push({ mesh, structureId: connective ? "" : structureId, connective });
      // Raycasting: NEVER hit connective (so taps pass through fascia to the
      // muscle underneath), and skip any mesh that's currently hidden (so a
      // hidden layer can't intercept clicks).
      if (connective) {
        mesh.raycast = () => {};
      } else {
        const orig = mesh.raycast.bind(mesh);
        mesh.raycast = function (rc: THREE.Raycaster, out: THREE.Intersection[]) {
          if (this.visible !== false) orig(rc, out);
        };
      }
      if (!connective) {
        const list = registry.current.get(structureId);
        if (list) list.push(mesh);
        else registry.current.set(structureId, [mesh]);
        if (!byId.has(structureId)) byId.set(structureId, resolved);
      }
    });
    onLoaded(def.url, def.layer, [...byId.values()], names);
    return { root, meshes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  // Heavy pass: runs ONLY when visibility/selection/xray change (never on hover).
  useEffect(() => {
    // While isolating, DON'T auto-wash the parts with the region/hover highlight
    // (no blue/green/amber tint) — show their natural anatomy colour. A click
    // still highlights the chosen structure (the one deliberate effect), and
    // clicking empty space removes it.
    const isolating = !!(isolateSet && isolateSet.size);
    for (const m of meshes) {
      const mat = m.mesh.material as THREE.MeshStandardMaterial;
      const selected = selectedStructureId != null && m.structureId === selectedStructureId;
      // Region wash is an AUTOMATIC highlight — suppress it while isolating.
      const inRegion = !isolating && m.structureId != null && highlightSet.has(m.structureId);

      let visible = layerVisible;
      // Hide the enveloping fascia/connective sheet by default — and ALWAYS in
      // X-ray, where that big translucent sheet is the main cause of the muddy,
      // flickering overlap.
      if (m.connective && (!showConnective || xray)) visible = false;
      // Isolate to a set of structures, still honouring the kind filter (so a
      // region can be isolated to just its muscles / bones / joints or a mix).
      if (isolating)
        visible = visible && !!m.structureId && isolateSet!.has(m.structureId);
      m.mesh.visible = visible;

      if (selected && !isolateSingle) {
        // Clicked structure glows its selection colour. This STILL shows when a
        // whole region is isolated (click effect on a part inside it). It's only
        // skipped when a SINGLE part is isolated — then it shows its natural
        // colour (no click effect), still selected (data panel shows), and hover
        // can briefly highlight it (hl stays "none").
        setEmissive(m.mesh, selColor, 2.2);
        m.mesh.userData.hl = "sel";
      } else if (inRegion) {
        setEmissive(m.mesh, hlColor, 0.4);
        m.mesh.userData.hl = "region";
      } else {
        setEmissive(m.mesh, BLACK, 0);
        m.mesh.userData.hl = "none";
      }

      if (xray) {
        // "Glass body": the skin is a faint HOLLOW SHELL and the muscles/bones
        // sit SOLID inside it. The shell doesn't write depth (so it never hides
        // the internals) and draws last so it washes faintly over them.
        if (def.layer === "skin") {
          mat.transparent = true;
          mat.opacity = 0.16;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide; // see the shell as a thin glass silhouette
          m.mesh.renderOrder = 4;
        } else {
          mat.transparent = false;
          mat.opacity = 1;
          mat.depthWrite = true;
          m.mesh.renderOrder = 0;
        }
      } else {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
        mat.side = THREE.FrontSide;
        m.mesh.renderOrder = 0;
      }
    }
  }, [meshes, layerVisible, showConnective, xray, isolateKey, isolateSingle, selectedStructureId, highlightKey, hlColor, def.layer]);

  return (
    <primitive
      object={root}
      onPointerDown={(e: any) => {
        if (e.button !== 0) return; // left-click / tap only; right-drag pans
        e.stopPropagation();
        const id = e.object?.userData?.structureId;
        if (id) onSelect(id); // ignore clicks on unmapped meshes (fascia, etc.)
      }}
      // Imperative hover: highlight just the mesh under the cursor, no React
      // re-render of the model (keeps interaction smooth).
      onPointerMove={(e: any) => {
        e.stopPropagation();
        const obj = e.object as THREE.Mesh;
        const id = obj?.userData?.structureId ?? null;
        // Hover-highlight the mesh under the cursor (works while isolating too),
        // as long as it isn't already selected/region-lit.
        if (id && obj.userData?.hl === "none") setEmissive(obj, HOVER, 0.65);
        onHover(id);
      }}
      onPointerOut={(e: any) => {
        const obj = e.object as THREE.Mesh;
        if (obj) {
          const hl = obj.userData?.hl;
          if (hl === "sel") setEmissive(obj, selColor, 2.2);
          else if (hl === "region") setEmissive(obj, hlColor, 0.4);
          else setEmissive(obj, BLACK, 0);
        }
        onHover(null);
      }}
    />
  );
}

const VIEW_DIR: Record<CameraView, [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
};

/**
 * Normalises the combined model to a unit size at the origin, then drives the
 * camera: named views, reset, and a smooth FLY-TO a chosen structure (framed
 * and zoomed). Transitions animate then hand control back to OrbitControls, so
 * the user can freely rotate / zoom afterwards.
 */
function Rig({
  controls,
  registry,
  view,
  resetToken,
  focusStructureId,
  focusToken,
  fitVisibleToken,
  children,
}: {
  controls: React.MutableRefObject<any>;
  registry: React.MutableRefObject<Registry>;
  view: CameraView;
  resetToken: number;
  focusStructureId: string | null;
  focusToken: number;
  fitVisibleToken: number;
  children: React.ReactNode;
}) {
  const group = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const ready = useRef(false);
  const viewRef = useRef(view);
  viewRef.current = view;

  // Animation targets.
  const posTarget = useRef(new THREE.Vector3(0, 0, 3.4));
  const lookTarget = useRef(new THREE.Vector3(0, 0, 0));
  const active = useRef(false);

  const applyView = (v: CameraView) => {
    const [x, y, z] = VIEW_DIR[v];
    posTarget.current.set(x * 3.4, y * 3.4, z * 3.4);
    lookTarget.current.set(0, 0, 0);
    active.current = true;
  };

  // Fly to + frame a single structure (by its registered meshes' bounds).
  const focusStructure = (id: string): boolean => {
    const g = group.current;
    const list = registry.current.get(id);
    if (!g || !ready.current || !list || list.length === 0) return false;
    g.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    for (const m of list) box.expandByObject(m);
    if (box.isEmpty()) return false;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const [dx, dy, dz] = VIEW_DIR[viewRef.current];
    const dist = sphere.radius * 3 + 0.2;
    posTarget.current.copy(sphere.center).add(new THREE.Vector3(dx * dist, dy * dist, dz * dist));
    lookTarget.current.copy(sphere.center);
    active.current = true;
    return true;
  };

  // Fly to + frame EVERYTHING currently visible (used after isolate/show-all, so
  // the camera zooms to and centres exactly what's on screen — not the whole body).
  const fitVisible = (): boolean => {
    const g = group.current;
    if (!g || !ready.current) return false;
    g.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    g.traverse((o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (!(m as THREE.Mesh).isMesh || m.visible === false) return;
      box.expandByObject(m);
    });
    if (box.isEmpty()) return false;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const [dx, dy, dz] = VIEW_DIR[viewRef.current];
    const dist = sphere.radius * 3 + 0.2;
    posTarget.current.copy(sphere.center).add(new THREE.Vector3(dx * dist, dy * dist, dz * dist));
    lookTarget.current.copy(sphere.center);
    active.current = true;
    return true;
  };

  useLayoutEffect(() => {
    const g = group.current;
    if (!g || ready.current) return;
    const box = new THREE.Box3().setFromObject(g);
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const s = 1.25 / (sphere.radius || 1);
    g.scale.setScalar(s);
    g.updateWorldMatrix(true, true);
    const c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
    g.position.sub(c);
    ready.current = true;
    applyView(view);
  });

  useEffect(() => {
    if (ready.current) applyView(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, resetToken]);

  useEffect(() => {
    if (!ready.current) return;
    if (focusStructureId) {
      if (!focusStructure(focusStructureId)) applyView(view);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusToken]);

  // After an isolate / show-all change, frame exactly what's now visible. The
  // child visibility effects run before this (child effects fire before parent),
  // so `fitVisible` sees the up-to-date visibility.
  useEffect(() => {
    if (!ready.current || fitVisibleToken === 0) return;
    if (!fitVisible()) applyView(viewRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitVisibleToken]);

  useFrame(() => {
    if (!active.current) return;
    camera.position.lerp(posTarget.current, 0.15);
    const c = controls.current;
    if (c) {
      c.target.lerp(lookTarget.current, 0.15);
      c.update();
    }
    // Finish ONLY when BOTH the camera position AND the look-target have arrived.
    // (The target often has further to travel; stopping on the camera alone left
    // it aimed above the part, dropping the framed content toward the bottom.)
    const camDone = camera.position.distanceTo(posTarget.current) < 0.01;
    const tgtDone = !c || c.target.distanceTo(lookTarget.current) < 0.01;
    if (camDone && tgtDone) {
      // Snap to the exact framing so the content ends perfectly centred.
      camera.position.copy(posTarget.current);
      if (c) {
        c.target.copy(lookTarget.current);
        // Momentarily disable damping for this update so OrbitControls ZEROES its
        // residual pan/rotate velocity — otherwise that leftover motion keeps
        // nudging the target afterwards and the centred part drifts back down.
        const damp = c.enableDamping;
        c.enableDamping = false;
        c.update();
        c.enableDamping = damp;
      }
      active.current = false;
    }
  });

  return <group ref={group}>{children}</group>;
}

/** Keeps OrbitControls damping smooth. */
function ControlsTick({ controls }: { controls: React.MutableRefObject<any> }) {
  useFrame(() => controls.current?.update());
  return null;
}

export interface AnnotationData {
  id: string;
  title: string;
  subtitle?: string | null;
  color?: string;
}

export interface ProjectedAnnotation extends AnnotationData {
  x: number; // structure screen x (px)
  y: number; // structure screen y (px)
}

export interface ProjectState {
  items: ProjectedAnnotation[];
  width: number;
  height: number;
}

/**
 * Projects each annotation's structure centre to 2D screen coordinates and
 * reports them (on camera change) so an HTML overlay can lay the labels out in
 * tidy left/right columns with leader lines — instead of boxes overlapping on
 * the body.
 */
function Projector({
  annotations,
  controls,
  resetToken,
  onProject,
}: {
  annotations: AnnotationData[];
  controls: React.MutableRefObject<any>;
  resetToken: number;
  onProject: (s: ProjectState) => void;
}) {
  const { camera, size, scene } = useThree();

  const project = useCallback(() => {
    if (annotations.length === 0) {
      onProject({ items: [], width: size.width, height: size.height });
      return;
    }
    // Build each structure's bounds from the LIVE scene (only mounted meshes),
    // so duplicate/stale clones (e.g. React StrictMode double-render) can't skew
    // the anchor position.
    const want = new Set(annotations.map((a) => a.id));
    const boxes = new Map<string, THREE.Box3>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!(m as THREE.Mesh).isMesh) return;
      const sid = m.userData?.structureId as string | undefined;
      if (!sid || !want.has(sid)) return;
      m.updateWorldMatrix(true, false);
      let b = boxes.get(sid);
      if (!b) {
        b = new THREE.Box3();
        boxes.set(sid, b);
      }
      b.expandByObject(m);
    });
    const items: ProjectedAnnotation[] = [];
    for (const a of annotations) {
      const b = boxes.get(a.id);
      if (!b || b.isEmpty()) continue;
      const v = b.getCenter(new THREE.Vector3()).project(camera);
      if (v.z > 1) continue; // behind camera
      items.push({
        ...a,
        x: (v.x * 0.5 + 0.5) * size.width,
        y: (-v.y * 0.5 + 0.5) * size.height,
      });
    }
    onProject({ items, width: size.width, height: size.height });
  }, [annotations, camera, size, scene, onProject]);

  useEffect(() => {
    project();
    // Re-project after the model/fit settles (async load) and on camera change.
    const timers = [setTimeout(project, 300), setTimeout(project, 900), setTimeout(project, 2000)];
    const c = controls.current;
    c?.addEventListener("change", project);
    return () => {
      timers.forEach(clearTimeout);
      c?.removeEventListener("change", project);
    };
  }, [project, controls, resetToken]);

  return null;
}

/** HTML overlay: lays the callout boxes into left/right columns with leaders. */
export function AnnotationOverlay({
  state,
  onRemove,
}: {
  state: ProjectState;
  /** When provided, the expanded callout shows a "Remove" action. */
  onRemove?: (id: string) => void;
}) {
  const { items, width, height } = state;
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Clicking anywhere outside an expanded callout collapses it.
  useEffect(() => {
    if (!expandedId) return;
    const close = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || !t.closest("[data-callout]")) setExpandedId(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [expandedId]);

  if (!items.length || !width) return null;

  // Responsive: on small screens use compact, title-only boxes so the model
  // stays usable; on larger screens show the full box with condition + pain.
  const compact = width < 560;
  const BOX_W = compact ? Math.max(72, Math.round(width * 0.26)) : 150;
  const EST_H = compact ? 24 : 44;
  const GAP = 6;
  const TOP = compact ? 44 : 52; // start below the floating toolbar

  const place = (col: ProjectedAnnotation[], side: "left" | "right") => {
    const sorted = [...col].sort((a, b) => a.y - b.y);
    let lastBottom = TOP;
    return sorted.map((it) => {
      let boxY = Math.max(it.y - EST_H / 2, lastBottom);
      boxY = Math.min(boxY, Math.max(TOP, height - EST_H - TOP));
      if (boxY < lastBottom) boxY = lastBottom;
      lastBottom = boxY + EST_H + GAP;
      const boxX = side === "left" ? 6 : width - BOX_W - 6;
      const innerX = side === "left" ? boxX + BOX_W : boxX;
      return { it, boxX, boxY, innerX };
    });
  };

  const placed = [
    ...place(items.filter((i) => i.x < width / 2), "left"),
    ...place(items.filter((i) => i.x >= width / 2), "right"),
  ];

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <svg className="absolute inset-0 h-full w-full">
        {placed.map(({ it, innerX, boxY }) => (
          <g key={it.id}>
            <line
              x1={innerX}
              y1={boxY + EST_H / 2}
              x2={it.x}
              y2={it.y}
              stroke={it.color ?? "#1d4ed8"}
              strokeWidth={1.5}
              opacity={0.85}
            />
            <circle cx={it.x} cy={it.y} r={4} fill={it.color ?? "#1d4ed8"} />
          </g>
        ))}
      </svg>
      {placed.map(({ it, boxX, boxY }) => {
        const isExp = expandedId === it.id;
        const showSub = isExp || !compact;
        const side = boxX < width / 2 ? "left" : "right";
        const EXP_W = Math.min(230, Math.max(170, width - 16));
        const bw = isExp ? EXP_W : BOX_W;
        const bx = isExp ? (side === "left" ? 8 : width - EXP_W - 8) : boxX;
        return (
          <div
            key={it.id}
            data-callout
            onClick={() => setExpandedId(isExp ? null : it.id)}
            style={{
              position: "absolute",
              left: bx,
              top: boxY,
              width: bw,
              zIndex: isExp ? 40 : 1,
              borderColor: isExp ? it.color ?? "#1d4ed8" : undefined,
            }}
            className={`pointer-events-auto cursor-pointer rounded-lg border bg-card/95 shadow-soft-lg backdrop-blur ${
              isExp ? "px-3 py-2" : compact ? "px-1.5 py-0.5" : "px-2.5 py-1"
            } ${isExp ? "" : "border-border"}`}
          >
            <p
              className={`font-semibold leading-tight text-foreground ${
                isExp ? "whitespace-normal text-[13px]" : "truncate " + (compact ? "text-[10px]" : "text-[12px]")
              }`}
            >
              {it.title}
            </p>
            {showSub && it.subtitle ? (
              <p
                className={`leading-snug text-muted-foreground ${
                  isExp ? "mt-1 whitespace-normal text-xs" : "truncate text-[10px]"
                }`}
              >
                {it.subtitle}
              </p>
            ) : null}
            {isExp && onRemove ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(it.id);
                  setExpandedId(null);
                }}
                className="mt-2 flex w-full items-center justify-center gap-1 rounded-md bg-destructive/10 px-2 py-1 text-[11px] font-semibold text-destructive hover:bg-destructive/20"
              >
                <span aria-hidden className="text-[13px] leading-none">×</span> Remove
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
  } catch {
    return false;
  }
}

export interface AnatomyCanvasProps {
  models?: AnatomyModelDef[];
  view: CameraView;
  resetToken: number;
  visibleLayers: Record<AnatomyLayer, boolean>;
  showConnective?: boolean;
  xray: boolean;
  /** Isolate to one or more structures (region, single part, or a mix). */
  isolateStructureIds?: string[] | null;
  /** True when exactly one structure is isolated (suppresses its click glow). */
  isolateSingle?: boolean;
  selectedStructureId: string | null;
  highlightStructureIds?: string[];
  focusStructureId?: string | null;
  focusToken?: number;
  /** Bumped to re-frame the camera onto whatever is currently visible. */
  fitVisibleToken?: number;
  /** Callout boxes shown on structures (name + condition + pain). */
  annotations?: AnnotationData[];
  /** When set, tapping a callout shows a "Remove" action that calls this. */
  onAnnotationRemove?: (id: string) => void;
  onSelect: (id: string | null) => void;
  onHover?: (id: string | null) => void;
  onLoaded: (info: {
    names: string[];
    counts: Record<AnatomyLayer, number>;
    structures: ResolvedStructure[];
  }) => void;
  onError: () => void;
  fallback: React.ReactNode;
}

class CanvasErrorBoundary extends React.Component<
  { onError: () => void; fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    if (this.state.failed) return <>{this.props.fallback}</>;
    return this.props.children;
  }
}

export function AnatomyCanvas({
  models = DEFAULT_MODELS,
  view,
  resetToken,
  visibleLayers,
  showConnective = false,
  xray,
  isolateStructureIds,
  isolateSingle = false,
  selectedStructureId,
  highlightStructureIds,
  focusStructureId,
  focusToken = 0,
  fitVisibleToken = 0,
  annotations,
  onAnnotationRemove,
  onSelect,
  onHover,
  onLoaded,
  onError,
  fallback,
}: AnatomyCanvasProps) {
  const controls = useRef<any>(null);
  const registry = useRef<Registry>(new Map());
  const [projected, setProjected] = useState<ProjectState>({ items: [], width: 0, height: 0 });
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const highlightKey = (highlightStructureIds ?? []).join("|");
  const highlightSet = useMemo(
    () => new Set(highlightStructureIds ?? []),
    [highlightKey] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const isolateKey = (isolateStructureIds ?? []).join("|");
  const isolateSet = useMemo(
    () => (isolateStructureIds && isolateStructureIds.length ? new Set(isolateStructureIds) : null),
    [isolateKey] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [available, setAvailable] = useState<AnatomyModelDef[] | null>(null);

  const onErrorRef = useRef(onError);
  const onLoadedRef = useRef(onLoaded);
  useEffect(() => {
    onErrorRef.current = onError;
    onLoadedRef.current = onLoaded;
  });

  useEffect(() => setWebgl(hasWebGL()), []);

  useEffect(() => {
    let active = true;
    Promise.all(
      models.map((m) =>
        fetch(m.url, { method: "HEAD" })
          .then((r) => r.ok)
          .catch(() => false)
      )
    ).then((oks) => {
      if (!active) return;
      const avail = models.filter((_, i) => oks[i]);
      setAvailable(avail);
      if (avail.length === 0) onErrorRef.current();
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models.map((m) => m.url).join("|")]);

  const loadedRef = useRef<
    Record<string, { layer: AnatomyLayer; names: string[]; structures: ResolvedStructure[] }>
  >({});
  const handleSystemLoaded = (
    url: string,
    layer: AnatomyLayer,
    structures: ResolvedStructure[],
    names: string[]
  ) => {
    loadedRef.current[url] = { layer, names, structures };
    const counts: Record<AnatomyLayer, number> = { muscles: 0, skeleton: 0, skin: 0, joints: 0 };
    let all: string[] = [];
    const byId = new Map<string, ResolvedStructure>();
    for (const v of Object.values(loadedRef.current)) {
      counts[v.layer] += v.names.length;
      all = all.concat(v.names);
      for (const s of v.structures) if (!byId.has(s.id)) byId.set(s.id, s);
    }
    onLoadedRef.current({ names: all, counts, structures: [...byId.values()] });
  };

  // Skin shown + not X-ray → it's an opaque shell; hide inner layers behind it.
  const skinShell =
    !xray &&
    visibleLayers.skin !== false &&
    (available?.some((d) => d.layer === "skin") ?? false);

  if (webgl === false || (available && available.length === 0)) return <>{fallback}</>;
  if (webgl === null || available === null) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Checking 3D model…
      </div>
    );
  }

  return (
    <CanvasErrorBoundary onError={onError} fallback={fallback}>
      <div className="relative h-full w-full">
      <Canvas
        camera={{ position: [0, 0, 3.4], fov: 45, near: 0.01, far: 100 }}
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onPointerMissed={() => {
          // While isolating, the view is sparse — empty-space clicks (and the
          // release of an orbit drag) must NOT clear the selection, or the part
          // appears to deselect itself. Outside isolation, click-away deselects.
          if (!isolateStructureIds || isolateStructureIds.length === 0) onSelect(null);
        }}
        className="!touch-none"
      >
        <color attach="background" args={["#f4f1e8"]} />
        <hemisphereLight intensity={1.0} groundColor="#d8d2c2" />
        <directionalLight position={[3, 5, 4]} intensity={1.2} />
        <directionalLight position={[-4, 2, -3]} intensity={0.6} />
        <Suspense
          fallback={
            <Html center>
              <div className="rounded-full bg-card/90 px-4 py-2 text-sm text-muted-foreground shadow-soft">
                Loading anatomy…
              </div>
            </Html>
          }
        >
          <Rig
            controls={controls}
            registry={registry}
            view={view}
            resetToken={resetToken}
            focusStructureId={focusStructureId ?? null}
            focusToken={focusToken}
            fitVisibleToken={fitVisibleToken}
          >
            {available.map((def) => (
              <SystemModel
                key={def.url}
                def={def}
                registry={registry}
                layerVisible={
                  // In X-ray, ALWAYS show the skin as the hollow "glass body"
                  // shell (that outer shell is the whole point of the look).
                  xray && def.layer === "skin"
                    ? true
                    : // Skin is an opaque outer shell: when it's shown (and not in
                    // X-ray), the inner layers are hidden so nothing bleeds through.
                    skinShell && def.layer !== "skin"
                    ? false
                    : visibleLayers[def.layer] !== false
                }
                showConnective={showConnective}
                xray={xray}
                isolateSet={isolateSet}
                isolateKey={isolateKey}
                isolateSingle={isolateSingle}
                selectedStructureId={selectedStructureId}
                highlightKey={highlightKey}
                highlightSet={highlightSet}
                onSelect={onSelect}
                onHover={onHover ?? (() => {})}
                onLoaded={handleSystemLoaded}
              />
            ))}
          </Rig>
        </Suspense>
        <OrbitControls
          ref={controls}
          makeDefault
          enableZoom
          enablePan
          zoomToCursor
          screenSpacePanning
          enableDamping
          dampingFactor={0.08}
          minDistance={0.05}
          maxDistance={14}
          zoomSpeed={1.1}
          panSpeed={1.0}
        />
        <ControlsTick controls={controls} />
        <Projector
          annotations={annotations ?? []}
          controls={controls}
          resetToken={resetToken}
          onProject={setProjected}
        />
      </Canvas>
      <AnnotationOverlay state={projected} onRemove={onAnnotationRemove} />
      </div>
    </CanvasErrorBoundary>
  );
}

export default AnatomyCanvas;

// Preload the core atlas with the self-hosted decoder. Skin is optional and
// often absent, so it's left out of preload to avoid a 404 before it exists.
for (const m of DEFAULT_MODELS) if (m.layer !== "skin") useGLTF.preload(m.url, DRACO_PATH);
