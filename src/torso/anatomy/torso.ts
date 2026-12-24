/**
 * The shapes of a reference adult, lying on the back and breathing quietly. In mm: x runs to the
 * person's left, y up, z to the front, with the middle of the second lumbar vertebra (L2) at 0, 0, 0.
 * The numbers and where they come from are in ideas/organs-3d.md.
 */
import { below, blend, bothSides, curve, drum, ellipsoid, grow, loft, lerp, overlap, polyline, shell, tube, union, without, type Shape, type Vec3, type Vec4 } from './shape';

/** Middle of each vertebra: name, height, front-to-back position, half its own height. */
export const VERTEBRAE = [
  ['T1', 336, -16, 8.4], ['T2', 316.5, -24, 9.1], ['T3', 296, -30, 9.4], ['T4', 275, -34, 9.6], ['T5', 253, -36, 9.8], ['T6', 230.5, -36, 10],
  ['T7', 207, -34, 10.2], ['T8', 182.5, -31, 10.6], ['T9', 156.5, -26, 11], ['T10', 129, -20, 11.6], ['T11', 100, -14, 12.2], ['T12', 69, -8, 12.8],
  ['L1', 36, -3, 13.4], ['L2', 0, 0, 13.8], ['L3', -37, 2, 13.9], ['L4', -74, 1, 13.7], ['L5', -110, -4, 12.6],
] as const;

/** Skin, from the hips to the neck. */
export const SKIN = loft([
  [-265, 172, 104, 2], [-230, 176, 109, 4], [-190, 176, 113, 7], [-130, 168, 111, 14], [-60, 153, 106, 26], [0, 149, 107.5, 27.5], [60, 151, 108, 24],
  [100, 154, 110, 18], [150, 160, 112, 12], [207, 166, 112, 5], [255, 168, 103, -2], [290, 160, 88, -8], [315, 132, 74, -13], [335, 96, 64, -16], [360, 66, 58, -14], [395, 60, 58, -8],
]);
export const body: Shape = without(8,
  blend(24, SKIN, bothSides(ellipsoid([146, 282, -10], [44, 52, 46]))),
  ellipsoid([0, -52, 137], [6, 8, 9]), // belly button
);

/** The space inside the ribs and the belly wall. */
export const CAVITY = loft([
  [-245, 38, 40, 12], [-215, 58, 56, 24], [-170, 88, 64, 34], [-110, 116, 71, 37], [-60, 124, 74, 37], [0, 126, 77, 34], [60, 128, 86, 25], [100, 132, 90, 20],
  [150, 134, 90, 15], [207, 129, 84, 8], [260, 114, 72, 0], [300, 90, 56, -8], [330, 60, 38, -14], [350, 34, 24, -16],
]);
/** What lies under the diaphragm, as one double-domed solid. */
export const DOME: Shape = blend(40, ellipsoid([-66, 38, 24], [84, 117, 82]), ellipsoid([66, 32, 22], [82, 108, 82]), ellipsoid([0, 40, 26], [60, 96, 76]));

// Bones

