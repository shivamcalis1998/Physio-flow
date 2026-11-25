"use client";

import { memo, useCallback, useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import {
  Search,
  X,
  RotateCcw,
  ScanLine,
  Focus,
  PersonStanding,
  Bone,
  Activity,
  Layers,
  Info,
  Eye,
  EyeOff,
  ChevronLeft,
  MapPin,
  Plus,
  Save,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { BodySilhouette } from "./body-silhouette";
import {
  StructureDetail,
  BasicStructureDetail,
  type AnatomyPatientContext,
} from "./structure-detail";
import {
  REGIONS,
  REGION_LABEL,
  STRUCTURES,
  STRUCTURE_BY_ID,
  structuresInRegion,
} from "@/lib/anatomy/data";
import type { ResolvedStructure } from "@/lib/anatomy/match";
import { saveAffectedStructures } from "@/lib/actions/body-maps";
import type {
  AnatomyLayer,
  BodyRegion,
  CameraView,
  LayerPreset,
  StructureKind,
} from "@/lib/anatomy/types";
import type { Exercise } from "@/lib/supabase/database.types";

/** Initial list from curated data; replaced by the full atlas once it loads. */
const INITIAL_RESOLVED: ResolvedStructure[] = STRUCTURES.map((s) => ({
  id: s.id,
  name: s.name,
  kind: s.kind,
  region: s.region,
  side: "central",
  curated: true,
  curatedId: s.id,
}));

/** Memoised structure list — doesn't re-render on hover/camera changes. */
const StructureList = memo(function StructureList({
  items,
  selectedId,
  onPick,
}: {
  items: ResolvedStructure[];
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  if (items.length === 0)
    return <p className="py-4 text-center text-sm text-muted-foreground">No matches.</p>;
  return (
    <>
      {items.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onPick(s.id)}
          className={cn(
            "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors",
            selectedId === s.id ? "bg-primary/10 text-primary" : "hover:bg-accent"
          )}
        >
          <span className="truncate">{s.name}</span>
          <Badge variant="outline" className="shrink-0 text-[10px] capitalize">
            {s.kind}
          </Badge>
        </button>
      ))}
    </>
  );
});

function searchResolved(all: ResolvedStructure[], q: string): ResolvedStructure[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  const scored: { s: ResolvedStructure; score: number }[] = [];
  for (const s of all) {
    const name = s.name.toLowerCase();
    let score = 0;
    if (name === needle) score = 100;
    else if (name.startsWith(needle)) score = 60;
    else if (name.includes(needle)) score = 30;
    else if (s.region && s.region.includes(needle)) score = 15;
    if (score) scored.push({ s, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name)).map((x) => x.s);
}

const AnatomyCanvas = dynamic(
  () => import("./anatomy-canvas").then((m) => m.AnatomyCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Preparing 3D viewer…
      </div>
    ),
  }
);

const PRESETS: { id: LayerPreset; label: string }[] = [
  { id: "muscles", label: "Muscles" },
  { id: "skeleton", label: "Skeleton" },
  { id: "muscles-skeleton", label: "Muscles + Skeleton" },
  { id: "full", label: "Full body" },
  { id: "xray", label: "X-ray" },
];

const KIND_FILTERS: { id: StructureKind; label: string; icon: typeof Bone }[] = [
  { id: "muscle", label: "Muscles", icon: PersonStanding },
  { id: "bone", label: "Bones", icon: Bone },
  { id: "joint", label: "Joints", icon: Activity },
];

const LAYER_ROWS: { id: AnatomyLayer; label: string }[] = [
  { id: "muscles", label: "Muscular system" },
  { id: "skeleton", label: "Skeletal system" },
  { id: "joints", label: "Joints & ligaments" },
  { id: "skin", label: "Skin / surface" },
];

const VIEWS: CameraView[] = ["front", "back", "left", "right"];

const LAYER_FILTERS = [
  ["muscles", "Muscles"],
  ["bones", "Bones"],
  ["joints", "Joints"],
  ["all", "All"],
] as const;
type LayerFilter = (typeof LAYER_FILTERS)[number][0];

