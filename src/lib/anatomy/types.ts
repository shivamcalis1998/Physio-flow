/**
 * Interactive Anatomy Explorer — shared types.
 *
 * The anatomy dataset is *educational reference* data (verified anatomical
 * facts), kept strictly separate from patient-specific clinical findings
 * (which live in the `body_map_assessments` table, per patient).
 *
 * Structures are keyed by a stable `id` (kebab-case). Each structure also
 * carries `meshPatterns` — substrings/regex fragments used to map the named
 * meshes inside a Z-Anatomy / BodyParts3D GLB onto this structure at runtime
 * (naming varies between exports, so we match loosely). See `match.ts`.
 */

export type StructureKind = "muscle" | "bone" | "joint";

/** Anatomical layers that can be toggled in the viewer. */
export type AnatomyLayer = "muscles" | "skeleton" | "joints" | "skin";

/** Viewer layer presets (camera + visibility combinations). */
export type LayerPreset =
  | "muscles"
  | "skeleton"
  | "muscles-skeleton"
  | "full"
  | "xray";

/** High-level body regions used for filtering + camera focus. */
export type BodyRegion =
  | "head"
  | "neck"
  | "shoulder"
  | "upper-arm"
  | "elbow"
  | "forearm"
  | "wrist"
  | "hand"
  | "chest"
  | "upper-back"
  | "lower-back"
  | "pelvis"
  | "hip"
  | "thigh"
  | "knee"
  | "leg"
  | "ankle"
  | "foot";

export interface RegionMeta {
  id: BodyRegion;
  label: string;
  /** Side of the body the camera should favour when focusing. */
  side: "front" | "back";
  /** Normalised vertical anchor (0 = feet, 1 = head) for camera framing. */
  anchorY: number;
}

/** Named camera viewpoints. */
export type CameraView = "front" | "back" | "left" | "right";

interface StructureBase {
  id: string;
  kind: StructureKind;
  /** Anatomical (formal) name, e.g. "Rectus femoris". */
  name: string;
  /** Lay / common name, e.g. "Front thigh muscle". */
  commonName?: string;
  region: BodyRegion;
  /** Extra search terms / synonyms. */
  synonyms?: string[];
  /** Foundational Model of Anatomy id, where known (for attribution/linking). */
  fma?: string;
  /** Substrings used to map GLB mesh names → this structure (case-insensitive). */
  meshPatterns: string[];
  /**
   * Keywords matched against the exercise library's name / target_muscles /
   * category to surface related exercises. Lower-cased, matched as substrings.
   */
  exerciseKeywords: string[];
}

export interface MuscleStructure extends StructureBase {
  kind: "muscle";
  muscleGroup: string;
  /** Sub-heads / components, e.g. the four quadriceps bellies. */
  components?: string[];
  origin?: string;
  insertion?: string;
  innervation?: string;
  actions: string[];
  relatedMovements?: string[];
}

export interface BoneStructure extends StructureBase {
  kind: "bone";
  classification: string; // long / short / flat / irregular / sesamoid
  location: string;
  articulations?: string[];
  relatedJoints?: string[];
  clinicalNotes?: string;
}

export interface JointStructure extends StructureBase {
  kind: "joint";
  jointType: string; // ball-and-socket, hinge, etc.
  articulatingStructures: string[];
  movements: string[];
  /** Reference ROM, educational only. */
  romReference?: string;
  relatedMuscles?: string[];
}

export type AnatomyStructure =
  | MuscleStructure
  | BoneStructure
  | JointStructure;

/** A minimal exercise shape (subset of the library row) for linking. */
export interface LinkedExercise {
  id: string;
  name: string;
  category: string | null;
  difficulty: string | null;
}
