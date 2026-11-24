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

import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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

/** Default atlas: skeleton + muscles (from nqwrc/3d-anatomy, CC BY-SA). */
export const DEFAULT_MODELS: AnatomyModelDef[] = [
  { url: process.env.NEXT_PUBLIC_ANATOMY_SKELETON_URL ?? "/anatomy/skeletal.glb", layer: "skeleton" },
  { url: process.env.NEXT_PUBLIC_ANATOMY_MUSCLES_URL ?? "/anatomy/muscular.glb", layer: "muscles" },
];

const HIGHLIGHT = new THREE.Color("#4e6b3b");
const REGIONHL = new THREE.Color("#c98a3a"); // warm amber for region grouping
const HOVER = new THREE.Color("#9bb87e");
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
  isolateStructureId: string | null;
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
  isolateStructureId,
  selectedStructureId,
  highlightKey,
  highlightSet,
  onSelect,
  onHover,
  onLoaded,
}: SystemProps) {
  const { scene } = useGLTF(def.url, DRACO_PATH);

  const { root, meshes } = useMemo(() => {
    const root = scene.clone(true);
    const meshes: { mesh: THREE.Mesh; structureId: string; connective: boolean }[] = [];
    const names: string[] = [];
    const byId = new Map<string, ResolvedStructure>();
    root.traverse((obj: THREE.Object3D) => {
      const mesh = obj as THREE.Mesh;
      if (!(mesh as THREE.Mesh).isMesh) return;
      names.push(mesh.name);
      // Resolve EVERY mesh to a structure (curated or derived) so all parts
      // are selectable + focusable.
      const resolved = resolveStructure(mesh.name, def.layer);
      const structureId = resolved.id;
      const connective = def.layer === "muscles" && isConnective(mesh.name);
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
    for (const m of meshes) {
      const mat = m.mesh.material as THREE.MeshStandardMaterial;
      const selected = selectedStructureId != null && m.structureId === selectedStructureId;
      const inRegion = m.structureId != null && highlightSet.has(m.structureId);

      let visible = layerVisible;
      if (m.connective && !showConnective) visible = false;
      if (isolateStructureId) visible = m.structureId === isolateStructureId;
      m.mesh.visible = visible;

      if (selected) {
        setEmissive(m.mesh, HIGHLIGHT, 0.9);
        m.mesh.userData.hl = "sel";
      } else if (inRegion) {
        setEmissive(m.mesh, REGIONHL, 0.55);
        m.mesh.userData.hl = "region";
      } else {
        setEmissive(m.mesh, BLACK, 0);
        m.mesh.userData.hl = "none";
      }

      if (xray) {
        mat.transparent = true;
        mat.opacity = selected || inRegion ? 1 : 0.12;
        mat.depthWrite = selected || inRegion;
      } else {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
      }
    }
  }, [meshes, layerVisible, showConnective, xray, isolateStructureId, selectedStructureId, highlightKey]);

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
        // Only hover-highlight meshes that aren't already selected/region-lit.
        if (id && obj.userData?.hl === "none") setEmissive(obj, HOVER, 0.45);
        onHover(id);
      }}
      onPointerOut={(e: any) => {
        const obj = e.object as THREE.Mesh;
        if (obj) {
          const hl = obj.userData?.hl;
          if (hl === "sel") setEmissive(obj, HIGHLIGHT, 0.9);
          else if (hl === "region") setEmissive(obj, REGIONHL, 0.55);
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
  children,
}: {
  controls: React.MutableRefObject<any>;
  registry: React.MutableRefObject<Registry>;
  view: CameraView;
  resetToken: number;
  focusStructureId: string | null;
  focusToken: number;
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

  useFrame(() => {
    if (!active.current) return;
    camera.position.lerp(posTarget.current, 0.15);
    if (controls.current) {
      controls.current.target.lerp(lookTarget.current, 0.15);
      controls.current.update();
    }
    if (camera.position.distanceTo(posTarget.current) < 0.015) active.current = false;
  });

  return <group ref={group}>{children}</group>;
}

/** Keeps OrbitControls damping smooth. */
function ControlsTick({ controls }: { controls: React.MutableRefObject<any> }) {
  useFrame(() => controls.current?.update());
  return null;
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
  isolateStructureId: string | null;
  selectedStructureId: string | null;
  highlightStructureIds?: string[];
  focusStructureId?: string | null;
  focusToken?: number;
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
  isolateStructureId,
  selectedStructureId,
  highlightStructureIds,
  focusStructureId,
  focusToken = 0,
  onSelect,
  onHover,
  onLoaded,
  onError,
  fallback,
}: AnatomyCanvasProps) {
  const controls = useRef<any>(null);
  const registry = useRef<Registry>(new Map());
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const highlightKey = (highlightStructureIds ?? []).join("|");
  const highlightSet = useMemo(
    () => new Set(highlightStructureIds ?? []),
    [highlightKey] // eslint-disable-line react-hooks/exhaustive-deps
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
      <Canvas
        camera={{ position: [0, 0, 3.4], fov: 45, near: 0.01, far: 100 }}
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onPointerMissed={() => onSelect(null)}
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
          >
            {available.map((def) => (
              <SystemModel
                key={def.url}
                def={def}
                registry={registry}
                layerVisible={visibleLayers[def.layer] !== false}
                showConnective={showConnective}
                xray={xray}
                isolateStructureId={isolateStructureId}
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
      </Canvas>
    </CanvasErrorBoundary>
  );
}

export default AnatomyCanvas;

// Preload the default atlas with the self-hosted decoder.
useGLTF.preload(DEFAULT_MODELS[0].url, DRACO_PATH);
useGLTF.preload(DEFAULT_MODELS[1].url, DRACO_PATH);
