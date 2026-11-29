// Scene-building code for the custom (server-parsed) 3D avatar.
// Shared by Avatar3DViewer (React) and the dev-only screenshot harness in
// frontend/scripts/avatar-harness. Pure three.js — no React, no DOM except canvas/Image.
//
// COORDINATES: everything is built in Roblox's own right-handed frame (x = avatar's right,
// y = up, front of the avatar = -Z), in studs. No axis negation anywhere: the finished
// model is wrapped in a pivot rotated 180° about Y so its front faces the default +Z camera.
// A Z-negation would mirror the model (wrong chirality: mirrored shirt text, swapped sides).
import * as THREE from "three";
import { unpackMesh, type PackedMesh } from "./packedMesh";

export const DEG = Math.PI / 180;

// ─── Response types (GET /avatar/3d-custom-v2/:userId) ────────────────────
export interface AccessoryItem {
  itemType: "accessory";
  // The mesh arrives either as plain arrays or, when the request had ?packed=1, as one compact `mesh` object.
  positions?: number[]; // handle-local studs (backend already normalises v1 meshes to studs)
  normals?: number[];
  uvs?: number[];
  indices?: number[];
  mesh?: PackedMesh;
  scale: [number, number, number];   // SpecialMesh.Scale
  offset: [number, number, number];  // SpecialMesh.Offset (studs, handle space, NOT scaled)
  attachmentName: string | null;
  accessoryCFrame?: number[];        // Attachment CFrame in Handle space: [x,y,z] or [x,y,z,r00..r22]
  textureDataUrl: string | null;
}
export interface CustomAvatarData {
  success: boolean;
  skinColor: string;
  items: Array<Record<string, unknown> | null>;
  /** Slots the server had to leave out (the response would have been too large). Normally absent. */
  omitted?: Array<{ slot: string; reason: string }>;
}

// ─── R15-ish body layout (studs; origin at the soles) ────────────────────
// Parts are stacked without overlap so the classic 2-stud-tall torso/arm/leg template
// can be split proportionally between the R15 pieces.
const FOOT_H = 0.3, LOWER_LEG_H = 0.7, UPPER_LEG_H = 1.0;
const LOWER_TORSO_H = 0.4, UPPER_TORSO_H = 1.6, HEAD_S = 1.2;
const HAND_H = 0.3, LOWER_ARM_H = 0.7, UPPER_ARM_H = 1.0;
const LEG_TOP = FOOT_H + LOWER_LEG_H + UPPER_LEG_H;     // 2.0
const TORSO_TOP = LEG_TOP + LOWER_TORSO_H + UPPER_TORSO_H; // 4.0
// The head is Roblox's classic head: a vertical cylinder HEAD_S (1.2 studs) across and HEAD_S tall whose top and bottom
// rims are rounded with radius HEAD_RIM. Hair, hats and face accessories are authored around that shape, against the
// default head's attachments: Hair/Hat at (0, 0.6, 0) and FaceFront at (0, 0, -0.6) from the head centre, and the head's
// NeckRigAttachment at (0, -0.5, 0), so the head centre sits 0.5 above the top of the 1.6-tall UpperTorso (HEAD_SINK = 0.1).
// (A rounded box of the same size reached 0.73 studs out at its corners, poking through hair and glasses arms.)
// Everything attached to the head (hair, hats, face accessories and the face decal) is positioned from the head mesh,
// so it moves with it. Tune here.
const HEAD_R = HEAD_S / 2;
const HEAD_RIM = 0.26;
const HEAD_SINK = 0.1;
const HEAD_SEGMENTS = 48;   // around the cylinder
const HEAD_RIM_STEPS = 10;  // along each rounded rim
const DECAL_OFFSET = 0.004; // how far the face decal floats off the head surface

type Seg = [number, number]; // vertical fraction of the classic 2-stud tall slot [top, bottom]
type PartName =
  | "Head" | "UpperTorso" | "LowerTorso"
  | "LeftUpperArm" | "RightUpperArm" | "LeftLowerArm" | "RightLowerArm" | "LeftHand" | "RightHand"
  | "LeftUpperLeg" | "RightUpperLeg" | "LeftLowerLeg" | "RightLowerLeg" | "LeftFoot" | "RightFoot";

interface PartDef {
  name: PartName; w: number; h: number; d: number; x: number; yTop: number;
  kind: "head" | "torso" | "armR" | "armL" | "legR" | "legL"; seg: Seg;
}
// Roblox "Right" = +X. Right limbs are at +X. Limbs sit 0.04 studs clear of the torso/each other
// (a visual gap only) so same-coloured clothing keeps readable edges.
const PARTS: PartDef[] = [
  { name: "Head",          w: HEAD_S, h: HEAD_S,    d: HEAD_S, x: 0,  yTop: TORSO_TOP + HEAD_S - HEAD_SINK, kind: "head",  seg: [0, 1] },
  { name: "UpperTorso",    w: 2.0, h: UPPER_TORSO_H, d: 1.0, x: 0,    yTop: TORSO_TOP,          kind: "torso", seg: [0, 0.8] },
  { name: "LowerTorso",    w: 2.0, h: LOWER_TORSO_H, d: 1.0, x: 0,    yTop: LEG_TOP + LOWER_TORSO_H, kind: "torso", seg: [0.8, 1] },
  { name: "RightUpperArm", w: 1.0, h: UPPER_ARM_H,  d: 1.0, x: 1.54,  yTop: TORSO_TOP,          kind: "armR",  seg: [0, 0.5] },
  { name: "RightLowerArm", w: 1.0, h: LOWER_ARM_H,  d: 1.0, x: 1.54,  yTop: TORSO_TOP - UPPER_ARM_H, kind: "armR", seg: [0.5, 0.85] },
  { name: "RightHand",     w: 1.0, h: HAND_H,       d: 1.0, x: 1.54,  yTop: TORSO_TOP - UPPER_ARM_H - LOWER_ARM_H, kind: "armR", seg: [0.85, 1] },
  { name: "LeftUpperArm",  w: 1.0, h: UPPER_ARM_H,  d: 1.0, x: -1.54, yTop: TORSO_TOP,          kind: "armL",  seg: [0, 0.5] },
  { name: "LeftLowerArm",  w: 1.0, h: LOWER_ARM_H,  d: 1.0, x: -1.54, yTop: TORSO_TOP - UPPER_ARM_H, kind: "armL", seg: [0.5, 0.85] },
  { name: "LeftHand",      w: 1.0, h: HAND_H,       d: 1.0, x: -1.54, yTop: TORSO_TOP - UPPER_ARM_H - LOWER_ARM_H, kind: "armL", seg: [0.85, 1] },
  { name: "RightUpperLeg", w: 1.0, h: UPPER_LEG_H,  d: 1.0, x: 0.52,  yTop: LEG_TOP,            kind: "legR",  seg: [0, 0.5] },
  { name: "RightLowerLeg", w: 1.0, h: LOWER_LEG_H,  d: 1.0, x: 0.52,  yTop: LEG_TOP - UPPER_LEG_H, kind: "legR", seg: [0.5, 0.85] },
  { name: "RightFoot",     w: 1.0, h: FOOT_H,       d: 1.0, x: 0.52,  yTop: FOOT_H,             kind: "legR",  seg: [0.85, 1] },
  { name: "LeftUpperLeg",  w: 1.0, h: UPPER_LEG_H,  d: 1.0, x: -0.52, yTop: LEG_TOP,            kind: "legL",  seg: [0, 0.5] },
  { name: "LeftLowerLeg",  w: 1.0, h: LOWER_LEG_H,  d: 1.0, x: -0.52, yTop: LEG_TOP - UPPER_LEG_H, kind: "legL", seg: [0.5, 0.85] },
  { name: "LeftFoot",      w: 1.0, h: FOOT_H,       d: 1.0, x: -0.52, yTop: FOOT_H,             kind: "legL",  seg: [0.85, 1] },
];

