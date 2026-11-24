/**
 * Runtime matching helpers for the Anatomy Explorer.
 *
 *  - `structureForMeshName`  : GLB mesh name  → AnatomyStructure (or null)
 *  - `exercisesForStructure` : AnatomyStructure → exercises from the library
 *  - `searchStructures`      : free-text search over the dataset
 *
 * Z-Anatomy / BodyParts3D meshes carry anatomical names (often with side
 * prefixes like "l_" / "r_", underscores, or a trailing ".001"). We normalise
 * both sides and match on the structure's `meshPatterns`.
 */

import { STRUCTURES } from "./data";
import type {
  AnatomyLayer,
  AnatomyStructure,
  BodyRegion,
  LinkedExercise,
  StructureKind,
} from "./types";

/** lower-case, spaces for separators, strip side prefixes and dedupe clone suffixes. */
export function normaliseMeshName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\.\d+$/, "") // ".001" clone suffix
    .replace(/[_\-]+/g, " ")
    .replace(/\b([lr]|left|right|lt|rt)\b/g, " ") // side markers
    .replace(/\s+/g, " ")
    .trim();
}

// Pre-normalise patterns once.
const PATTERN_INDEX: { structure: AnatomyStructure; patterns: string[] }[] =
  STRUCTURES.map((s) => ({
    structure: s,
    patterns: s.meshPatterns.map((p) => normaliseMeshName(p)).filter(Boolean),
  })).filter((e) => e.patterns.length > 0);