/** Thoracic and lumbar vertebrae differ mostly in size; `t` runs from 0 at T1 to 1 at L5. */
const vertebra = ([, y, z, half]: (typeof VERTEBRAE)[number], index: number): Shape => {
  const t = index / (VERTEBRAE.length - 1);
  const wide = lerp(14, 25, t), deep = lerp(9, 18, t);
  const back = z - deep;
  const lumbar = index >= 12;
  const slope = lumbar ? -6 : -24; // spines of the chest point down like roof tiles
  return union(
    drum([0, y, z], [wide, half, deep], 4),
    bothSides(polyline([[wide * 0.6, y + 3, back + 3, 5], [11, y + 1, back - 14, 4.5], [0, y - 2, back - 21, 5]])), // ring around the cord
    polyline([[0, y - 2, back - 21, 4.5], [0, y + slope, back - (lumbar ? 45 : 40), lumbar ? 5 : 3.6]]), // the bumps you can feel
    bothSides(polyline([[11, y + 2, back - 12, 5], [lumbar ? 42 : 32, y + 3, back - (lumbar ? 16 : 24), 3.6]])),
  );
};
export const discs: Shape = union(
  ...VERTEBRAE.slice(1).map(([, y, z, half], i) => {
    const [, above, aboveZ, aboveHalf] = VERTEBRAE[i];
    const t = (i + 0.5) / (VERTEBRAE.length - 1);
    const low = y + half, high = above - aboveHalf;
    return drum([0, (low + high) / 2, (z + aboveZ) / 2], [lerp(14, 25, t) - 1.5, (high - low) / 2 + 1.5, lerp(9, 18, t) - 1.5], 1);
  }),
);
export const spine: Shape = union(...VERTEBRAE.map(vertebra), discs, drum([0, 356, -11], [13, 8, 8], 3), drum([0, 376, -8], [12.5, 8, 8], 3), drum([0, -129, -11], [23, 8, 16], 3));

/** Where each rib's bone ends: height, and degrees round from straight back. Then where its cartilage meets the breastbone. */
const RIB_ENDS: readonly (readonly [number, number, number?])[] = [
  [303, 142, 296], [282, 152, 268], [256, 155, 246], [226, 153, 227], [196, 149, 209], [167, 143, 194], [140, 136, 180], [116, 126], [94, 116], [70, 104], [42, 82], [22, 57],
];
const ribPath = (index: number): Vec4[] => {
  const [, y, z] = VERTEBRAE[index];
  const [endY, endAngle, joint] = RIB_ENDS[index];
  const r = index === 0 || index === 11 ? 4.6 : 5.2;
  const path: Vec4[] = [[15, y + 7, z - 14, 4.5]];
  const from = index < 2 ? 42 : 26;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    path.push([...CAVITY.surface(lerp(y + 3, endY, t ** 1.15), lerp(from, endAngle, t), 6), index > 9 && i > 6 ? r - (i - 6) * 0.7 : r]);
  }
  if (joint) path.push([...CAVITY.surface(lerp(endY, joint, 0.45) - 2, lerp(endAngle, 172, 0.5), 7), 5], [11, joint, CAVITY.surface(joint, 180)[2] + 8, 4.5]);
  else if (index < 10) { // the cartilage of ribs 8 to 10 joins the rib above
    const [aboveY, aboveAngle] = RIB_ENDS[index - 1];
    path.push([...CAVITY.surface(aboveY + 2, aboveAngle + 9, 7), 4.5]);
  }
  return path;
};
const breastbone = (y: number): Vec4 => [y > 262 ? 11 : 6, y, CAVITY.surface(y, 180)[2] + 8, 6.5];
export const ribs: Shape = union(
  ...RIB_ENDS.map((_, i) => bothSides(tube(ribPath(i), 2))),
  bothSides(polyline([breastbone(302), breastbone(268), breastbone(230), breastbone(195), breastbone(160)])),
  polyline([[0, 160, CAVITY.surface(160, 180)[2] + 8, 5], [0, 134, CAVITY.surface(140, 180)[2] + 6, 3]]),
  bothSides(tube([[20, 304, 50, 6.5], [60, 312, 42, 5.5], [105, 316, 14, 5.5], [142, 312, -8, 6]])), // collarbones
);