// Accessory attachment points: [body part, point in that part's local space (Roblox frame)].
const ATTACHMENTS: Record<string, [PartName, [number, number, number]]> = {
  HairAttachment:          ["Head", [0, 0.6, 0]],
  HatAttachment:           ["Head", [0, 0.6, 0]],
  FaceFrontAttachment:     ["Head", [0, 0, -0.6]],
  FaceCenterAttachment:    ["Head", [0, 0, 0]],
  NeckAttachment:          ["UpperTorso", [0, 0.8, 0]],
  BodyFrontAttachment:     ["UpperTorso", [0, 0, -0.5]],
  BodyBackAttachment:      ["UpperTorso", [0, 0, 0.5]],
  LeftShoulderAttachment:  ["LeftUpperArm", [0, 0.4, 0]],
  RightShoulderAttachment: ["RightUpperArm", [0, 0.4, 0]],
  WaistFrontAttachment:    ["LowerTorso", [0, 0, -0.5]],
  WaistBackAttachment:     ["LowerTorso", [0, 0, 0.5]],
  WaistCenterAttachment:   ["LowerTorso", [0, 0, 0]],
};

// ─── Classic clothing template (585×559) ─────────────────────────────────
// Verified by cropping the real shirt (asset 13707005008) — see scripts/avatar-harness/crop-template.mjs.
// Rect = [x, y, w, h] in template pixels. Faces are named by Roblox surface (as seen from OUTSIDE).
type Rect = [number, number, number, number];
export const TW = 585, TH = 559;
interface Slot { top: Rect; bottom: Rect; right: Rect; front: Rect; left: Rect; back: Rect }
export const TEMPLATE: Record<"torso" | "armR" | "armL" | "legR" | "legL", Slot> = {
  torso: { top: [231, 8, 128, 64],  bottom: [231, 204, 128, 64], right: [165, 74, 64, 128],  front: [231, 74, 128, 128], left: [361, 74, 64, 128],  back: [427, 74, 128, 128] },
  armR:  { top: [217, 289, 64, 64], bottom: [217, 485, 64, 64],  right: [19, 355, 64, 128],  front: [85, 355, 64, 128],  left: [151, 355, 64, 128], back: [217, 355, 64, 128] },
  armL:  { top: [308, 289, 64, 64], bottom: [308, 485, 64, 64],  right: [308, 355, 64, 128], front: [374, 355, 64, 128], left: [440, 355, 64, 128], back: [506, 355, 64, 128] },
  legR:  { top: [217, 289, 64, 64], bottom: [217, 485, 64, 64],  right: [19, 355, 64, 128],  front: [85, 355, 64, 128],  left: [151, 355, 64, 128], back: [217, 355, 64, 128] },
  legL:  { top: [308, 289, 64, 64], bottom: [308, 485, 64, 64],  right: [308, 355, 64, 128], front: [374, 355, 64, 128], left: [440, 355, 64, 128], back: [506, 355, 64, 128] },
};

// BoxGeometry face order is +X,-X,+Y,-Y,+Z,-Z. Roblox: +X=Right, -X=Left, -Z=Front, +Z=Back.
const FACE_ORDER: Array<keyof Slot> = ["right", "left", "top", "bottom", "back", "front"];