function presetToLayers(p: LayerPreset): {
  layers: Record<AnatomyLayer, boolean>;
  xray: boolean;
} {
  const base: Record<AnatomyLayer, boolean> = {
    muscles: false,
    skeleton: false,
    skin: false,
    joints: false,
  };
  switch (p) {
    case "muscles":
      return { layers: { ...base, muscles: true }, xray: false };
    case "skeleton":
      return { layers: { ...base, skeleton: true }, xray: false };
    case "muscles-skeleton":
      return { layers: { ...base, muscles: true, skeleton: true }, xray: false };
    case "full":
      return { layers: { muscles: true, skeleton: true, skin: true, joints: true }, xray: false };
    case "xray":
      return { layers: { muscles: true, skeleton: true, skin: false, joints: true }, xray: true };
  }
}

export interface ExplorerPatient extends AnatomyPatientContext {
  diagnosis?: string | null;
  regions: BodyRegion[];
}

export function AnatomyExplorer({
  library,
  initialRegion,
  patient,
}: {
  library: Exercise[];
  initialRegion?: BodyRegion | null;
  patient?: ExplorerPatient | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialRegion ? structuresInRegion(initialRegion)[0]?.id ?? null : null
  );
  const [view, setView] = useState<CameraView>(
    initialRegion && REGIONS.find((r) => r.id === initialRegion)?.side === "back"
      ? "back"
      : "front"
  );
  const [resetToken, setResetToken] = useState(0);
  const [{ layers, xray }, setLayerState] = useState(() => presetToLayers("muscles"));
  // Isolation is a SNAPSHOT: pressing isolate freezes the exact set of ids to
  // show. It no longer tracks the live selection, so selecting / deselecting
  // other parts afterwards can't make the isolation drift or disappear.
  const [isolatedIds, setIsolatedIds] = useState<string[] | null>(null);
  const [isolateMode, setIsolateMode] = useState<"structure" | "region" | null>(null);
  const isolate = isolateMode === "structure";
  const isolateRegion = isolateMode === "region";
  const clearIsolation = useCallback(() => {
    setIsolateMode(null);
    setIsolatedIds(null);
  }, []);
  const [showConnective, setShowConnective] = useState(false);
  const [query, setQuery] = useState("");
  const [kinds, setKinds] = useState<StructureKind[]>([]);
  const [regions, setRegions] = useState<BodyRegion[]>(
    patient?.regions?.length ? patient.regions : initialRegion ? [initialRegion] : []
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  // Bumped whenever isolation changes, so the camera re-frames to what's visible.
  const [fitToken, setFitToken] = useState(0);
  const [counts, setCounts] = useState<Record<AnatomyLayer, number> | null>(null);
  const [partCount, setPartCount] = useState<number | null>(null);
  const [modelMissing, setModelMissing] = useState(false);
  const [resolved, setResolved] = useState<ResolvedStructure[]>(INITIAL_RESOLVED);

  const resolvedById = useMemo(
    () => new Map(resolved.map((s) => [s.id, s])),
    [resolved]
  );
  const selected = selectedId ? resolvedById.get(selectedId) ?? null : null;
  const curated = selected?.curatedId ? STRUCTURE_BY_ID[selected.curatedId] ?? null : null;

  const applyPreset = useCallback((p: LayerPreset) => {
    // Layer presets set which SYSTEMS show; X-ray is an independent modifier, so
    // we keep the current xray state (the preset and the X-ray toggle coordinate
    // instead of overriding each other).
    setLayerState((s) => ({ layers: presetToLayers(p).layers, xray: s.xray }));
    // A preset is a "show this view of the WHOLE body" action — clear any active
    // isolation (otherwise e.g. "Full body" stays isolated to a picked region and
    // only shows a few fragments) and reframe the camera to the full model.
    clearIsolation();
    setResetToken((t) => t + 1);
  }, [clearIsolation]);

  const applyLayerFilter = useCallback((f: LayerFilter) => {
    // Keep xray as-is so "Muscles + X-ray" etc. stays coordinated.
    setLayerState((s) => ({
      layers: {
        muscles: f === "muscles" || f === "all",
        skeleton: f === "bones" || f === "all",
        joints: f === "joints" || f === "all",
        skin: false,
      },
      xray: s.xray,
    }));
  }, []);

  const toggleLayer = useCallback((id: AnatomyLayer) => {
    setLayerState((s) => ({ ...s, layers: { ...s.layers, [id]: !s.layers[id] } }));
  }, []);

  // X-ray is a pure modifier — toggling it never changes which systems are on.
  const toggleXray = useCallback(() => {
    setLayerState((s) => ({ ...s, xray: !s.xray }));
  }, []);

  // The active layer preset is DERIVED from the real layer state, so the preset
  // chips, the top Muscles/Bones/Joints/All filter and the layer toggles always
  // agree instead of drifting out of sync.
  const activePreset: LayerPreset | null = useMemo(() => {
    const { muscles, skeleton, joints, skin } = layers;
    if (muscles && skeleton && joints && skin) return "full";
    if (muscles && skeleton && !joints && !skin) return "muscles-skeleton";
    if (muscles && !skeleton && !joints && !skin) return "muscles";
    if (skeleton && !muscles && !joints && !skin) return "skeleton";
    return null;
  }, [layers]);

  const selectStructure = useCallback(
    (id: string | null, focus = false) => {
      setSelectedId(id);
      if (!id) return;
      const kind = resolvedById.get(id)?.kind ?? STRUCTURE_BY_ID[id]?.kind;
      // Only when picking from the LIST (focus) do we make sure the structure's
      // own layer is visible — and we ADD it, never hide the others. Clicking a
      // part on the model changes nothing (it's already visible), so the view no
      // longer suddenly flips to one system.
      if (kind && focus) {
        const layerKey: AnatomyLayer =
          kind === "muscle" ? "muscles" : kind === "bone" ? "skeleton" : "joints";
        setLayerState((st) =>
          st.layers[layerKey]
            ? st
            : { ...st, layers: { ...st.layers, [layerKey]: true } }
        );
      }
      // Fly the camera to the structure ONLY when not isolating. While a region
      // is isolated, selecting a part just highlights it (shows the click effect)
      // and KEEPS the current framing — so clicking a part can't make the view
      // jump or drop. To zoom into one part, the user presses "Isolate this".
      if (focus && !isolateMode) setFocusToken((t) => t + 1);
    },
    [resolvedById, isolateMode]
  );

  const pickFromList = useCallback(
    (id: string) => selectStructure(id, true),
    [selectStructure]
  );

  // Toggle a body region in/out of the multi-selection (filters the list +
  // highlights it on the model), and orient the camera to its side.
  const toggleRegion = useCallback((region: BodyRegion) => {
    setRegions((prev) =>
      prev.includes(region) ? prev.filter((r) => r !== region) : [...prev, region]
    );
    // Picking a region is a fresh context: clear any leftover selection and
    // isolation from a PREVIOUS region/structure, so the "Isolate …" button and
    // detail panel follow the NEW region instead of the stale old part.
    setSelectedId(null);
    clearIsolation();
    // A body region spans muscles, bones AND joints — show every layer so the
    // whole region is visible and highlighted, not just the muscles.
    setLayerState({
      layers: { muscles: true, skeleton: true, joints: true, skin: false },
      xray: false,
    });
    const meta = REGIONS.find((r) => r.id === region);
    setView(meta?.side === "back" ? "back" : "front");
    setResetToken((t) => t + 1);
  }, [clearIsolation]);

  // Structures in any selected region (for the model's region highlight).
  const regionHighlightIds = useMemo(
    () =>
      regions.length
        ? resolved.filter((s) => s.region != null && regions.includes(s.region)).map((s) => s.id)
        : [],
    [regions, resolved]
  );

  // Region(s) to isolate: the selected structure's region, or any picked
  // regions — so "Isolate region" works from the model, the list, or the region
  // picker. The kind filter (layer toggles) still restricts which kinds show.
  const isolateRegionIds = useMemo(() => {
    if (selected?.region)
      return resolved.filter((s) => s.region === selected.region).map((s) => s.id);
    if (regions.length) return regionHighlightIds;
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.region, regions, regionHighlightIds, resolved]);
  const canIsolateRegion = !!selected?.region || regions.length > 0;
  const isolateRegionLabel = selected?.region
    ? REGION_LABEL[selected.region] ?? "region"
    : regions.length === 1
    ? REGION_LABEL[regions[0]] ?? "region"
    : "regions";

  // What the canvas isolates = the frozen snapshot (never the live selection).
  const isolateIds = isolatedIds;

  // Isolate just the selected structure (toggles off if it's already the lone
  // isolated part; otherwise snapshots the current selection).
  const isolateThis = useCallback(() => {
    if (!selectedId) return;
    const sameOne =
      isolateMode === "structure" && isolatedIds?.length === 1 && isolatedIds[0] === selectedId;
    if (sameOne) clearIsolation();
    else {
      setIsolateMode("structure");
      setIsolatedIds([selectedId]);
    }
    setFitToken((t) => t + 1);
  }, [selectedId, isolateMode, isolatedIds, clearIsolation]);

  // Isolate the whole region (snapshot of the region's ids), or show all again.
  const isolateTheRegion = useCallback(() => {
    if (isolateMode === "region") clearIsolation();
    else if (isolateRegionIds.length) {
      setIsolateMode("region");
      setIsolatedIds(isolateRegionIds);
    }
    setFitToken((t) => t + 1);
  }, [isolateMode, isolateRegionIds, clearIsolation]);

  const results = useMemo(() => {
    let r = searchResolved(resolved, query);
    if (kinds.length) r = r.filter((s) => kinds.includes(s.kind));
    return r;
  }, [resolved, query, kinds]);

  const listed = useMemo(() => {
    if (query) return results.slice(0, 200);
    let base = kinds.length ? resolved.filter((s) => kinds.includes(s.kind)) : resolved;
    if (regions.length) base = base.filter((s) => s.region != null && regions.includes(s.region));
    return base.slice().sort((a, b) => a.name.localeCompare(b.name)).slice(0, 250);
  }, [query, results, resolved, kinds, regions]);

  const hoveredName = hoveredId ? resolvedById.get(hoveredId)?.name ?? null : null;

  const toggleKind = (k: StructureKind) =>
    setKinds((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  // Left panel shows ONLY body regions until a region is picked (or a search is
  // typed); then it swaps to the muscles/bones/joints filter + list.
  const showStructures = regions.length > 0 || query.length > 0;
  const backToRegions = () => {
    setRegions([]);
    setQuery("");
    // Reset selection + isolation so returning to the region list starts clean.
    setSelectedId(null);
    clearIsolation();
  };

  // Patient "condition" — structures picked on the 3D model, saved to the body map.
  const [pinned, setPinned] = useState<{ id: string; name: string; region: BodyRegion }[]>([]);
  const [savingPin, startPinSave] = useTransition();

  const pinSelected = () => {
    if (!patient || !selectedId || !selected) return;
    if (!selected.region) {
      toast.error("This structure has no mapped body region.");
      return;
    }
    setPinned((prev) =>
      prev.some((p) => p.id === selectedId)
        ? prev
        : [...prev, { id: selectedId, name: selected.name, region: selected.region as BodyRegion }]
    );
  };

  const savePinned = () => {
    if (!patient || pinned.length === 0) return;
    startPinSave(async () => {
      const res = await saveAffectedStructures(patient.id, {
        items: pinned.map((p) => ({
          structure_id: p.id,
          structure_name: p.name,
          region: p.region,
          side: "central" as const,
        })),
      });
      if (res.ok) {
        toast.success(
          `Saved ${pinned.length} structure${pinned.length > 1 ? "s" : ""} to ${patient.name.split(" ")[0]}'s body map.`
        );
        setPinned([]);
      } else {
        toast.error(res.error ?? "Could not save.");
      }
    });
  };

  const fallbackNode = (
    <div className="flex h-full items-center justify-center p-4">
      <BodySilhouette
        view={view === "back" ? "back" : "front"}
        interactive
        highlightRegion={selected?.region ?? null}
        onPick={({ region }) => toggleRegion(region)}
        className="max-h-[70vh]"
      />
    </div>
  );

  return (
    <div className="space-y-4">
      {patient ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5">
          <p className="text-sm">
            <span className="font-medium">Treating {patient.name}</span>
            {patient.diagnosis ? (
              <span className="text-muted-foreground"> · {patient.diagnosis}</span>
            ) : null}
            <span className="text-muted-foreground">
              {" "}— affected regions highlighted. Select a structure to add exercises to
              their program.
            </span>
          </p>
          <a
            href={`/admin/patients/${patient.id}`}
            className="shrink-0 text-xs font-medium text-primary hover:underline"
          >
            Open profile →
          </a>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[18rem_1fr_21rem]">
      {/* ===================== LEFT PANEL ===================== */}
      <Card className="flex min-w-0 flex-col gap-4 p-4">
        {/* Search (always available, top) */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search muscles, bones, joints…"
            className="pl-9 pr-9"
            aria-label="Search anatomical structures"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <Separator />

        {showStructures ? (
          /* ---- Structures view (after a region is picked / search typed) ---- */
          <>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={backToRegions}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <ChevronLeft className="h-4 w-4" /> Body regions
              </button>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {query
                  ? `${listed.length} found`
                  : `${listed.length} in ${regions.length} region${regions.length > 1 ? "s" : ""}`}
              </p>
            </div>

            {/* Isolate the whole region (respects the kind filter below) */}
            {regions.length && canIsolateRegion ? (
              <Button
                size="sm"
                variant={isolateRegion ? "default" : "outline"}
                className="w-full"
                onClick={isolateTheRegion}
              >
                <Focus className="h-4 w-4" />{" "}
                {isolateRegion ? "Show all" : `Isolate ${isolateRegionLabel}`}
              </Button>
            ) : null}

            {/* Muscles / bones / joints filter */}
            <div className="flex flex-wrap gap-1.5">
              {KIND_FILTERS.map((k) => {
                const active = kinds.includes(k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => toggleKind(k.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:bg-accent"
                    )}
                  >
                    <k.icon className="h-3.5 w-3.5" /> {k.label}
                  </button>
                );
              })}
            </div>

            <div className="min-h-0 flex-1">
              <div className="max-h-[22rem] space-y-0.5 overflow-y-auto pr-1 lg:max-h-[26rem]">
                <StructureList items={listed} selectedId={selectedId} onPick={pickFromList} />
              </div>
            </div>
          </>
        ) : (
          /* ---- Body regions view (default) ---- */
          <div className="min-h-0 flex-1">
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Body regions · tap to explore
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {REGIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => toggleRegion(r.id)}
                  className="truncate rounded-lg border border-border px-2 py-2.5 text-[11px] text-muted-foreground transition-colors hover:border-primary hover:bg-primary/10 hover:text-primary"
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        )}

      </Card>

      {/* ===================== CENTER: VIEWER ===================== */}
      <Card className="flex min-h-[60vh] min-w-0 flex-col overflow-hidden p-0 lg:min-h-[40rem]">
        {/* Top bar: layer filter (outside the model) + current structure name */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-2 py-1.5">
          <div className="flex gap-0.5 overflow-x-auto rounded-full border border-border p-0.5 text-xs [&::-webkit-scrollbar]:hidden">
            {LAYER_FILTERS.map(([f, label]) => {
              // Derived from the SAME layer state as the presets & toggles, so
              // every control agrees. Skin is part of that truth: with Full body
              // (skin on) none of these single filters light up — "Full body"
              // owns that state instead, so two controls never conflict.
              const { muscles, skeleton, joints, skin } = layers;
              const active =
                f === "all"
                  ? muscles && skeleton && joints && !skin
                  : f === "muscles"
                  ? muscles && !skeleton && !joints && !skin
                  : f === "bones"
                  ? skeleton && !muscles && !joints && !skin
                  : joints && !muscles && !skeleton && !skin;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => applyLayerFilter(f)}
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 transition-colors",
                    active ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {hoveredName || selected ? (
            <span className="truncate pr-1 text-xs font-medium text-foreground">
              {hoveredName ?? selected?.name}
            </span>
          ) : null}
        </div>

        <div className="relative flex-1">
        {/* Tap tooltip — fixed at top, does NOT follow the body on zoom/drag */}
        {selected ? (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
            <div className="pointer-events-auto max-w-[90%] rounded-xl border border-border bg-card/95 px-3 py-1.5 text-center shadow-soft backdrop-blur">
              <p className="truncate text-sm font-semibold">{selected.name}</p>
              <p className="text-[11px] capitalize text-muted-foreground">
                {selected.kind}
                {selected.region ? ` · ${selected.region}` : ""}
              </p>
            </div>
          </div>
        ) : null}
        {/* Floating toolbar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-3">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-full border border-border bg-card/90 p-1 shadow-soft backdrop-blur">
            {VIEWS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setView(v);
                  setResetToken((t) => t + 1);
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-xs capitalize transition-colors",
                  view === v ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                )}
              >
                {v}
              </button>
            ))}
            <span className="mx-0.5 h-5 w-px bg-border" />
            <button
              type="button"
              onClick={() => setResetToken((t) => t + 1)}
              aria-label="Reset view"
              className="rounded-full p-1.5 hover:bg-accent"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleXray}
              aria-label="Toggle X-ray"
              className={cn(
                "rounded-full p-1.5 transition-colors",
                xray ? "bg-primary text-primary-foreground" : "hover:bg-accent"
              )}
            >
              <ScanLine className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                // Always offers a way OUT of isolation (even after deselecting),
                // otherwise isolate the current selection.
                if (isolatedIds) {
                  clearIsolation();
                  setFitToken((t) => t + 1);
                } else {
                  isolateThis();
                }
              }}
              aria-label={isolatedIds ? "Show all" : "Isolate selected"}
              disabled={!selectedId && !isolatedIds}
              className={cn(
                "rounded-full p-1.5 transition-colors disabled:opacity-40",
                isolatedIds ? "bg-primary text-primary-foreground" : "hover:bg-accent"
              )}
            >
              <Focus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {modelMissing ? (
          <div className="pointer-events-none absolute bottom-3 right-3 z-10 max-w-[15rem]">
            <Badge variant="outline" className="bg-card/80 text-[10px] leading-snug backdrop-blur">
              <Info className="mr-1 h-3 w-3 shrink-0" />
              3D model not installed — 2D chart shown. See public/anatomy/README.md
            </Badge>
          </div>
        ) : null}

        <div className="absolute inset-0">
          <AnatomyCanvas
            view={view}
            resetToken={resetToken}
            visibleLayers={layers}
            showConnective={showConnective}
            xray={xray}
            isolateStructureIds={isolateIds}
            isolateSingle={isolateMode === "structure"}
            selectedStructureId={selectedId}
            highlightStructureIds={[...regionHighlightIds, ...pinned.map((p) => p.id)]}
            focusStructureId={selectedId}
            focusToken={focusToken}
            fitVisibleToken={fitToken}
            onSelect={(id) => selectStructure(id, false)}
            onHover={setHoveredId}
            onLoaded={({ counts, names, structures }) => {
              setCounts(counts);
              setPartCount(names.length);
              if (structures.length) {
                // Keep curated-only structures (e.g. joints) that have no mesh.
                const ids = new Set(structures.map((s) => s.id));
                const merged = [...structures];
                for (const s of INITIAL_RESOLVED) if (!ids.has(s.id)) merged.push(s);
                setResolved(merged);
              }
              setModelMissing(false);
            }}
            onError={() => setModelMissing(true)}
            fallback={fallbackNode}
          />
        </div>
        </div>
      </Card>

      {/* Mobile-only quick isolate controls — placed right under the map so they
          are reachable without scrolling down to the right panel. Hidden on lg+
          (there the same actions live in the right-hand cards). */}
      {selectedId || canIsolateRegion ? (
        <div className="flex flex-wrap gap-2 lg:hidden">
          {selectedId && selected ? (
            <Button
              size="sm"
              variant={isolate ? "default" : "outline"}
              className="flex-1"
              onClick={isolateThis}
            >
              <Focus className="h-4 w-4" /> {isolate ? "Show all" : "Isolate this"}
            </Button>
          ) : null}
          {canIsolateRegion ? (
            <Button
              size="sm"
              variant={isolateRegion ? "default" : "outline"}
              className="flex-1"
              onClick={isolateTheRegion}
            >
              <Focus className="h-4 w-4" />{" "}
              {isolateRegion ? "Show all" : `Isolate ${isolateRegionLabel}`}
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* ===================== RIGHT PANEL ===================== */}
      <div className="flex min-w-0 flex-col gap-4">
        {/* Patient condition builder */}
        {patient ? (
          <Card className="border-primary/30 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
              <MapPin className="h-4 w-4 text-primary" /> {patient.name.split(" ")[0]}&apos;s condition
            </p>
            {selectedId && selected ? (
              <Button size="sm" variant="outline" className="mb-2 w-full" onClick={pinSelected}>
                <Plus className="h-3.5 w-3.5" /> Add “{selected.name}”
              </Button>
            ) : (
              <p className="mb-2 text-xs text-muted-foreground">
                Click a muscle or bone on the 3D model, then add it to build the assessment.
              </p>
            )}
            {pinned.length ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {pinned.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary"
                    >
                      {p.name}
                      <button
                        type="button"
                        onClick={() => setPinned((prev) => prev.filter((x) => x.id !== p.id))}
                        aria-label={`Remove ${p.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <Button size="sm" className="mt-2 w-full" onClick={savePinned} disabled={savingPin}>
                  <Save className="h-3.5 w-3.5" />
                  {savingPin ? "Saving…" : `Save ${pinned.length} to body map`}
                </Button>
              </>
            ) : null}
          </Card>
        ) : null}

        {/* Layers */}
        <Card className="p-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
            <Layers className="h-4 w-4 text-primary" /> Layers & presets
          </p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => {
              // X-ray is an independent modifier (its own on/off), so it can be
              // active AT THE SAME TIME as a layer preset — e.g. Muscles + X-ray.
              const isXray = p.id === "xray";
              const active = isXray ? xray : activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => (isXray ? toggleXray() : applyPreset(p.id))}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs transition-colors",
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:bg-accent"
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="space-y-1">
            {LAYER_ROWS.map((row) => {
              const on = layers[row.id];
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => toggleLayer(row.id)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:bg-accent"
                >
                  <span className="flex items-center gap-2">
                    {on ? (
                      <Eye className="h-4 w-4 text-primary" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-muted-foreground" />
                    )}
                    {row.label}
                  </span>
                  {counts ? (
                    <span className="text-xs text-muted-foreground">{counts[row.id] ?? 0}</span>
                  ) : null}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowConnective((s) => !s)}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:bg-accent"
            >
              <span className="flex items-center gap-2">
                {showConnective ? (
                  <Eye className="h-4 w-4 text-primary" />
                ) : (
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                )}
                Body surface (fascia)
              </span>
              <span className="text-[10px] text-muted-foreground">
                {showConnective ? "shown" : "hidden"}
              </span>
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            The outer body surface is the fascia sheet — hidden by default so individual muscles
            show. Toggle it on for the surface, or use <b>X-ray</b> / <b>Isolate</b> for deeper
            structures.
          </p>
        </Card>

        {/* Selected structure */}
        <Card className="flex min-h-[20rem] flex-1 flex-col p-4">
          {selectedId && selected ? (
            <div className="mb-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={isolate ? "default" : "outline"}
                className="flex-1"
                onClick={isolateThis}
              >
                <Focus className="h-4 w-4" /> {isolate ? "Show all" : "Isolate this"}
              </Button>
              {canIsolateRegion ? (
                <Button
                  size="sm"
                  variant={isolateRegion ? "default" : "outline"}
                  className="flex-1"
                  onClick={isolateTheRegion}
                >
                  <Focus className="h-4 w-4" />{" "}
                  {isolateRegion ? "Show all" : `Isolate ${isolateRegionLabel}`}
                </Button>
              ) : null}
            </div>
          ) : null}
          {selectedId && curated ? (
            <StructureDetail structure={curated} library={library} patient={patient} />
          ) : selectedId && selected ? (
            <BasicStructureDetail resolved={selected} library={library} patient={patient} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
              <PersonStanding className="mb-2 h-10 w-10 opacity-40" />
              <p className="text-sm font-medium">Select a structure</p>
              <p className="mt-1 max-w-[16rem] text-xs">
                Click a muscle or bone on the model, search, or pick a body region to
                see its anatomy and related exercises.
              </p>
            </div>
          )}
        </Card>
      </div>
      </div>
    </div>
  );
}