/** Mesh base name without side (.l/.r) or clone (.001) suffixes, spaces normalised. */
export function meshBaseName(raw: string): string {
  return raw
    .replace(/\.\d+$/, "")
    .replace(/[._]+/g, " ")
    .replace(/\b(left|right|lt|rt|l|r)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleCase(s: string): string {
  return s.length ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Ordered keyword → region map (most specific first). */
const REGION_KEYWORDS: [RegExp, BodyRegion][] = [
  [/skull|cranium|mandible|maxilla|frontal bone|parietal|occipital|temporal bone|nasal|zygomatic|sphenoid|ethmoid|vomer|palatine|lacrimal|masseter|temporalis|orbicularis|buccinator|facial|tongue|pharyn|laryn|eye|auricul|occipitofrontalis/i, "head"],
  [/cervical|sternocleidomastoid|scalene|longus (colli|capitis)|atlas|axis|splenius|hyoid|platysma|digastric|omohyoid|sternohyoid|thyrohyoid|neck/i, "neck"],
  [/clavicle|scapula|deltoid|supraspinatus|infraspinatus|teres (major|minor)|subscapularis|acromio|glenohumeral|coracoid|shoulder/i, "shoulder"],
  [/humerus|biceps brachii|triceps brachii|brachialis|coracobrachialis|triceps/i, "upper-arm"],
  [/olecranon|elbow|anconeus/i, "elbow"],
  [/radius|ulna|brachioradialis|pronator|supinator|flexor carpi|extensor carpi|flexor digitorum|extensor digitorum|antebrach|forearm|interosseous membrane/i, "forearm"],
  [/carpal|scaphoid|lunate|triquetrum|pisiform|trapezium|trapezoid|capitate|hamate|wrist/i, "wrist"],
  [/metacarp|phalanx of (first|second|third|fourth|fifth) finger of hand|thenar|hypothenar|lumbrical of hand|pollicis|digiti minimi|palmar|hand|finger/i, "hand"],
  [/sternum|costal|rib|pectoralis|intercostal|serratus|thoracic cage|xiphoid|manubrium|chest|abdomin|rectus abdominis|external oblique|internal oblique|transversus|diaphragm/i, "chest"],
  [/thoracic vertebra|trapezius|rhomboid|latissimus|levator scapulae|erector|iliocostalis|longissimus|spinalis|semispinalis|multifidus|upper back|thoracic/i, "upper-back"],
  [/lumbar|quadratus lumborum|thoracolumbar|lower back/i, "lower-back"],
  [/ilium|ischium|pubis|sacrum|coccyx|gluteus|piriformis|obturator|gemellus|quadratus femoris|iliacus|pelvic|pelvis|sacroiliac/i, "pelvis"],
  [/psoas|iliopsoas|acetabul|coxofemoral|hip/i, "hip"],
  [/femur|quadriceps|vastus|rectus femoris|biceps femoris|semitendinosus|semimembranosus|adductor|sartorius|gracilis|pectineus|tensor fasciae|fascia lata|thigh|hamstring/i, "thigh"],
  [/patella|popliteal|knee/i, "knee"],
  [/tibia|fibula|gastrocnemius|soleus|tibialis|fibularis|peroneus|plantaris|popliteus|flexor hallucis|flexor digitorum longus|extensor digitorum longus|crural|calf|\bleg\b/i, "leg"],
  [/talus|calcaneus|malleolus|achilles|calcaneal|ankle/i, "ankle"],
  [/tarsal|metatars|navicular|cuboid|cuneiform|plantar|hallucis|foot|sesamoid/i, "foot"],
];

function guessRegion(name: string): BodyRegion | null {
  for (const [re, region] of REGION_KEYWORDS) if (re.test(name)) return region;
  return null;
}

export type StructureSide = "left" | "right" | "central";

export interface ResolvedStructure {
  id: string;
  name: string;
  kind: StructureKind;
  region: BodyRegion | null;
  side: StructureSide;
  curated: boolean;
  /** Curated structure id for rich data (origin/insertion/…), when matched. */
  curatedId?: string;
}

/** Which side of the body a mesh is on (from a trailing l/r/left/right token). */
export function meshSide(rawName: string): StructureSide {
  // Strip a trailing clone index (".001" / "_001" / ".1"), then look for a
  // side token after any separator (., _ or space) — robust to three.js name
  // sanitisation which turns ".l" into "_l"/"l".
  const n = rawName.toLowerCase().replace(/[._]\d+$/, "").trim();
  const m = n.match(/[._\s](l|r|lt|rt|left|right)$/);
  if (m) return m[1] === "l" || m[1] === "lt" || m[1] === "left" ? "left" : "right";
  return "central";
}

/**
 * Resolve ANY mesh name to a structure descriptor. The id is PER-MESH AND
 * PER-SIDE (left and right are distinct) so selecting the left muscle never
 * highlights the right. When the mesh also matches a curated structure, we
 * link it via `curatedId` for rich data + a better region.
 */
export function resolveStructure(
  rawName: string,
  layer: AnatomyLayer
): ResolvedStructure {
  const base = meshBaseName(rawName);
  const side = meshSide(rawName);
  const suffix = side === "left" ? ":l" : side === "right" ? ":r" : "";
  const id = "m:" + base.toLowerCase() + suffix;
  const clean = titleCase(base.replace(/\s+(muscle|bone)$/i, ""));
  const name = clean + (side === "left" ? " (L)" : side === "right" ? " (R)" : "");
  const curated = structureForMeshName(rawName);
  if (curated) {
    return {
      id,
      name,
      kind: curated.kind,
      region: curated.region,
      side,
      curated: true,
      curatedId: curated.id,
    };
  }
  const kind: StructureKind =
    layer === "skeleton" ? "bone" : layer === "joints" ? "joint" : "muscle";
  return { id, name, kind, region: guessRegion(base), side, curated: false };
}

/** Resolve a GLB mesh name to a dataset structure, or null if unmapped. */
export function structureForMeshName(meshName: string): AnatomyStructure | null {
  const n = normaliseMeshName(meshName);
  if (!n) return null;
  let best: { structure: AnatomyStructure; score: number } | null = null;
  for (const { structure, patterns } of PATTERN_INDEX) {
    for (const p of patterns) {
      if (n === p || n.includes(p) || p.includes(n)) {
        // Longer pattern match wins (more specific).
        const score = p.length + (n === p ? 100 : 0);
        if (!best || score > best.score) best = { structure, score };
      }
    }
  }
  return best?.structure ?? null;
}

/**
 * Build a mesh-name → structure-id lookup for a model's mesh list, so the
 * viewer can map a click/selection in O(1). Returns only the mapped meshes.
 */
export function buildMeshMap(meshNames: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const name of meshNames) {
    const s = structureForMeshName(name);
    if (s) map[name] = s.id;
  }
  return map;
}

/** All GLB mesh names that map to a given structure id (for highlight-all). */
export function meshNamesForStructure(
  structureId: string,
  meshNames: string[]
): string[] {
  return meshNames.filter((n) => structureForMeshName(n)?.id === structureId);
}

/* --------------------------------------------------------------------------
 * Exercise linking — connect anatomy to the EXISTING exercise library.
 * No new exercise records are created; we match against the library rows.
 * ------------------------------------------------------------------------ */

interface ExerciseLike {
  id: string;
  name: string;
  category?: string | null;
  target_muscles?: string | null;
  difficulty?: string | null;
}

/**
 * Score how well a library exercise relates to a structure, by matching the
 * structure's keywords (and name) against the exercise's name / target_muscles
 * / category. Returns matched exercises sorted by relevance.
 */
export function exercisesForStructure<T extends ExerciseLike>(
  structure: AnatomyStructure,
  library: T[]
): (LinkedExercise & { _score: number })[] {
  const keywords = new Set<string>([
    ...structure.exerciseKeywords.map((k) => k.toLowerCase()),
    ...(structure.synonyms ?? []).map((k) => k.toLowerCase()),
    structure.name.toLowerCase(),
    ...(structure.commonName ? [structure.commonName.toLowerCase()] : []),
  ]);

  const scored = library.map((ex) => {
    const haystack = `${ex.name ?? ""} ${ex.target_muscles ?? ""} ${
      ex.category ?? ""
    }`.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (kw.length < 3) continue;
      if (haystack.includes(kw)) {
        // target_muscles hits weigh more than category hits.
        score += (ex.target_muscles ?? "").toLowerCase().includes(kw) ? 3 : 1;
      }
    }
    return { ex, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ ex, score }) => ({
      id: ex.id,
      name: ex.name,
      category: ex.category ?? null,
      difficulty: ex.difficulty ?? null,
      _score: score,
    }));
}

/** Related exercises for a non-curated structure, matched on its name words. */
export function exercisesForName<T extends ExerciseLike>(
  name: string,
  region: string | null,
  library: T[]
): LinkedExercise[] {
  const words = new Set(
    `${name} ${region ?? ""}`
      .toLowerCase()
      .replace(/[^a-z ]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !["muscle", "bone", "left", "right", "part", "head"].includes(w))
  );
  const scored = library.map((ex) => {
    const hay = `${ex.name ?? ""} ${ex.target_muscles ?? ""} ${ex.category ?? ""}`.toLowerCase();
    let score = 0;
    for (const w of words) if (hay.includes(w)) score += 1;
    return { ex, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map(({ ex }) => ({
      id: ex.id,
      name: ex.name,
      category: ex.category ?? null,
      difficulty: ex.difficulty ?? null,
    }));
}

/* --------------------------------------------------------------------------
 * Free-text search across the dataset (names, common names, synonyms, region).
 * ------------------------------------------------------------------------ */

export interface StructureSearchResult {
  structure: AnatomyStructure;
  score: number;
}

export function searchStructures(
  query: string,
  opts?: { kinds?: StructureKind[] }
): StructureSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const kinds = opts?.kinds;

  const results: StructureSearchResult[] = [];
  for (const s of STRUCTURES) {
    if (kinds && !kinds.includes(s.kind)) continue;
    const fields = [
      s.name.toLowerCase(),
      s.commonName?.toLowerCase() ?? "",
      s.region,
      ...(s.synonyms ?? []).map((x) => x.toLowerCase()),
    ];
    let score = 0;
    for (const f of fields) {
      if (!f) continue;
      if (f === q) score = Math.max(score, 100);
      else if (f.startsWith(q)) score = Math.max(score, 60);
      else if (f.includes(q)) score = Math.max(score, 30);
    }
    if (score > 0) results.push({ structure: s, score });
  }
  return results.sort(
    (a, b) => b.score - a.score || a.structure.name.localeCompare(b.structure.name)
  );
}