function setFaceUVs(geo: THREE.BufferGeometry, slot: Slot, seg: Seg) {
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  FACE_ORDER.forEach((face, f) => {
    // Faces buried inside the body (where R15 pieces join) must not sample the template's top/bottom
    // cells (e.g. the neck hole) or a hairline of that shows at the seam — use a plain side cell instead.
    const internal = (face === "top" && seg[0] > 0) || (face === "bottom" && seg[1] < 1);
    const [x, y, w, h] = slot[internal ? "front" : face];
    const side = internal || (face !== "top" && face !== "bottom");
    // Side faces: this part shows only a vertical slice of the 2-stud-tall classic slot.
    const y0 = side ? y + h * seg[0] : y;
    const y1 = side ? y + h * seg[1] : y + h;
    const u0 = x / TW, u1 = (x + w) / TW, vTop = 1 - y0 / TH, vBot = 1 - y1 / TH;
    const b = f * 4; // three BoxGeometry: verts are TL, TR, BL, BR of each face as seen from outside
    uv.setXY(b + 0, u0, vTop);
    uv.setXY(b + 1, u1, vTop);
    uv.setXY(b + 2, u0, vBot);
    uv.setXY(b + 3, u1, vBot);
  });
  uv.needsUpdate = true;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

/** Skin colour + clothing templates composited like Roblox does (transparent template pixels show what is underneath). */
async function composeSheet(skin: string, layers: Array<string | undefined>): Promise<THREE.CanvasTexture> {
  const c = document.createElement("canvas");
  c.width = TW; c.height = TH;
  const g = c.getContext("2d")!;
  g.fillStyle = skin;
  g.fillRect(0, 0, TW, TH);
  for (const url of layers) {
    if (!url) continue;
    try { g.drawImage(await loadImage(url), 0, 0, TW, TH); } catch { /* skip bad template */ }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const HEAD_CORE_R = HEAD_R - HEAD_RIM;     // radius of the flat top / bottom disc
const HEAD_CORE_Y = HEAD_S / 2 - HEAD_RIM; // half height of the straight cylinder wall

/** Roblox classic head: the profile (bottom pole, rounded bottom rim, straight wall, rounded top rim, top pole) turned
 *  round the vertical axis. Normals come from the exact surface (headSurfaceAt), so the shading is smooth everywhere. */
function classicHeadGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [new THREE.Vector2(0, -HEAD_S / 2)];
  for (let i = 0; i <= HEAD_RIM_STEPS; i++) {
    const a = -Math.PI / 2 + (i / HEAD_RIM_STEPS) * (Math.PI / 2);
    profile.push(new THREE.Vector2(HEAD_CORE_R + HEAD_RIM * Math.cos(a), -HEAD_CORE_Y + HEAD_RIM * Math.sin(a)));
  }
  for (let i = 0; i <= HEAD_RIM_STEPS; i++) {
    const a = (i / HEAD_RIM_STEPS) * (Math.PI / 2);
    profile.push(new THREE.Vector2(HEAD_CORE_R + HEAD_RIM * Math.cos(a), HEAD_CORE_Y + HEAD_RIM * Math.sin(a)));
  }
  profile.push(new THREE.Vector2(0, HEAD_S / 2));
  const geo = new THREE.LatheGeometry(profile, HEAD_SEGMENTS);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const nor = geo.getAttribute("normal") as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    headSurfaceAt(pos.getX(i), pos.getY(i), pos.getZ(i), n);
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}

/** Point on the front (+Z) of the head, `offset` off its surface, for plane coordinates (x, y). Both run along the surface
 *  by arc length: x round the cylinder (the 1.2-wide decal wraps ±57°, as Roblox's face does), y straight up the wall and
 *  then over the rounded rim. So the decal follows the head with even sampling and never dips into it. */
function headFrontPoint(x: number, y: number, offset: number): [number, number, number] {
  const phi = x / HEAD_R;
  const ay = Math.min(Math.max(Math.abs(y) - HEAD_CORE_Y, 0) / HEAD_RIM, 1) * (Math.PI / 2); // angle over the rim
  const ring = HEAD_CORE_R + (HEAD_RIM + offset) * Math.cos(ay);
  const py = Math.sign(y) * (Math.min(Math.abs(y), HEAD_CORE_Y) + (HEAD_RIM + offset) * Math.sin(ay));
  return [ring * Math.sin(phi), py, ring * Math.cos(phi)];
}

// ─── Hair fit ────────────────────────────────────────────────────────────
// Hair meshes are authored as a shell standing off the head they were made for; on this head that leaves a visible
// gap (0.05 to 0.25 studs at the back, depending on the hair). Hair-slot meshes are therefore pulled onto the head
// after placement: the standoff each mesh actually has is measured, and the part of it near the head is shrunk.
// The front is left alone so fringes keep clear of the face decal, the underside is left alone so hair hanging
// below the head keeps its length, and meshes with a deliberately large standoff (afro, bun) are not touched.
const HAIR_FIT_EDGE = 0.01;     // standoff kept between the fitted hair and the skin (the decal floats at 0.004)
const HAIR_FIT_KEEP = 0.06;     // share of the standoff above the edge that is kept (the pull is local, see fitHairMesh)
const HAIR_FIT_PASSES = 14;     // relaxation passes before giving up on a mesh
const HAIR_COVER_STEP = 6;      // degrees between the rays that check the fit left no bare head (see hairCoverage)
const HAIR_COVER_MAX_GAP = 0.45; // a hair surface standing further off the head than this does not count as covering it
const HAIR_COVER_RELAX_RADIUS = 0.3; // the pull is relaxed this far round a spot the fit left bare
const HAIR_FIT_MAX_GAP = 0.3;   // measured standoff above this is deliberate volume: no fit
const HAIR_FIT_MIN_RAYS = 8;    // fewer hair hits than this over the back/sides: not a head-hugging mesh, no fit
const HAIR_FIT_BLEND = 0.3;     // standoff range over which the fit fades out above the measured gap

const smoothstep = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Signed distance from the head surface (negative inside) for a point in head-local space; `n` gets the outward normal. */
function headSurfaceAt(x: number, y: number, z: number, n: THREE.Vector3): number {
  // Rounded cylinder: a 2D rounded rectangle in (distance from the axis, height), turned round the axis.
  const rho = Math.hypot(x, z);
  const ux = rho > 1e-6 ? x / rho : 0, uz = rho > 1e-6 ? z / rho : -1; // outward horizontal direction (front on the axis)
  const dr = rho - HEAD_CORE_R;
  const dy = Math.abs(y) - HEAD_CORE_Y;
  const sy = y < 0 ? -1 : 1;
  if (dr > 0 || dy > 0) {
    const qr = Math.max(dr, 0), qy = Math.max(dy, 0);
    const len = Math.hypot(qr, qy);
    n.set((ux * qr) / len, (sy * qy) / len, (uz * qr) / len);
    return len - HEAD_RIM;
  }
  // Inside the core: nearest of the wall and the top/bottom.
  if (dr > dy) n.set(ux, 0, uz); else n.set(0, sy, 0);
  return Math.max(dr, dy) - HEAD_RIM;
}

/** Distance from the head centre to the head surface along a unit direction. */
function headRadiusAlong(ux: number, uy: number, uz: number): number {
  const n = new THREE.Vector3();
  let lo = 0, hi = HEAD_S;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (headSurfaceAt(ux * mid, uy * mid, uz * mid, n) < 0) lo = mid; else hi = mid;
  }
  return lo;
}

interface HeadRay { dir: THREE.Vector3; r: number }

/** Rays from the head centre (azimuth 0 = straight back (+Z), 180 = front) with the head surface distance along each. */
function headRays(azDegs: number[], elDegs: number[]): HeadRay[] {
  const rays: HeadRay[] = [];
  for (const azDeg of azDegs) {
    for (const elDeg of elDegs) {
      const a = azDeg * DEG, e = elDeg * DEG;
      const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      rays.push({ dir, r: headRadiusAlong(dir.x, dir.y, dir.z) });
    }
  }
  return rays;
}

const HAIR_MEASURE_RAYS = headRays([0, 25, -25, 50, -50, 75, -75, 100, -100], [-15, 0, 15, 30]);

/** Distance along each ray (from the head centre) to the hair's first surface at or beyond the head surface; null where none. */
function hairSurfaceBeyondHead(mesh: THREE.Mesh, rays: HeadRay[]): Array<number | null> {
  mesh.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  return rays.map(({ dir, r }) => {
    rc.set(origin, dir);
    const hit = rc.intersectObject(mesh, false).find((h) => h.distance >= r);
    return hit ? hit.distance : null;
  });
}

// Rays over the whole head (every direction from straight below the ears to the crown), used to check that pulling the hair
// onto the head does not leave bare patches. A hair that stands off the head hides the holes between its strands, because a
// viewer looks through them at an angle; pulled flush, the same holes show the skin, and flat triangles between points on
// the curved head sink below its surface. Only the directions the hair covered before the fit have to stay covered.
const HAIR_COVER_RAYS = headRays(
  Array.from({ length: 360 / HAIR_COVER_STEP }, (_, i) => i * HAIR_COVER_STEP),
  Array.from({ length: Math.floor(106 / HAIR_COVER_STEP) + 1 }, (_, i) => -20 + i * HAIR_COVER_STEP),
);

/**
 * Per ray of HAIR_COVER_RAYS: does a hair triangle cross it between the head surface and HAIR_COVER_MAX_GAP beyond it?
 * `geo` is in head-local space. This runs after every pass of the fit, so it is a purpose-built test instead of the generic
 * raycaster: each triangle gets a cone (as seen from the head centre) that rays outside it skip, and a covered ray stops at
 * its first hit.
 */
function hairCoverage(geo: THREE.BufferGeometry, rays: HeadRay[] = HAIR_COVER_RAYS, maxGap = HAIR_COVER_MAX_GAP): boolean[] {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const index = geo.getIndex();
  const count = (index ? index.count : pos.count) / 3;
  const tri = new Float32Array(count * 9);   // v0, e1, e2
  const cone = new Float32Array(count * 4);  // unit direction to the centroid, cosine of the cone's half angle
  const dirOf = (x: number, y: number, z: number, out: number[]) => {
    const len = Math.hypot(x, y, z);
    if (len < 1e-6) return false;
    out[0] = x / len; out[1] = y / len; out[2] = z / len;
    return true;
  };
  const u = [0, 0, 0], w = [0, 0, 0];
  for (let t = 0; t < count; t++) {
    const p: number[] = [];
    for (let c = 0; c < 3; c++) {
      const i = index ? index.getX(t * 3 + c) : t * 3 + c;
      p.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    for (let k = 0; k < 3; k++) {
      tri[t * 9 + k] = p[k];
      tri[t * 9 + 3 + k] = p[3 + k] - p[k];
      tri[t * 9 + 6 + k] = p[6 + k] - p[k];
    }
    let cos = -1; // -1: the cone is the whole sphere (the head centre is on or inside this triangle)
    if (dirOf((p[0] + p[3] + p[6]) / 3, (p[1] + p[4] + p[7]) / 3, (p[2] + p[5] + p[8]) / 3, u)) {
      cos = 1;
      for (let c = 0; c < 3; c++) {
        if (!dirOf(p[c * 3], p[c * 3 + 1], p[c * 3 + 2], w)) { cos = -1; break; }
        cos = Math.min(cos, u[0] * w[0] + u[1] * w[1] + u[2] * w[2]);
      }
      cos -= 1e-4;
      cone[t * 4] = u[0]; cone[t * 4 + 1] = u[1]; cone[t * 4 + 2] = u[2];
    }
    cone[t * 4 + 3] = cos;
  }

  return rays.map(({ dir, r }) => {
    const dx = dir.x, dy = dir.y, dz = dir.z, far = r + maxGap;
    for (let t = 0; t < count; t++) {
      if (cone[t * 4 + 3] > -1 && cone[t * 4] * dx + cone[t * 4 + 1] * dy + cone[t * 4 + 2] * dz < cone[t * 4 + 3]) continue;
      const o = t * 9;
      const e1x = tri[o + 3], e1y = tri[o + 4], e1z = tri[o + 5], e2x = tri[o + 6], e2y = tri[o + 7], e2z = tri[o + 8];
      // Moller-Trumbore from the origin (both faces count)
      const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x;
      const a = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(a) < 1e-12) continue;
      const f = 1 / a;
      const sx = -tri[o], sy = -tri[o + 1], sz = -tri[o + 2];
      const bu = f * (sx * hx + sy * hy + sz * hz);
      if (bu < 0 || bu > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const bv = f * (dx * qx + dy * qy + dz * qz);
      if (bv < 0 || bu + bv > 1) continue;
      const d = f * (e2x * qx + e2y * qy + e2z * qz);
      if (d >= r && d <= far) return true;
    }
    return false;
  });
}

const SAMPLE_DIVISIONS = 4; // 15 sample points per triangle

/**
 * For every triangle, how far its worst point (over a grid of points: corners, edges, inside) is above the lowest height the
 * hair may have there: just clear of the skin so the head does not hide it, and in the face area also clear of the decal.
 * Negative means the head hides the point or the hair touches the decal.
 */
function hairTriangleMargins(geo: THREE.BufferGeometry): Float32Array {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const index = geo.getIndex();
  const tris = (index ? index.count : pos.count) / 3;
  const out = new Float32Array(tris);
  const n = new THREE.Vector3();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let t = 0; t < tris; t++) {
    for (let c = 0; c < 3; c++) v[c].fromBufferAttribute(pos, index ? index.getX(t * 3 + c) : t * 3 + c);
    let lowest = Infinity;
    for (let i = 0; i <= SAMPLE_DIVISIONS; i++) {
      for (let j = 0; j <= SAMPLE_DIVISIONS - i; j++) {
        const a = i / SAMPLE_DIVISIONS, b = j / SAMPLE_DIVISIONS, c = 1 - a - b;
        const s = headSurfaceAt(
          v[0].x * a + v[1].x * b + v[2].x * c,
          v[0].y * a + v[1].y * b + v[2].y * c,
          v[0].z * a + v[1].z * b + v[2].z * c,
          n,
        );
        lowest = Math.min(lowest, s - (-n.z > 0.3 ? DECAL_OFFSET * 2 : -0.002)); // front is -Z; the decal reaches about 57 degrees round
      }
    }
    out[t] = lowest;
  }
  return out;
}

/**
 * How far the hair's nearest surface beyond the head stands off it over the back and sides: the lower quartile of the
 * gaps along rays from the head centre. Null when the mesh does not cover the back/sides (not head-hugging).
 * `mesh` is in head-local space.
 */
function measureHairStandoff(mesh: THREE.Mesh): number | null {
  const hits = hairSurfaceBeyondHead(mesh, HAIR_MEASURE_RAYS);
  const gaps: number[] = [];
  hits.forEach((d, i) => { if (d !== null) gaps.push(d - HAIR_MEASURE_RAYS[i].r); });
  if (gaps.length < HAIR_FIT_MIN_RAYS) return null;
  gaps.sort((p, q) => p - q);
  return gaps[Math.floor(gaps.length * 0.25)];
}

/** Pull the hair's standoff toward the head surface (see the notes above). `pos` is in head-local space. */
function fitHairToHead(pos: THREE.BufferAttribute, standoff: number, keep: Float32Array, groupOf: Int32Array) {
  const n = new THREE.Vector3();
  const full = standoff + 0.08;          // standoff up to here is pulled in completely
  const none = full + HAIR_FIT_BLEND;    // above this the hair is left as it is
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const s = headSurfaceAt(x, y, z, n);
    if (s <= HAIR_FIT_EDGE) continue;
    const wFront = 1 - smoothstep(0.3, 0.65, -n.z);   // front is -Z: fringe/face area stays put
    const wUnder = smoothstep(-0.75, -0.25, n.y);     // underside stays put: long hair keeps its length
    const w = wFront * wUnder * (1 - smoothstep(full, none, s));
    if (w <= 0) continue;
    const fitted = HAIR_FIT_EDGE + (s - HAIR_FIT_EDGE) * (1 - w * (1 - keep[groupOf[i]]));
    pos.setXYZ(i, x - n.x * (s - fitted), y - n.y * (s - fitted), z - n.z * (s - fitted));
  }
  pos.needsUpdate = true;
}