/** Hip bones and sacrum. */
export const pelvis: Shape = union(
  bothSides(blend(12,
    ellipsoid([92, -120, 0], [6, 50, 62], [0.35, 1, 0.1], [0.8, -0.3, -0.5]), // the wing
    tube([[48, -112, -46, 9], [80, -80, -40, 7], [112, -76, -4, 6.5], [124, -98, 38, 6.5], [116, -124, 58, 6]]), // the crest your hands rest on
    ellipsoid([88, -186, 14], [24, 28, 27]),
    tube([[82, -180, 32, 11], [50, -192, 68, 7], [12, -204, 82, 8]]),
    tube([[78, -200, -2, 14], [62, -240, -14, 14], [36, -238, 34, 7], [12, -216, 78, 7]]),
  )),
  blend(14, // sacrum and tailbone
    tube([[0, -140, -28, 15], [0, -168, -46, 13], [0, -198, -58, 9], [0, -224, -58, 5.5], [0, -242, -47, 4]]),
    bothSides(tube([[26, -138, -30, 14], [20, -165, -46, 12], [10, -194, -57, 8]])),
    bothSides(ellipsoid([44, -136, -38], [14, 24, 13])),
  ),
  ellipsoid([0, -207, 82], [7, 17, 9]),
);

// Kidneys and the way out

const KIDNEY: Vec3 = [24, 55, 22]; // half of width, length, thickness
/** `side` is 1 for left and -1 for right. */
const kidney = (side: 1 | -1, c: Vec3, length: number) => {
  const up: Vec3 = [-0.24 * side, 0.88, -0.41]; // the top leans back and toward the spine
  const inward: Vec3 = [-0.82 * side, 0, 0.57]; // the hollow faces the spine and forward
  const toward = (d: number): Vec3 => [c[0] + inward[0] * d, c[1], c[2] + inward[2] * d];
  return {
    shape: without(8, ellipsoid(c, [KIDNEY[0], length, KIDNEY[2]], up, inward), ellipsoid(toward(26), [11, 15, 8], up, inward)),
    /** The fat-filled hollow where urine collects. */
    core: ellipsoid(toward(9), [14, 27, 8], up, inward),
  };
};
export const LEFT_KIDNEY: Vec3 = [64, 14, -6];
export const RIGHT_KIDNEY: Vec3 = [-64, 2, -5];
export const leftKidney = kidney(1, LEFT_KIDNEY, KIDNEY[1] + 0.8);
export const rightKidney = kidney(-1, RIGHT_KIDNEY, KIDNEY[1] - 0.6);

const ureter = (side: 1 | -1, top: number): Vec4[] => [
  [47 * side, top, 4, 5], [41 * side, top - 14, 9, 3.2], [37 * side, top - 40, 22, 2.4], [36 * side, -75, 29, 2.2], [37 * side, -112, 30, 2.2], [50 * side, -146, 12, 2.2],
  [58 * side, -180, 6, 2.2], [46 * side, -206, 16, 2.2], [24 * side, -212, 30, 2.2],
];
export const LEFT_URETER = ureter(1, 9);
export const RIGHT_URETER = ureter(-1, -3);
export const ureters: Shape = union(tube(LEFT_URETER), tube(RIGHT_URETER));
export const bladder: Shape = blend(20, ellipsoid([0, -192, 46], [42, 27, 33]), ellipsoid([0, -207, 40], [26, 20, 22]));

// Heart and large vessels

