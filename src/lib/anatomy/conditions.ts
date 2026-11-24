/**
 * Musculoskeletal condition catalog for body-map assessments.
 *
 * A curated, clinically-grounded base set (strains, sprains, tendinopathies,
 * arthritides, fractures, nerve, etc.). Combined with the ~250 selectable
 * structures and severity levels, this generates many thousands of distinct,
 * named conditions (e.g. "Supraspinatus tendinitis — moderate (6/10)").
 *
 * Educational/clinical reference. Not an automated diagnosis — the
 * physiotherapist chooses the condition.
 */

import type { StructureKind } from "./types";

export type ConditionCategory =
  | "Traumatic"
  | "Overuse"
  | "Inflammatory"
  | "Degenerative"
  | "Neurological"
  | "Other";

export interface Condition {
  id: string;
  name: string;
  /** Which structure kinds this condition typically applies to. */
  appliesTo: StructureKind[];
  category: ConditionCategory;
}

const M: StructureKind[] = ["muscle"];
const B: StructureKind[] = ["bone"];
const J: StructureKind[] = ["joint"];

export const CONDITIONS: Condition[] = [
  // ---- Muscle / tendon ----
  { id: "strain-1", name: "Muscle strain (grade I)", appliesTo: M, category: "Traumatic" },
  { id: "strain-2", name: "Muscle strain (grade II)", appliesTo: M, category: "Traumatic" },
  { id: "strain-3", name: "Muscle tear (grade III)", appliesTo: M, category: "Traumatic" },
  { id: "spasm", name: "Muscle spasm", appliesTo: M, category: "Other" },
  { id: "cramp", name: "Cramp", appliesTo: M, category: "Other" },
  { id: "trigger-point", name: "Myofascial trigger point", appliesTo: M, category: "Overuse" },
  { id: "myofascial-pain", name: "Myofascial pain syndrome", appliesTo: M, category: "Overuse" },
  { id: "doms", name: "Delayed-onset muscle soreness", appliesTo: M, category: "Overuse" },
  { id: "tightness", name: "Tightness / contracture", appliesTo: M, category: "Other" },
  { id: "weakness", name: "Weakness", appliesTo: M, category: "Other" },
  { id: "atrophy", name: "Atrophy", appliesTo: M, category: "Other" },
  { id: "tendinitis", name: "Tendinitis", appliesTo: M, category: "Inflammatory" },
  { id: "tendinopathy", name: "Tendinopathy", appliesTo: M, category: "Overuse" },
  { id: "tendinosis", name: "Tendinosis", appliesTo: M, category: "Degenerative" },
  { id: "tenosynovitis", name: "Tenosynovitis", appliesTo: M, category: "Inflammatory" },
  { id: "myositis", name: "Myositis", appliesTo: M, category: "Inflammatory" },

  // ---- Bone ----
  { id: "fracture", name: "Fracture", appliesTo: B, category: "Traumatic" },
  { id: "stress-fracture", name: "Stress / hairline fracture", appliesTo: B, category: "Overuse" },
  { id: "contusion-bone", name: "Bone contusion (bruise)", appliesTo: B, category: "Traumatic" },
  { id: "osteoporosis", name: "Osteoporosis", appliesTo: B, category: "Degenerative" },
  { id: "osteopenia", name: "Osteopenia", appliesTo: B, category: "Degenerative" },
  { id: "osteomalacia", name: "Osteomalacia", appliesTo: B, category: "Other" },
  { id: "periostitis", name: "Periostitis (shin splints)", appliesTo: B, category: "Overuse" },
  { id: "osteomyelitis", name: "Osteomyelitis", appliesTo: B, category: "Inflammatory" },
  { id: "avascular-necrosis", name: "Avascular necrosis", appliesTo: B, category: "Degenerative" },
  { id: "osteophyte", name: "Bone spur (osteophyte)", appliesTo: B, category: "Degenerative" },

  // ---- Joint ----
  { id: "osteoarthritis", name: "Osteoarthritis", appliesTo: J, category: "Degenerative" },
  { id: "rheumatoid", name: "Rheumatoid arthritis", appliesTo: J, category: "Inflammatory" },
  { id: "gout", name: "Gout", appliesTo: J, category: "Inflammatory" },
  { id: "sprain-1", name: "Sprain (grade I)", appliesTo: J, category: "Traumatic" },
  { id: "sprain-2", name: "Sprain (grade II)", appliesTo: J, category: "Traumatic" },
  { id: "sprain-3", name: "Sprain (grade III)", appliesTo: J, category: "Traumatic" },
  { id: "ligament-tear", name: "Ligament tear", appliesTo: J, category: "Traumatic" },
  { id: "dislocation", name: "Dislocation", appliesTo: J, category: "Traumatic" },
  { id: "subluxation", name: "Subluxation", appliesTo: J, category: "Traumatic" },
  { id: "instability", name: "Instability", appliesTo: J, category: "Other" },
  { id: "bursitis", name: "Bursitis", appliesTo: J, category: "Inflammatory" },
  { id: "synovitis", name: "Synovitis", appliesTo: J, category: "Inflammatory" },
  { id: "effusion", name: "Joint effusion (swelling)", appliesTo: J, category: "Inflammatory" },
  { id: "capsulitis", name: "Adhesive capsulitis (frozen)", appliesTo: J, category: "Inflammatory" },
  { id: "impingement", name: "Impingement syndrome", appliesTo: J, category: "Overuse" },
  { id: "labral-tear", name: "Labral tear", appliesTo: J, category: "Traumatic" },
  { id: "meniscus-tear", name: "Meniscus tear", appliesTo: J, category: "Traumatic" },
  { id: "chondromalacia", name: "Cartilage damage (chondromalacia)", appliesTo: J, category: "Degenerative" },
  { id: "hypermobility", name: "Hypermobility", appliesTo: J, category: "Other" },

  // ---- Soft tissue / nerve (each assigned to a single kind — no overlap) ----
  { id: "inflammation", name: "Inflammation", appliesTo: M, category: "Inflammatory" },
  { id: "swelling", name: "Swelling / oedema", appliesTo: J, category: "Inflammatory" },
  { id: "contusion", name: "Contusion (bruise)", appliesTo: M, category: "Traumatic" },
  { id: "overuse", name: "Overuse injury", appliesTo: M, category: "Overuse" },
  { id: "rsi", name: "Repetitive strain injury", appliesTo: M, category: "Overuse" },
  { id: "stiffness", name: "Stiffness", appliesTo: J, category: "Other" },
  { id: "adhesion", name: "Scar tissue / adhesion", appliesTo: M, category: "Other" },
  { id: "nerve-compression", name: "Nerve compression / entrapment", appliesTo: J, category: "Neurological" },
  { id: "radiculopathy", name: "Radiculopathy", appliesTo: J, category: "Neurological" },
  { id: "neuritis", name: "Neuritis", appliesTo: M, category: "Neurological" },
  { id: "referred-pain", name: "Referred pain", appliesTo: J, category: "Neurological" },
  { id: "post-surgical", name: "Post-surgical", appliesTo: M, category: "Other" },
  { id: "degeneration", name: "Degenerative change", appliesTo: J, category: "Degenerative" },

  // ---- Extended: muscle / tendon ----
  { id: "tendon-rupture", name: "Tendon rupture", appliesTo: M, category: "Traumatic" },
  { id: "partial-tendon-tear", name: "Partial tendon tear", appliesTo: M, category: "Traumatic" },
  { id: "calcific-tendinitis", name: "Calcific tendinitis", appliesTo: M, category: "Inflammatory" },
  { id: "insertional-tendinopathy", name: "Insertional tendinopathy", appliesTo: M, category: "Overuse" },
  { id: "enthesopathy", name: "Enthesopathy", appliesTo: M, category: "Overuse" },
  { id: "avulsion-muscle", name: "Avulsion injury", appliesTo: M, category: "Traumatic" },
  { id: "rhabdomyolysis", name: "Rhabdomyolysis", appliesTo: M, category: "Other" },
  { id: "fibromyalgia", name: "Fibromyalgia", appliesTo: M, category: "Other" },
  { id: "muscle-imbalance", name: "Muscle imbalance", appliesTo: M, category: "Other" },
  { id: "guarding", name: "Protective guarding", appliesTo: M, category: "Other" },
  { id: "fatigue", name: "Muscle fatigue", appliesTo: M, category: "Overuse" },

  // ---- Extended: bone ----
  { id: "greenstick", name: "Greenstick fracture", appliesTo: B, category: "Traumatic" },
  { id: "comminuted", name: "Comminuted fracture", appliesTo: B, category: "Traumatic" },
  { id: "avulsion-fracture", name: "Avulsion fracture", appliesTo: B, category: "Traumatic" },
  { id: "compression-fracture", name: "Compression fracture", appliesTo: B, category: "Traumatic" },
  { id: "pathological-fracture", name: "Pathological fracture", appliesTo: B, category: "Other" },
  { id: "nonunion", name: "Non-union", appliesTo: B, category: "Other" },
  { id: "malunion", name: "Mal-union", appliesTo: B, category: "Other" },
  { id: "bone-tumour", name: "Bone tumour", appliesTo: B, category: "Other" },
  { id: "bone-cyst", name: "Bone cyst", appliesTo: B, category: "Other" },
  { id: "osteochondroma", name: "Osteochondroma", appliesTo: B, category: "Other" },
  { id: "heterotopic-ossification", name: "Heterotopic ossification", appliesTo: B, category: "Other" },
  { id: "marrow-oedema", name: "Bone-marrow oedema", appliesTo: B, category: "Inflammatory" },
  { id: "rickets", name: "Rickets", appliesTo: B, category: "Other" },

  // ---- Extended: joint / ligament ----
  { id: "acl-tear", name: "ACL tear", appliesTo: J, category: "Traumatic" },
  { id: "pcl-tear", name: "PCL tear", appliesTo: J, category: "Traumatic" },
  { id: "mcl-sprain", name: "MCL sprain", appliesTo: J, category: "Traumatic" },
  { id: "lcl-sprain", name: "LCL sprain", appliesTo: J, category: "Traumatic" },
  { id: "rotator-cuff-tear", name: "Rotator cuff tear", appliesTo: J, category: "Traumatic" },
  { id: "rotator-cuff-tendinopathy", name: "Rotator cuff tendinopathy", appliesTo: J, category: "Overuse" },
  { id: "slap-tear", name: "SLAP tear", appliesTo: J, category: "Traumatic" },
  { id: "tfcc-injury", name: "TFCC injury", appliesTo: J, category: "Traumatic" },
  { id: "bakers-cyst", name: "Baker's cyst", appliesTo: J, category: "Other" },
  { id: "ganglion", name: "Ganglion cyst", appliesTo: J, category: "Other" },
  { id: "loose-body", name: "Loose body", appliesTo: J, category: "Other" },
  { id: "ocd", name: "Osteochondritis dissecans", appliesTo: J, category: "Degenerative" },
  { id: "plica", name: "Plica syndrome", appliesTo: J, category: "Overuse" },
  { id: "pfps", name: "Patellofemoral pain syndrome", appliesTo: J, category: "Overuse" },
  { id: "pseudogout", name: "Pseudogout", appliesTo: J, category: "Inflammatory" },
  { id: "psoriatic-arthritis", name: "Psoriatic arthritis", appliesTo: J, category: "Inflammatory" },
  { id: "reactive-arthritis", name: "Reactive arthritis", appliesTo: J, category: "Inflammatory" },
  { id: "septic-arthritis", name: "Septic arthritis", appliesTo: J, category: "Inflammatory" },
  { id: "ankylosing-spondylitis", name: "Ankylosing spondylitis", appliesTo: J, category: "Inflammatory" },
  { id: "hemarthrosis", name: "Haemarthrosis", appliesTo: J, category: "Traumatic" },
  { id: "chondral-defect", name: "Chondral defect", appliesTo: J, category: "Degenerative" },

  // ---- Extended: nerve / general ----
  { id: "carpal-tunnel", name: "Carpal tunnel syndrome", appliesTo: J, category: "Neurological" },
  { id: "cubital-tunnel", name: "Cubital tunnel syndrome", appliesTo: J, category: "Neurological" },
  { id: "tarsal-tunnel", name: "Tarsal tunnel syndrome", appliesTo: J, category: "Neurological" },
  { id: "sciatica", name: "Sciatica", appliesTo: J, category: "Neurological" },
  { id: "thoracic-outlet", name: "Thoracic outlet syndrome", appliesTo: J, category: "Neurological" },
  { id: "crps", name: "Complex regional pain syndrome", appliesTo: J, category: "Neurological" },
  { id: "peripheral-neuropathy", name: "Peripheral neuropathy", appliesTo: M, category: "Neurological" },
  { id: "nerve-palsy", name: "Nerve palsy", appliesTo: M, category: "Neurological" },
  { id: "compartment-syndrome", name: "Compartment syndrome", appliesTo: M, category: "Traumatic" },
  { id: "fibrosis", name: "Fibrosis", appliesTo: M, category: "Other" },
  { id: "haematoma", name: "Haematoma", appliesTo: M, category: "Traumatic" },
  { id: "lymphoedema", name: "Lymphoedema", appliesTo: J, category: "Other" },
  { id: "postural-dysfunction", name: "Postural dysfunction", appliesTo: J, category: "Other" },
  { id: "chronic-pain", name: "Chronic pain", appliesTo: M, category: "Other" },
  { id: "acute-pain", name: "Acute pain", appliesTo: M, category: "Traumatic" },
];