/**
 * Fit a placed hair mesh (head-local space) onto the head in place. Starts with the full pull everywhere; a triangle that
 * had room (see hairTriangleMargins) but now cuts into the head or reaches the face decal relaxes the pull at its corners,
 * and the fit is redone until none does. Triangles that already crossed the head (the hair's own thickness walls) are
 * expected to. Returns false (mesh untouched) when the mesh is not a head-hugging shell or never settles.
 */
function fitHairMesh(geo: THREE.BufferGeometry, mat: THREE.Material): boolean {
  const standoff = measureHairStandoff(new THREE.Mesh(geo, mat));
  if (standoff === null || standoff > HAIR_FIT_MAX_GAP) return false;

  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const index = geo.getIndex();
  const original = pos.array.slice();
  const cornerOf = (t: number, c: number) => (index ? index.getX(t * 3 + c) : t * 3 + c);

  // Corners sharing a position (non-indexed meshes repeat them) must move together: one pull setting per position.
  const groupOf = new Int32Array(pos.count);
  const groups = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i)},${pos.getY(i)},${pos.getZ(i)}`;
    let g = groups.get(key);
    if (g === undefined) { g = groups.size; groups.set(key, g); }
    groupOf[i] = g;
  }
  const keep = new Float32Array(groups.size).fill(HAIR_FIT_KEEP);
  const before = hairTriangleMargins(geo);
  const coveredBefore = hairCoverage(geo); // the mesh as placed, before any pull

  // Stop pulling round the head-surface points of `rays`: the hair there returns toward where it was.
  const relaxAround = (rays: number[], amount: number) => {
    const reach = HAIR_COVER_RELAX_RADIUS * HAIR_COVER_RELAX_RADIUS;
    for (const r of rays) {
      const px = HAIR_COVER_RAYS[r].dir.x * HAIR_COVER_RAYS[r].r, py = HAIR_COVER_RAYS[r].dir.y * HAIR_COVER_RAYS[r].r, pz = HAIR_COVER_RAYS[r].dir.z * HAIR_COVER_RAYS[r].r;
      for (let i = 0; i < pos.count; i++) {
        const dx = original[i * 3] - px, dy = original[i * 3 + 1] - py, dz = original[i * 3 + 2] - pz;
        if (dx * dx + dy * dy + dz * dz <= reach) keep[groupOf[i]] += (1 - keep[groupOf[i]]) * amount;
      }
    }
  };
  const lostRays = () => {
    const covered = hairCoverage(geo);
    const lost: number[] = [];
    for (let r = 0; r < covered.length; r++) if (coveredBefore[r] && !covered[r]) lost.push(r);
    return lost;
  };

  for (let pass = 0; pass < HAIR_FIT_PASSES; pass++) {
    pos.array.set(original);
    fitHairToHead(pos, Math.max(standoff, 0), keep, groupOf);
    const after = hairTriangleMargins(geo);
    let buried = false;
    for (let t = 0; t < after.length; t++) {
      // Room before: must still have it. Already crossing the head by a little (a thin spot of the shell): must not get worse.
      const worse = before[t] >= 0 ? after[t] < 0 : before[t] > -0.06 && after[t] < before[t] - 0.004;
      if (!worse) continue;
      buried = true;
      for (let c = 0; c < 3; c++) {
        const g = groupOf[cornerOf(t, c)];
        keep[g] += (1 - keep[g]) * 0.5; // halve the remaining pull at this corner
      }
    }
    if (!buried) {
      // Fitted without cutting into the head. It must also leave no bare patch where the hair covered the head before.
      const lost = lostRays();
      if (lost.length === 0) {
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
        return true;
      }
      // Out of passes: no pull at all round what is still bare (the hair there is as it was), then accept.
      relaxAround(lost, pass === HAIR_FIT_PASSES - 1 ? 1 : 0.5);
      if (pass === HAIR_FIT_PASSES - 1) {
        pos.array.set(original);
        fitHairToHead(pos, Math.max(standoff, 0), keep, groupOf);
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
        return true;
      }
    }
  }
  pos.array.set(original);
  pos.needsUpdate = true;
  return false;
}

// ─── Under-hair cap ──────────────────────────────────────────────────────
// Hair is a shell of strands with gaps between them, and from some angles (side, top) the gaps show the bare head. Roblox
// shows no skin there, so under every head-hugging hair goes a thin shell on the head, coloured like the hair's own texture.
// It exists only where the hair covers the head (holes in that coverage narrower than 2 x CAP_CLOSE degrees are closed, so
// gaps between strands fill but a deliberate bald patch or a parting wider than that stays), never in the area the face decal
// uses, and never below the ears. It stands CAP_OFFSET off the skin, under the fitted hair (which stays at least
// HAIR_FIT_EDGE off it), so a hair that already covers the head looks exactly as before.
const CAP_OFFSET = 0.007;       // above the skin and the decal (0.004), below the fitted hair (HAIR_FIT_EDGE = 0.01)
const CAP_STEP = 5;             // degrees between the rays of the coverage grid
const CAP_CLOSE = 14;           // degrees: gaps in the hair's coverage up to twice this are filled
const CAP_EDGE_SPREAD = 20;     // degrees: the cap stops no lower than the shortest strand end this close beside it (no comb teeth)
const CAP_MIN_EL = -30;         // lowest elevation (degrees from the head centre) the cap reaches
const CAP_MAX_GAP = HAIR_FIT_MAX_GAP; // hair standing further off the head than this is volume (afro, bun): it gets no cap
const CAP_FACE_AZ = 60;         // no cap in cells centred within this many degrees of the front (a cell is 5 wide; the decal reaches 57)
const CAP_FACE_NY = 0.87;       // ... up to this surface-normal height (the decal ends 57 degrees up over the top rim)
const CAP_MIN_SHARE = 0.04;     // share of the grid the hair must cover for a cap to be made (stub meshes: none)
const CAP_TONE = 0.9;           // a touch darker than the hair's average, so it never outshines a strand
const CAP_COLS = 360 / CAP_STEP;
const CAP_ROWS = Math.floor((85 - CAP_MIN_EL) / CAP_STEP) + 1;

// index = column * CAP_ROWS + row (headRays runs over the elevations inside each azimuth)
const CAP_RAYS = headRays(
  Array.from({ length: CAP_COLS }, (_, i) => i * CAP_STEP),
  Array.from({ length: CAP_ROWS }, (_, j) => CAP_MIN_EL + j * CAP_STEP),
);

let capNeighbours: Int32Array[] | null = null;
/** For each cell of the coverage grid, the cells within CAP_CLOSE degrees of it (itself included). */
function getCapNeighbours(): Int32Array[] {
  if (capNeighbours) return capNeighbours;
  const cosMax = Math.cos(CAP_CLOSE * DEG);
  const reachRows = Math.ceil(CAP_CLOSE / CAP_STEP);
  capNeighbours = CAP_RAYS.map((a, i) => {
    const row = i % CAP_ROWS, list: number[] = [];
    for (let col = 0; col < CAP_COLS; col++) {
      for (let r = Math.max(0, row - reachRows); r <= Math.min(CAP_ROWS - 1, row + reachRows); r++) {
        const j = col * CAP_ROWS + r;
        if (a.dir.dot(CAP_RAYS[j].dir) >= cosMax) list.push(j);
      }
    }
    return Int32Array.from(list);
  });
  return capNeighbours;
}

/** Cells covered by the hair, with the small holes between them filled (dilate, then erode). */
function closeCoverage(covered: boolean[]): boolean[] {
  const nb = getCapNeighbours();
  const dilated = covered.map((_, i) => nb[i].some((j) => covered[j]));
  return dilated.map((_, i) => nb[i].every((j) => dilated[j]));
}

/** The hair's own colour near the head: texture pixels at the UVs of the triangles standing close to the head, area weighted. */
function hairColorNearHead(geo: THREE.BufferGeometry, image: HTMLImageElement | null, fallback: THREE.Color): THREE.Color {
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined;
  if (!image || !uv || typeof document === "undefined") return fallback;
  try {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.drawImage(image, 0, 0, size, size);
    const px = ctx.getImageData(0, 0, size, size).data;
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const index = geo.getIndex();
    const count = (index ? index.count : pos.count) / 3;
    const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let r = 0, g = 0, bl = 0, wSum = 0;
    for (let t = 0; t < count; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3, i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1, i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
      const mid = a.clone().add(b).add(c).multiplyScalar(1 / 3);
      const s = headSurfaceAt(mid.x, mid.y, mid.z, n);
      if (s < -0.05 || s > CAP_MAX_GAP) continue;
      const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
      if (area <= 0) continue;
      const u = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3, v = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
      const x = Math.min(size - 1, Math.floor((u - Math.floor(u)) * size));
      const y = Math.min(size - 1, Math.floor((1 - (v - Math.floor(v))) * size)); // V runs from the bottom
      const o = (y * size + x) * 4;
      if (px[o + 3] < 128) continue;
      r += px[o] * area; g += px[o + 1] * area; bl += px[o + 2] * area; wSum += area;
    }
    if (wSum <= 0) return fallback;
    return new THREE.Color().setRGB((r / wSum / 255) * CAP_TONE, (g / wSum / 255) * CAP_TONE, (bl / wSum / 255) * CAP_TONE, THREE.SRGBColorSpace);
  } catch {
    return fallback;
  }
}

/**
 * The cap for a fitted hair (`hair` in head-local space), in head-local space, or null when the hair does not cover enough of
 * the head to need one. Quads on the head surface, moved CAP_OFFSET out, for the cells the closed coverage says hair.
 */
function buildHairCap(hair: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const covered = hairCoverage(hair, CAP_RAYS, CAP_MAX_GAP);
  if (covered.filter(Boolean).length < CAP_RAYS.length * CAP_MIN_SHARE) return null;
  const closed = closeCoverage(covered);

  // Closing fills the gaps between ragged strand ends along the hair's lower edge too, which would paint hair-coloured teeth
  // down the cheek and temple. So the cap's lower edge in each direction is the highest strand end within CAP_EDGE_SPREAD:
  // only gaps inside the hair are filled, the edge itself keeps the skin showing where it did.
  const lowest = new Array<number>(CAP_COLS).fill(CAP_ROWS); // lowest covered row per azimuth column
  for (let col = 0; col < CAP_COLS; col++) {
    for (let row = 0; row < CAP_ROWS; row++) if (covered[col * CAP_ROWS + row]) { lowest[col] = row; break; }
  }
  const spreadCols = Math.ceil(CAP_EDGE_SPREAD / CAP_STEP);
  const floorRow = lowest.map((_, col) => {
    let top = 0;
    for (let d = -spreadCols; d <= spreadCols; d++) top = Math.max(top, lowest[(col + d + CAP_COLS) % CAP_COLS]);
    return top;
  });

  // One quad per kept grid cell, laid on the head surface (a straight strip of the head mesh is far taller than a cell, which
  // would turn a whole strip on or off and leave teeth). Each quad spans its cell: CAP_STEP degrees each way.
  const verts: number[] = [];
  const norms: number[] = [];
  const n = new THREE.Vector3(), dir = new THREE.Vector3();
  const corner = (azDeg: number, elDeg: number) => {
    const a = azDeg * DEG, e = elDeg * DEG;
    dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const r = headRadiusAlong(dir.x, dir.y, dir.z);
    const x = dir.x * r, y = dir.y * r, z = dir.z * r;
    headSurfaceAt(x, y, z, n);
    return [x + n.x * CAP_OFFSET, y + n.y * CAP_OFFSET, z + n.z * CAP_OFFSET, n.x, n.y, n.z];
  };
  const push = (c: number[]) => { verts.push(c[0], c[1], c[2]); norms.push(c[3], c[4], c[5]); };
  for (let col = 0; col < CAP_COLS; col++) {
    for (let row = 0; row < CAP_ROWS; row++) {
      if (row < floorRow[col] || !closed[col * CAP_ROWS + row]) continue;
      const ray = CAP_RAYS[col * CAP_ROWS + row];
      const px = ray.dir.x * ray.r, py = ray.dir.y * ray.r, pz = ray.dir.z * ray.r;
      headSurfaceAt(px, py, pz, n);
      const front = Math.atan2(px, -pz) / DEG; // 0 = straight ahead (front is -Z)
      if (Math.abs(front) <= CAP_FACE_AZ && n.y <= CAP_FACE_NY) continue; // the face decal's area stays bare skin
      const az0 = col * CAP_STEP - CAP_STEP / 2, az1 = az0 + CAP_STEP;
      const elMid = CAP_MIN_EL + row * CAP_STEP;
      const el0 = elMid - CAP_STEP / 2, el1 = row === CAP_ROWS - 1 ? 90 : elMid + CAP_STEP / 2;
      const c00 = corner(az0, el0), c10 = corner(az1, el0), c11 = corner(az1, el1), c01 = corner(az0, el1);
      // azimuth grows toward +X (to the right seen from outside) and elevation upward: counter-clockwise from outside
      push(c00); push(c10); push(c11);
      push(c00); push(c11); push(c01);
    }
  }
  if (verts.length === 0) return null;

  const cap = new THREE.BufferGeometry();
  cap.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  cap.setAttribute("normal", new THREE.Float32BufferAttribute(norms, 3));
  return cap;
}

// ─── Face window ─────────────────────────────────────────────────────────
// A fringe that hangs over the face hides the classic face decal (the decal is just a layer on the skin). So when the avatar
// wears a face, hair is not drawn inside a window over the face area: a rounded oval (head-local x/y, front half of the head
// only) covering eyes, brows and mouth. The hair keeps its own shape above and beside the window, the decal stays a plain
// layer on the skin, and the cut edge is anti-aliased with alpha-to-coverage. The test uses the hair's head-local
// position, so the face stays clear from every viewing angle, not just straight on.
const FACE_WINDOW_CY = -0.06;   // window centre height (head centre = 0)
const FACE_WINDOW_RX = 0.52;    // half width
const FACE_WINDOW_RY = 0.42;    // half height: -0.48 (below the mouth) up to 0.36 (above the brows)
const FACE_WINDOW_POWER = 2.5;  // 2 = ellipse; higher squares the corners so brows and cheek marks at the edge stay clear
const FACE_WINDOW_FRONT = 0.3;  // only hair this far in front of the head centre is cut; hair behind it is never touched

function clearFaceWindow(mat: THREE.MeshLambertMaterial, headCenter: THREE.Vector3) {
  mat.alphaTest = 0.5;
  mat.alphaToCoverage = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHeadCenter = { value: headCenter.clone() };
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "uniform vec3 uHeadCenter;\nvarying vec3 vHeadPos;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n\tvHeadPos = position - uHeadCenter;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "varying vec3 vHeadPos;\nvoid main() {")
      .replace(
        "#include <alphatest_fragment>",
        `{
	// distance-like value: 1 on the window edge, below 1 inside it
	float e = pow(pow(abs(vHeadPos.x) / ${FACE_WINDOW_RX.toFixed(3)}, ${FACE_WINDOW_POWER.toFixed(2)}) + pow(abs(vHeadPos.y - (${FACE_WINDOW_CY.toFixed(3)})) / ${FACE_WINDOW_RY.toFixed(3)}, ${FACE_WINDOW_POWER.toFixed(2)}), ${(1 / FACE_WINDOW_POWER).toFixed(4)});
	float k = (e - 1.0) / max(fwidth(e), 1e-4);
	diffuseColor.a = vHeadPos.z < -${FACE_WINDOW_FRONT.toFixed(2)} ? clamp(0.5 + 0.5 * k, 0.0, 1.0) : 1.0;
}
#include <alphatest_fragment>`,
      );
  };
}

