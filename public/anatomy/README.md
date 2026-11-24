# Anatomy Explorer — 3D models

The Anatomy Explorer loads segmented GLBs from this folder — one per system:

```
public/anatomy/skeletal.glb   # bones          (~1.8 MB)
public/anatomy/muscular.glb   # muscles        (~4.3 MB)
public/anatomy/joints.glb     # joints (spare, not loaded by default)
```

These are **already included** (downloaded from the open
[`nqwrc/3d-anatomy`](https://github.com/nqwrc/3d-anatomy) atlas, exported from
Z-Anatomy / BodyParts3D). Each mesh keeps its full anatomical name (e.g.
`Rectus femoris muscle.l`), which the Explorer maps to structures via
`src/lib/anatomy/match.ts`.

The viewer loads skeleton + muscles together (`DEFAULT_MODELS` in
`src/components/anatomy/anatomy-canvas.tsx`). Override paths with
`NEXT_PUBLIC_ANATOMY_SKELETON_URL` / `NEXT_PUBLIC_ANATOMY_MUSCLES_URL` (e.g. to
serve them from a CDN / Supabase Storage instead of the repo).

If the files are missing or WebGL is unavailable, the Explorer automatically
falls back to the built-in 2D body chart — no crash.

## License & attribution (required — CC BY-SA)

Per `License.txt` (bundled), the models are derivatives of:

- **BodyParts3D — The Database Center for Life Science — CC BY-SA 2.1 Japan**
- **Z-Anatomy — The open source atlas of anatomy — CC BY-SA 4.0**

CC BY-SA allows commercial use, **but** you must (1) keep the attribution (the
Explorer shows a "BodyParts3D / Z-Anatomy · CC BY-SA" credit — keep it) and
(2) share any adaptations under the same license. Do not delete `License.txt`.

> Note: the atlas's `visceral`/`nervous` systems include a few NC-licensed parts
> (inner ear, kidney) — those were **not** downloaded. Only the CC BY-SA
> skeletal + muscular + joints files are bundled, so commercial use stays clean.

## Keeping them out of git (optional)

~7 MB of binaries in the repo is fine, but if you'd rather not commit them, add
to `.gitignore`:

```
public/anatomy/*.glb
```

…and host the two files on a CDN / Supabase Storage, pointing the two
`NEXT_PUBLIC_ANATOMY_*_URL` env vars at them.

## Mapping more structures

To make a muscle/bone clickable, add its name fragment to that structure's
`meshPatterns` in `src/lib/anatomy/data.ts` (case-insensitive, side-suffix
aware). No other code change needed.