export const heart: Shape = blend(16,
  tube([[-6, 206, 22, 33], [22, 182, 42, 39], [44, 163, 56, 31], [60, 151, 64, 20]]),
  ellipsoid([-30, 188, 30], [25, 34, 27]),
);
/** Where the aorta splits, one branch for each leg. */
export const AORTA_FORK: Vec4 = [3, -70, 29, 5.5];
/** From the heart, over the arch and down to the fork. */
export const AORTA_PATH: readonly Vec4[] = [
    [2, 214, 36, 13], [-10, 238, 38, 13.5], [-6, 262, 26, 13], [8, 268, 6, 12], [22, 256, -10, 11.5], [25, 232, -13, 11], [24, 190, -10, 10.5], [16, 140, 0, 10], [7, 100, 12, 9.5],
    [4, 69, 20, 9], [4, 30, 26, 8.4], [4, 0, 28, 7.2], [4, -40, 30, 7], [3, -72, 29, 6.8],
];
/** To the left kidney and the right one, from the aorta. */
export const KIDNEY_ARTERIES: readonly (readonly Vec4[])[] = [[[6, 28, 24, 3.6], [26, 22, 17, 3.2], [45, 12, 4, 3]], [[0, 28, 22, 3.6], [-22, 20, 13, 3.2], [-45, 0, 3, 3]]];
export const aorta: Shape = union(
  tube(AORTA_PATH),
  tube([[-8, 262, 24, 6], [-14, 285, 18, 5.5], [-24, 312, 8, 5]]), // to the head and arms
  tube([[4, 268, 12, 5], [12, 295, 8, 4.5], [20, 330, 4, 4]]),
  tube([[14, 266, 2, 5], [26, 292, -2, 5], [40, 312, -4, 4.5]]),
  tube([AORTA_FORK, [18, -95, 29, 5], [38, -128, 22, 5], [62, -158, 38, 4.6], [84, -192, 62, 4.6]]), // to the legs
  tube([AORTA_FORK, [-12, -95, 32, 5], [-36, -128, 24, 5], [-62, -158, 38, 4.6], [-84, -192, 62, 4.6]]),
  ...KIDNEY_ARTERIES.map((path) => tube(path)),
);
/** Up to the heart, from the legs and belly and from the head and arms. */
export const CAVA_PATHS: readonly (readonly Vec4[])[] = [
  [[-17, -106, 22, 9.5], [-22, -72, 27, 10.5], [-24, 0, 28, 11], [-25, 50, 28, 11.5], [-25, 90, 26, 12], [-24, 126, 26, 12], [-25, 166, 28, 12]],
  [[-28, 282, 18, 9], [-30, 246, 24, 9.5], [-30, 214, 28, 10]],
];
/** From the left kidney and the right one. The left one crosses in front of the aorta. */
export const KIDNEY_VEINS: readonly (readonly Vec4[])[] = [[[46, 10, 12, 4.4], [26, 14, 30, 4.8], [2, 12, 42, 4.6], [-22, 10, 34, 5.5]], [[-46, -4, 10, 4.6], [-26, 8, 26, 5.5]]];
export const cava: Shape = union(
  ...[...CAVA_PATHS, ...KIDNEY_VEINS].map((path) => tube(path)),
  tube([[-17, -104, 22, 8], [-36, -132, 12, 6.5], [-58, -160, 26, 5.5], [-74, -190, 54, 5.5]]),
  tube([[-15, -106, 20, 8], [14, -118, 16, 6.5], [40, -140, 10, 6], [58, -162, 26, 5.5], [74, -190, 54, 5.5]]),
);

// Digestion