// ─── Body types ──────────────────────────────────────────────────────────
// A body type is a Roblox body-part bundle (Man, Woman, Boy, Superhero, ...) the backend resolved into 14 R15 part meshes
// already placed in the bundle's rest pose (backend/src/lib/bodyTypes.ts). They replace the default blocky body; the head stays
// ours and sits on the torso's neck attachment. Nothing here knows a bundle: any part set with the same 14 names draws.
//
// Clothing: the parts' own UVs are Roblox's R15 atlas, not the 585x559 classic template the shirts and pants are drawn on. So
// every vertex gets template coordinates by projection, the way a classic template wraps a box: a vertex on the sides of a limb
// goes round the limb's bounding rectangle (right | front | left | back cells, in the template's own order), a vertex on the end
// caps takes the top / bottom cell, and the vertical position along the whole limb (torso, arm or leg: all its parts together)
// picks the row. Parts of one limb share that box, so a pattern runs on across the elbow or the waist.
export interface BodyTypeItem {
  itemType: "body";
  neck: [number, number, number];
  attachments: Record<string, [number, number, number]>;
  parts: Array<{ name: string; kind: "torso" | "armR" | "armL" | "legR" | "legL"; mesh: PackedMesh }>;
}

interface LimbBox { cx: number; cz: number; w: number; d: number; yTop: number; yBot: number }