export const CONDITION_BY_ID: Record<string, Condition> = Object.fromEntries(
  CONDITIONS.map((c) => [c.id, c])
);

/** Conditions applicable to a structure kind — distinct per kind. */
export function conditionsForKind(kind: StructureKind | null | undefined): Condition[] {
  if (!kind) return CONDITIONS;
  return CONDITIONS.filter((c) => c.appliesTo.includes(kind));
}

/** Standard pain-quality descriptors (McGill-style). */
export const PAIN_QUALITIES = [
  "Sharp",
  "Dull",
  "Aching",
  "Burning",
  "Throbbing",
  "Tingling",
  "Shooting",
  "Stabbing",
  "Cramping",
  "Stiff",
  "Tender",
  "Pressure",
] as const;

export function severityWord(pain: number | null | undefined): "mild" | "moderate" | "severe" {
  if (pain == null) return "mild";
  if (pain >= 7) return "severe";
  if (pain >= 4) return "moderate";
  return "mild";
}

export interface AssessmentItem {
  structureName: string;
  conditionId?: string | null;
  pain?: number | null;
  quality?: string | null;
}

/** "Supraspinatus — Tendinitis (moderate, 6/10, sharp)" */
export function labelForItem(it: AssessmentItem): string {
  const parts: string[] = [it.structureName];
  const cond = it.conditionId ? CONDITION_BY_ID[it.conditionId]?.name : null;
  if (cond) parts.push(`— ${cond}`);
  const bits: string[] = [];
  if (it.pain != null) bits.push(`${severityWord(it.pain)}, ${it.pain}/10`);
  if (it.quality) bits.push(it.quality.toLowerCase());
  const tail = bits.length ? ` (${bits.join(", ")})` : "";
  return parts.join(" ") + tail;
}

/** Auto-generate an assessment summary from its items. */
export function generateSummary(items: AssessmentItem[]): string {
  if (items.length === 0) return "";
  return items.map(labelForItem).join("; ");
}