export const gallbladder: Shape = tube([[-34, 34, 50, 5], [-40, 24, 62, 9], [-48, 8, 76, 14], [-54, -4, 86, 14]]);
export const pancreas: Shape = tube([[-34, -14, 44, 10], [-32, 6, 48, 14.5], [-14, 20, 54, 12], [10, 30, 54, 10.5], [38, 40, 38, 11], [62, 52, 22, 10.5], [84, 62, 6, 9]]);
/** Without the food pipe, which is normally closed off. */
const stomachBag = blend(10,
  tube([[58, 108, 12, 27], [66, 92, 24, 33], [68, 66, 46, 32], [54, 36, 68, 27], [24, 16, 82, 20], [0, 22, 82, 15], [-18, 34, 74, 11]]),
  tube([[21, 117, 24, 8], [33, 103, 22, 9], [48, 98, 18, 12]]),
);
/** The way food takes from the food pipe to the way out. */
export const STOMACH_PATH: readonly Vec4[] = [[21, 119, 24, 7.5], [33, 104, 24, 9], [56, 90, 26, 24], [67, 66, 46, 30], [54, 36, 68, 27], [24, 16, 82, 20], [0, 22, 82, 15], [-20, 36, 72, 11]];
/** Room inside the stomach, for what you eat and drink. */
export const stomachRoom: Shape = grow(stomachBag, -3.5);
/** From the stomach up. It passes in front of the aorta just above the diaphragm, and beside it higher up. */
export const FOOD_PIPE: readonly Vec4[] = [[21, 119, 24, 7.5], [16, 134, 20, 7], [10, 152, 9, 7], [4, 172, -6, 6.5], [0, 198, -14, 6], [0, 220, -14, 6.5], [0, 250, -13, 7], [0, 320, -4, 7], [0, 380, 10, 7]];
/** Where bile and pancreas juice come in, on the inner side of the duodenum. */
const PAPILLA: Vec4 = [-44, -4, 39, 1.8];
/** From the gallbladder and the liver, through the head of the pancreas, into the duodenum. */
export const BILE_DUCTS: readonly (readonly Vec4[])[] = [
  [[-34, 33, 50, 1.8], [-28, 27, 47, 1.8], [-27, 14, 42, 1.8], [-33, 3, 39, 1.8], PAPILLA],
  [[-24, 66, 38, 1.8], [-25, 46, 42, 1.8], [-27, 26, 46, 1.8]],
];
/** Along the whole pancreas. */
export const PANCREAS_DUCT: readonly Vec4[] = [[84, 62, 6, 1.4], [62, 52, 22, 1.6], [38, 40, 38, 1.8], [10, 30, 54, 1.8], [-14, 18, 54, 1.8], [-30, 2, 46, 1.8], PAPILLA];
export const stomach: Shape = union(
  stomachBag,
  tube(FOOD_PIPE),
);
export const spleen: Shape = overlap(6, ellipsoid([95, 86, -28], [35, 56, 45], [-0.25, 1, -0.3], [1, 0.2, -0.5]), overlap(4, grow(DOME, -4), grow(CAVITY, -3)));
/** The hollow at the back of the liver, for the vena cava and the spine. The vein lies in it, open to the back. */
const liverGroove = tube([[-8, 20, -4, 27], [-8, 90, -5, 27], [-10, 165, -4, 27]]);
export const liver: Shape = without(8, overlap(18,
  overlap(8, blend(26, ellipsoid([-66, 58, 18], [88, 104, 90]), ellipsoid([4, 100, 50], [66, 40, 46])), overlap(6, grow(DOME, -4), grow(CAVITY, -3))),
  below([0.7, -1, -0.45], -67),
), liverGroove);