const CAP_BAND = 0.1; // share of a limb's height at either end where a face turned up/down uses the top/bottom cell
const CAP_NORMAL = 0.8; // how far up/down a face must point for that

/** Where a point round the limb falls on the template's side strip, 0..4: right 0-1, front 1-2, left 2-3, back 3-4. */
function sidePosition(dx: number, dz: number, w: number, d: number): number {
  const sx = Math.abs(dx) / (w / 2), sz = Math.abs(dz) / (d / 2);
  if (sx >= sz) {
    const z = sx > 1e-9 ? dz / sx : 0; // the point pushed out onto the rectangle's edge
    return dx >= 0 ? (d / 2 - z) / d : 2 + (z + d / 2) / d;
  }
  const x = dx / sz;
  return dz < 0 ? 1 + (w / 2 - x) / w : 3 + (x + w / 2) / w;
}

/** The part's geometry with template UVs (one cell per triangle, so a triangle never straddles two cells). */
function projectTemplateUVs(src: THREE.BufferGeometry, slot: Slot, box: LimbBox): THREE.BufferGeometry {
  const geo = src.toNonIndexed();
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const nor = geo.getAttribute("normal") as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const cells: Rect[] = [slot.right, slot.front, slot.left, slot.back];
  const height = Math.max(box.yTop - box.yBot, 1e-6);
  const put = (i: number, rect: Rect, u: number, t: number) => {
    uv[i * 2] = (rect[0] + THREE.MathUtils.clamp(u, 0, 1) * rect[2]) / TW;
    uv[i * 2 + 1] = 1 - (rect[1] + THREE.MathUtils.clamp(t, 0, 1) * rect[3]) / TH;
  };
  for (let tri = 0; tri < pos.count; tri += 3) {
    const gy = (pos.getY(tri) + pos.getY(tri + 1) + pos.getY(tri + 2)) / 3;
    const ny = (nor.getY(tri) + nor.getY(tri + 1) + nor.getY(tri + 2)) / 3;
    const nearTop = gy > box.yTop - height * CAP_BAND, nearBottom = gy < box.yBot + height * CAP_BAND;
    if ((ny > CAP_NORMAL && nearTop) || (ny < -CAP_NORMAL && nearBottom)) {
      // End cap: planar, with the front edge toward the front cell (so the cap continues the front's picture).
      const rect = ny > 0 ? slot.top : slot.bottom;
      for (let k = 0; k < 3; k++) {
        const dx = pos.getX(tri + k) - box.cx, dz = pos.getZ(tri + k) - box.cz;
        put(tri + k, rect, 0.5 - dx / box.w, ny > 0 ? 0.5 - dz / box.d : 0.5 + dz / box.d);
      }
      continue;
    }
    const gx = (pos.getX(tri) + pos.getX(tri + 1) + pos.getX(tri + 2)) / 3 - box.cx;
    const gz = (pos.getZ(tri) + pos.getZ(tri + 1) + pos.getZ(tri + 2)) / 3 - box.cz;
    const centroid = sidePosition(gx, gz, box.w, box.d);
    const cell = Math.min(3, Math.floor(centroid));
    for (let k = 0; k < 3; k++) {
      let p = sidePosition(pos.getX(tri + k) - box.cx, pos.getZ(tri + k) - box.cz, box.w, box.d);
      if (p - centroid > 2) p -= 4; else if (centroid - p > 2) p += 4; // a triangle across the strip's seam stays in one cell
      put(tri + k, cells[cell], p - cell, (box.yTop - pos.getY(tri + k)) / height);
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

interface BuiltBody {
  meshes: THREE.Mesh[];
  /** Accessory attachment points in body space (see BodyTypeItem.attachments), feet on y = 0. */
  attach: Record<string, [number, number, number]>;
  /** Where the head's centre goes: half a stud above the torso's neck attachment, as in the default body. */
  headCenter: THREE.Vector3;
}

const BODY_PART_NAMES = new Set<string>(PARTS.filter((p) => p.kind !== "head").map((p) => p.name));

/** The drawable parts of a body type, or null when the item is incomplete (the default body is then drawn instead). */
function buildBodyParts(item: BodyTypeItem, matFor: (kind: "torso" | "arm" | "leg") => THREE.Material): BuiltBody | null {
  const parts = (item.parts ?? []).filter((p) => p?.mesh && BODY_PART_NAMES.has(p.name));
  if (parts.length < BODY_PART_NAMES.size || !Array.isArray(item.neck)) return null;

  const geos = parts.map((p) => {
    const m = unpackMesh(p.mesh);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
    geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
    geo.computeBoundingBox();
    return geo;
  });

  const all = new THREE.Box3();
  const limb = new Map<string, THREE.Box3>();
  parts.forEach((p, i) => {
    all.union(geos[i].boundingBox!);
    limb.set(p.kind, (limb.get(p.kind) ?? new THREE.Box3()).union(geos[i].boundingBox!));
  });
  const boxOf = (kind: string): LimbBox => {
    const b = limb.get(kind)!;
    return { cx: (b.min.x + b.max.x) / 2, cz: (b.min.z + b.max.z) / 2, w: b.max.x - b.min.x, d: b.max.z - b.min.z, yTop: b.max.y, yBot: b.min.y };
  };
  const dy = -all.min.y; // stand the feet on y = 0, like the default body

  const meshes = parts.map((p, i) => {
    const geo = projectTemplateUVs(geos[i], TEMPLATE[p.kind], boxOf(p.kind));
    geos[i].dispose();
    geo.translate(0, dy, 0);
    geo.computeBoundingBox();
    const c = geo.boundingBox!.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -c.y, -c.z); // a part sits at its own centre, as the default boxes do
    const mesh = new THREE.Mesh(geo, matFor(p.kind === "torso" ? "torso" : p.kind.startsWith("arm") ? "arm" : "leg"));
    mesh.position.copy(c);
    mesh.name = p.name;
    return mesh;
  });

  const attach: Record<string, [number, number, number]> = {};
  for (const [name, a] of Object.entries(item.attachments ?? {})) {
    if (Array.isArray(a) && a.length === 3) attach[name] = [a[0], a[1] + dy, a[2]];
  }
  return { meshes, attach, headCenter: new THREE.Vector3(item.neck[0], item.neck[1] + dy + 0.5, item.neck[2]) };
}

// ─── Accessories ─────────────────────────────────────────────────────────
async function buildAccessory(
  item: AccessoryItem, parts: Map<PartName, THREE.Mesh>, hasFace: boolean, bodyAttach?: Record<string, [number, number, number]>,
): Promise<THREE.Object3D> {
  const m = item.mesh ? unpackMesh(item.mesh) : { positions: item.positions ?? [], normals: item.normals ?? [], uvs: item.uvs ?? [], indices: item.indices ?? [] };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(m.positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(m.normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(m.uvs, 2));
  if (m.indices.length > 0) geo.setIndex(new THREE.Uint32BufferAttribute(m.indices, 1));

  let mat: THREE.Material;
  let textureImage: HTMLImageElement | null = null;
  if (item.textureDataUrl) {
    textureImage = await loadImage(item.textureDataUrl);
    const tex = new THREE.Texture(textureImage);
    tex.colorSpace = THREE.SRGBColorSpace;
    // Roblox mesh UVs have V measured from the bottom (OBJ convention); three's default flipY=true matches that.
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
  } else {
    mat = new THREE.MeshLambertMaterial({ color: 0xcccccc, side: THREE.DoubleSide });
  }

  // SpecialMesh: vertex_in_handle = vertex * Scale + Offset
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.fromArray(item.scale);
  mesh.position.fromArray(item.offset);

  // Handle world = AttachmentWorld * inverse(AttachmentCFrameInHandle)
  const [partName, local] = ATTACHMENTS[item.attachmentName || ""] ?? ATTACHMENTS.HairAttachment;
  const part = parts.get(partName)!;
  // A body type brings its own attachment points (the neck, front, back, shoulders and waist of ITS body); otherwise the
  // default body's fixed offsets from the part are used. The head's points always come from our own head.
  const given = partName === "Head" ? undefined : bodyAttach?.[item.attachmentName || ""];
  const attachWorld = given
    ? new THREE.Matrix4().makeTranslation(given[0], given[1], given[2])
    : new THREE.Matrix4().makeTranslation(part.position.x + local[0], part.position.y + local[1], part.position.z + local[2]);
  const cf = item.accessoryCFrame ?? [0, 0, 0];
  const cfMat = new THREE.Matrix4().makeTranslation(cf[0], cf[1], cf[2]);
  if (cf.length >= 12) {
    cfMat.set(cf[3], cf[4], cf[5], cf[0], cf[6], cf[7], cf[8], cf[1], cf[9], cf[10], cf[11], cf[2], 0, 0, 0, 1);
  }
  const handle = new THREE.Group();
  handle.add(mesh);
  handle.matrixAutoUpdate = false;
  handle.matrix.copy(attachWorld).multiply(cfMat.invert());

  // Hair: bake the placed mesh into body space (the mesh then carries no transform of its own), measure how far it stands off
  // the head and, if it is a head-hugging shell, pull it onto the head. With a face on, the hair also leaves the face window
  // clear (see clearFaceWindow).
  if (item.attachmentName === "HairAttachment" && partName === "Head") {
    mesh.updateMatrix();
    const placed = geo.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(handle.matrix, mesh.matrix));
    const center = part.position;
    placed.translate(-center.x, -center.y, -center.z); // head-local, so the head centre is the origin
    fitHairMesh(placed, mat); // leaves the mesh as placed when it is not a head-hugging shell
    const capGeo = buildHairCap(placed); // under-hair cap: no bare head showing through the gaps between strands
    if (capGeo) {
      const fallback = (mat as THREE.MeshLambertMaterial).color.clone().multiplyScalar(CAP_TONE);
      const cap = new THREE.Mesh(capGeo, new THREE.MeshLambertMaterial({ color: hairColorNearHead(placed, textureImage, fallback) }));
      cap.name = "HairCap";
      capGeo.translate(center.x, center.y, center.z);
      handle.add(cap);
    }
    placed.translate(center.x, center.y, center.z);
    mesh.geometry.dispose();
    mesh.geometry = placed;
    mesh.position.set(0, 0, 0);
    mesh.scale.set(1, 1, 1);
    handle.matrix.identity();
    if (hasFace) clearFaceWindow(mat as THREE.MeshLambertMaterial, center);
  }
  return handle;
}

// ─── Public API ──────────────────────────────────────────────────────────
export interface AvatarModel {
  /** Rotated so the avatar's front faces +Z; centred on the origin. Add this to a scene. */
  pivot: THREE.Group;
  /** Extents of everything (accessories included) for camera fitting. */
  size: THREE.Vector3;
  /** Largest horizontal distance from the vertical axis (for any orbit angle). */
  radiusXZ: number;
  /** Where the head is in scene space (the model is centred, so this is relative to the origin), for the head/bust shot.
   *  `top`/`bottom`/`halfWidth` include everything worn on the head (hair, hats, ears, face accessories). */
  head: { center: THREE.Vector3; size: number; top: number; bottom: number; halfWidth: number };
}

/** Free GPU resources (geometries, materials, textures) of everything in a scene. */
export function disposeScene(scene: THREE.Scene) {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const mat of mats) {
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      mat.dispose();
    }
  });
}

export async function buildAvatar(data: CustomAvatarData): Promise<AvatarModel> {
  const skin = data.skinColor || "#F5D0C5"; // the server always sends one; this is the light default if it ever does not
  const items = (data.items || []).filter(Boolean) as Array<Record<string, any>>;
  const shirt = items.find((i) => i.itemType === "shirt" && i.templateDataUrl)?.templateDataUrl as string | undefined;
  const pants = items.find((i) => i.itemType === "pants" && i.templateDataUrl)?.templateDataUrl as string | undefined;

  // Shirt covers torso + arms, pants cover torso + legs. Both templates reuse the same pixel slots
  // for arms and legs, so they must NOT be composited onto the same limb.
  const mats = {
    torso: new THREE.MeshLambertMaterial({ map: await composeSheet(skin, [pants, shirt]) }),
    arm: new THREE.MeshLambertMaterial({ map: await composeSheet(skin, [shirt]) }),
    leg: new THREE.MeshLambertMaterial({ map: await composeSheet(skin, [pants]) }),
  };
  const headMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(skin) });

  const body = new THREE.Group();
  const parts = new Map<PartName, THREE.Mesh>();
  // A body type (itemType "body") replaces the blocky body parts; an item that is incomplete leaves the default body.
  const bodyItem = items.find((i) => i.itemType === "body") as unknown as BodyTypeItem | undefined;
  const bodyType = bodyItem ? buildBodyParts(bodyItem, (k) => mats[k]) : null;
  for (const p of PARTS) {
    if (bodyType && p.kind !== "head") continue;
    const geo = p.kind === "head" ? classicHeadGeometry() : new THREE.BoxGeometry(p.w, p.h, p.d);
    if (p.kind !== "head") setFaceUVs(geo, TEMPLATE[p.kind], p.seg);
    const mat = p.kind === "head" ? headMat : p.kind === "torso" ? mats.torso : p.kind.startsWith("arm") ? mats.arm : mats.leg;
    const mesh = new THREE.Mesh(geo, mat);
    if (bodyType && p.kind === "head") mesh.position.copy(bodyType.headCenter);
    else mesh.position.set(p.x, p.yTop - p.h / 2, 0);
    mesh.name = p.name;
    body.add(mesh);
    parts.set(p.name, mesh);
  }
  if (bodyType) {
    for (const mesh of bodyType.meshes) {
      body.add(mesh);
      parts.set(mesh.name as PartName, mesh);
    }
  }

  const hasFace = items.some((i) => i.itemType === "face_decal" && i.decalDataUrl);
  const headGear: THREE.Object3D[] = []; // accessories attached to the head, to frame the head/bust shot around them
  for (const item of items) {
    if (item.itemType === "face_decal" && item.decalDataUrl) {
      const tex = new THREE.Texture(await loadImage(item.decalDataUrl as string));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      // The head is round, so a flat plane would float off it. Segment the plane and move each vertex onto the head
      // surface (round the cylinder and over the rims by arc length, see headFrontPoint)
      // with a small offset so the decal neither floats nor clips.
      const geo = new THREE.PlaneGeometry(HEAD_S, HEAD_S, 24, 24);
      const gp = geo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < gp.count; i++) {
        const [x, y, z] = headFrontPoint(gp.getX(i), gp.getY(i), DECAL_OFFSET);
        gp.setXYZ(i, x, y, z);
      }
      gp.needsUpdate = true;
      geo.computeVertexNormals();
      const plane = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
      );
      plane.rotation.y = Math.PI; // the wrapped patch faces +Z by default; head front is -Z
      parts.get("Head")!.add(plane);
    } else if (item.itemType === "accessory" && (item.positions || item.mesh)) {
      const handle = await buildAccessory(item as unknown as AccessoryItem, parts, hasFace, bodyType?.attach);
      body.add(handle);
      if ((ATTACHMENTS[(item.attachmentName as string) || ""] ?? ATTACHMENTS.HairAttachment)[0] === "Head") headGear.push(handle);
    }
  }

  // Centre on the origin, then spin 180° about Y so the front (-Z) faces the +Z camera.
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  body.position.sub(center);
  const pivot = new THREE.Group();
  pivot.rotation.y = Math.PI;
  pivot.add(body);

  const radiusXZ = Math.max(
    Math.hypot(box.min.x - center.x, box.min.z - center.z),
    Math.hypot(box.max.x - center.x, box.max.z - center.z),
    Math.hypot(box.min.x - center.x, box.max.z - center.z),
    Math.hypot(box.max.x - center.x, box.min.z - center.z),
  );
  pivot.updateMatrixWorld(true);
  const headBox = new THREE.Box3().setFromObject(parts.get("Head")!);
  const gearBox = headBox.clone();
  for (const gear of headGear) gearBox.union(new THREE.Box3().setFromObject(gear));
  const headCenter = headBox.getCenter(new THREE.Vector3());
  const head = {
    center: headCenter,
    size: headBox.getSize(new THREE.Vector3()).y,
    top: gearBox.max.y,
    bottom: gearBox.min.y,
    halfWidth: Math.max(Math.abs(gearBox.max.x - headCenter.x), Math.abs(gearBox.min.x - headCenter.x)),
  };
  return { pivot, size, radiusXZ, head };
}