/** Pouches along the colon: points about 9 mm apart, two wide and then two narrow. */
const pouched = (points: readonly Vec4[]) => {
  const path: Vec4[] = [points[0]];
  for (const p of curve(points, 16)) {
    const last = path[path.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) >= 9) path.push(p);
  }
  return polyline(path.map(([x, y, z, r], i): Vec4 => [x, y, z, r * (i % 4 < 2 ? 1.06 : 0.9)]));
};
export const COLON_PATH: readonly Vec4[] = [
  [-86, -128, 48, 25], [-98, -100, 38, 26], [-101, -62, 28, 23], [-98, -30, 34, 22], [-86, -18, 58, 20], [-56, -34, 82, 19], [-14, -48, 91, 19], [32, -40, 90, 18], [70, -8, 78, 18],
  [96, 34, 40, 18], [106, 36, 10, 17], [108, 4, 0, 15], [106, -50, 11, 14], [97, -98, 32, 14], [82, -132, 46, 15], [52, -138, 40, 16], [24, -150, 14, 16], [2, -178, -14, 17], [0, -214, -22, 17], [0, -244, -4, 11],
];
export const colon: Shape = pouched(COLON_PATH);
/** Folded back and forth, in two layers. Real loops are about ten times longer and never lie this neatly. */
const loops = (): Vec4[] => {
  const points: Vec4[] = [];
  const rows = [[-79, 88], [-72, 60], [-100, 60], [-100, 88], [-128, 84], [-128, 58], [-153, 74]] as const;
  rows.forEach(([y, z], row) => {
    const wide = [70, 74, 60, 64, 62, 47, 48][row];
    for (let i = 0; i <= 6; i++) {
      const x = (row % 2 ? -1 : 1) * lerp(wide, -wide, i / 6);
      points.push([x, y + 8 * Math.sin(i * 2.3 + row * 1.7), z + 5 * Math.cos(i * 1.9 + row * 2.6), 11.8]);
    }
  });
  return points;
};
/** The first part, bent around the head of the pancreas. */
export const DUODENUM_PATH: readonly Vec4[] = [[-20, 36, 72, 11], [-34, 49, 58, 11], [-52, 38, 40, 12], [-55, 8, 38, 13], [-52, -24, 40, 13], [-30, -40, 45, 12], [4, -40, 49, 11], [28, -18, 48, 11]];
/** The rest, down to where it joins the large intestine. */
export const SMALL_INTESTINE_PATH: readonly Vec4[] = [
  [28, -18, 48, 11], [36, -6, 58, 11], [64, -14, 54, 11.5], [80, -30, 48, 11.5], [58, -40, 46, 11.5], [26, -34, 58, 11.5], [-4, -20, 66, 11.5], [-30, -14, 66, 11.5], [-24, 4, 70, 11], [6, -9, 73, 11], [38, -14, 64, 11], [62, -40, 58, 11.5],
  ...loops(), [-62, -149, 72, 10.5], [-71, -142, 66, 9],
];
export const smallIntestine: Shape = union(tube(DUODENUM_PATH), tube(SMALL_INTESTINE_PATH, 3));

// Breathing

/** It bends a little to the right, around the arch of the aorta. */
export const WINDPIPE_PATH: readonly Vec4[] = [[0, 382, 28, 8.5], [0, 320, 14, 8.5], [-9, 285, 5, 8.5], [-13, 252, 0, 8.5]];
/** Its branches to the right lung and the left one. */
export const BRANCH_PATHS: readonly (readonly Vec4[])[] = [
  [[-13, 254, 0, 7], [-28, 236, -2, 6.5], [-46, 218, -6, 5]],
  [[-13, 254, 0, 7], [4, 240, 3, 6], [27, 226, 9, 5.5], [50, 216, 3, 5]],
];
export const windpipe: Shape = union(tube(WINDPIPE_PATH), ...BRANCH_PATHS.map((path) => tube(path)));
export const lungs: Shape = overlap(16,
  without(16, // the notch that leaves the heart uncovered
    without(16, overlap(30, grow(CAVITY, -3), bothSides(below([-1, 0, 0], -10))), grow(DOME, 4.5)),
    ellipsoid([22, 172, 94], [46, 44, 34]),
  ),
  below([0, -1, 0.2], -78),
);
export const diaphragm: Shape = overlap(3, overlap(4, shell(DOME, 4), grow(CAVITY, -0.5)), below([0, -1, 0.5], -46));

// Muscles of the back

export const muscles: Shape = overlap(4, grow(body, -14), bothSides(union(
  tube([[14, 78, 6, 5], [27, 36, -2, 12], [34, -20, -4, 18], [44, -80, 4, 21], [64, -130, 22, 21], [84, -184, 52, 17], [92, -230, 50, 13]]), // psoas
  ellipsoid([72, -18, -47], [22, 66, 9], [0.12, 1, 0.12]), // quadratus lumborum
  tube([[24, 330, -62, 9], [28, 250, -92, 10], [30, 190, -94, 12], [32, 100, -77, 15], [33, 40, -58, 19], [32, -30, -55, 20], [28, -100, -62, 18], [22, -165, -78, 8]]), // long muscles beside the spine
)));