export function createAvatarScene(model: AvatarModel): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1a1a); // matches the page background
  scene.add(new THREE.AmbientLight(0xffffff, 1.8));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(2, 4, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.8);
  fill.position.set(-3, 1, -2);
  scene.add(fill);
  const back = new THREE.DirectionalLight(0xffffff, 0.8); // so the back view isn't lit only by ambient
  back.position.set(0, 2, -4);
  scene.add(back);
  scene.add(model.pivot);
  return scene;
}

/** Camera distance at which the whole model (hair included) fits with `margin` to spare, from any orbit angle. */
export function fitDistance(model: AvatarModel, fovDeg: number, aspect: number, margin = 1.18): number {
  const tanV = Math.tan((fovDeg * DEG) / 2);
  const tanH = tanV * aspect;
  const halfH = model.size.y / 2;
  // Nearest surface is up to radiusXZ closer than the pivot, so push back by that much.
  const dV = (halfH * margin) / tanV + model.radiusXZ;
  const dH = (model.radiusXZ * margin) / tanH + model.radiusXZ;
  return Math.max(dV, dH);
}

/** theta: 0 = camera in front (+Z), +θ orbits toward the avatar's left (+X). phi: polar angle, 90° = level. */
export function orbitCamera(camera: THREE.PerspectiveCamera, theta: number, phi: number, radius: number) {
  camera.position.set(
    radius * Math.sin(phi) * Math.sin(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.cos(theta),
  );
  camera.lookAt(0, 0, 0);
}
