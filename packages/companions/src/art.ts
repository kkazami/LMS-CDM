/**
 * Layered vector art for the ICS companions, drawn on a 128×128 canvas.
 * Renderers draw, in order: back → arms → feet → body (+ clipped patches,
 * outline) → mid → face → front → overlay. Faces are generated so every companion
 * can blink, smile, squint, sleep and talk with the same animation code.
 */
import { cloud, ellipse, heart, leaf, mirror, smooth, smoothOpen, sparkle, star, type Point } from "./geometry";
import type { CompanionId } from "./catalog";

export const INK = "#3A2C2C";
export const CHEEK = "#F5A9B0";
export const VIEWBOX = 128;

export interface Shape {
  d: string;
  /** "none" for stroke-only lines. */
  fill: string;
  /** Defaults to the ink outline; null for no outline. */
  stroke?: string | null;
  strokeWidth?: number;
  opacity?: number;
  /** Clip to the companion's body outline (used for markings). */
  clip?: boolean;
}

export interface Arm {
  shapes: Shape[];
  /** Rotation origin for waves. */
  pivot: Point;
}

export type EyeState = "open" | "closed" | "happy" | "squint" | "sleepy" | "surprised" | "worried";
export type MouthState = "cat" | "smile" | "open" | "o" | "flat";

export interface FaceAnchor {
  x: number;
  y: number;
  eyeGap: number;
  eyeSize?: number;
  mouthY: number;
  cheekY: number;
  cheekGap: number;
  /** The resting mouth. */
  mouth: MouthState;
  /** Companions with a beak never draw a mouth. */
  beak?: boolean;
}

export interface CompanionArt {
  /** Body outline; also the clip path for markings. */
  base: string;
  back: Shape[];
  armL?: Arm;
  armR?: Arm;
  feet: Shape[];
  body: Shape[];
  /** Drawn over the body but under the face (face openings, bellies). */
  mid?: Shape[];
  face: FaceAnchor;
  front: Shape[];
  overlay?: Shape[];
  /** Where effects (hearts, sparkles, zzz) start, in canvas units. */
  fxOrigin: Point;
}

const line = (d: string, width = 2.4, stroke = INK): Shape => ({ d, fill: "none", stroke, strokeWidth: width });
const fillOnly = (d: string, fill: string, opacity?: number): Shape => ({ d, fill, stroke: null, opacity });
const outlined = (d: string, fill: string, strokeWidth = 3.2): Shape => ({ d, fill, strokeWidth });

function bodyLayers(base: string, fill: string, markings: Shape[] = []): Shape[] {
  if (!markings.length) return [outlined(base, fill)];
  return [fillOnly(base, fill), ...markings.map((m) => ({ ...m, clip: true, stroke: null })), { d: base, fill: "none", strokeWidth: 3.2 }];
}

function nubArms(left: Point, right: Point, fill: string, rx = 8, ry = 10): { armL: Arm; armR: Arm } {
  return {
    armL: { shapes: [outlined(ellipse(left[0], left[1], rx, ry), fill, 2.8)], pivot: [left[0] + rx * 0.7, left[1] - ry * 0.6] },
    armR: { shapes: [outlined(ellipse(right[0], right[1], rx, ry), fill, 2.8)], pivot: [right[0] - rx * 0.7, right[1] - ry * 0.6] },
  };
}

const feet = (fill: string, y = 112, gap = 20, rx = 11, ry = 6): Shape[] => [
  outlined(ellipse(64 - gap, y, rx, ry), fill, 2.8),
  outlined(ellipse(64 + gap, y, rx, ry), fill, 2.8),
];

function sprout(baseY: number, x = 64, leafColor = "#9CC48A", height = 12): Shape[] {
  const top = baseY - height;
  return [
    line(`M${x} ${baseY + 4} Q${x - 1} ${baseY - height / 2} ${x} ${top}`, 3),
    outlined(leaf([x, top + 1], [x - 18, top - 8], 8), leafColor, 2.6),
    outlined(leaf([x, top + 1], [x + 19, top - 10], 9), leafColor, 2.6),
  ];
}

// ---------------------------------------------------------------- Pompom
const pompomBody: Point[] = [[64, 34], [90, 38], [108, 56], [112, 82], [104, 104], [84, 113], [64, 114], [44, 113], [24, 104], [16, 82], [20, 56], [38, 38]];
const pompom: CompanionArt = (() => {
  const base = smooth(pompomBody);
  const fill = "#FBF1E6";
  return {
    base,
    back: [
      outlined(smooth([[44, 44], [46, 28], [55, 20], [64, 17], [73, 20], [82, 28], [84, 44]], 0.9), fill),
      line("M55 23 Q59 30 59 38", 2.2),
      line("M64 19 L64 36", 2.2),
      line("M73 23 Q69 30 69 38", 2.2),
    ],
    ...nubArms([18, 80], [110, 80], fill),
    feet: feet(fill),
    body: bodyLayers(base, fill),
    face: { x: 64, y: 66, eyeGap: 21, mouthY: 75, cheekY: 77, cheekGap: 33, mouth: "open" },
    front: [],
    fxOrigin: [96, 30],
  };
})();

// ---------------------------------------------------------------- Mochino
const mochino: CompanionArt = (() => {
  const base = cloud(64, 76, 48, 38, 12, 0.72);
  const fill = "#FFFCF6";
  return {
    base,
    back: sprout(40, 64, "#A3C98E"),
    ...nubArms([19, 88], [109, 88], fill, 7, 8),
    feet: feet(fill, 112, 18, 10, 5),
    body: bodyLayers(base, fill),
    face: { x: 64, y: 74, eyeGap: 19, mouthY: 81, cheekY: 83, cheekGap: 31, mouth: "cat" },
    front: [],
    fxOrigin: [94, 34],
  };
})();

// ---------------------------------------------------------------- Sproutty
const sprouttyBody: Point[] = [[64, 32], [88, 36], [104, 52], [108, 76], [104, 98], [88, 110], [64, 113], [40, 110], [24, 98], [20, 76], [24, 52], [40, 36]];
const sproutty: CompanionArt = (() => {
  const base = smooth(sprouttyBody);
  const fill = "#FBF2E2";
  let collar = "M13 82 Q64 66 115 82 L115 89";
  const scallops = 6;
  for (let i = 1; i <= scallops; i++) {
    const x = 115 - (102 / scallops) * i;
    collar += ` A9.6 9.6 0 0 1 ${x.toFixed(2)} 89`;
  }
  collar += " Z";
  return {
    base,
    back: sprout(34, 64, "#9CC48A", 13),
    ...nubArms([19, 96], [109, 96], fill, 7, 8),
    feet: feet(fill),
    body: bodyLayers(base, fill),
    face: { x: 64, y: 58, eyeGap: 20, mouthY: 66, cheekY: 67, cheekGap: 31, mouth: "open" },
    front: [outlined(collar, "#A9C98A", 3)],
    fxOrigin: [98, 26],
  };
})();

// ---------------------------------------------------------------- Nyanko
const nyankoBody: Point[] = [[64, 36], [94, 40], [112, 62], [114, 88], [102, 108], [64, 114], [26, 108], [14, 88], [16, 62], [34, 40]];
const nyanko: CompanionArt = (() => {
  const base = smooth(nyankoBody);
  const fill = "#FFFDF9";
  const gray = "#9D9DA6";
  const earL: Point[] = [[20, 58], [22, 32], [28, 22], [52, 40]];
  return {
    base,
    back: [
      outlined(smooth([[24, 94], [8, 98], [3, 109], [11, 117], [22, 112], [30, 104]], 0.9), gray),
      outlined(smooth(earL, 0.75), gray),
      outlined(smooth(mirror(earL), 0.75), gray),
      fillOnly(smooth([[26, 40], [28, 30], [40, 40]], 0.6), "#F2B9BE", 0.9),
      fillOnly(smooth(mirror([[26, 40], [28, 30], [40, 40]]), 0.6), "#F2B9BE", 0.9),
    ],
    ...nubArms([20, 94], [108, 94], fill, 7, 8),
    feet: feet(fill, 113, 20, 10, 5),
    body: bodyLayers(base, fill, [
      { d: smooth([[6, 26], [122, 26], [122, 60], [100, 56], [84, 50], [72, 54], [64, 62], [56, 54], [44, 50], [28, 56], [6, 60]], 0.7), fill: gray },
    ]),
    face: { x: 64, y: 75, eyeGap: 24, mouthY: 81, cheekY: 83, cheekGap: 36, mouth: "cat" },
    front: [],
    overlay: [
      line("M8 80 L23 82 M10 89 L24 88", 2),
      line("M120 80 L105 82 M118 89 L104 88", 2),
    ],
    fxOrigin: [100, 28],
  };
})();

// ---------------------------------------------------------------- Berrybloom
const berryBody: Point[] = [[64, 48], [90, 52], [104, 70], [104, 94], [92, 110], [64, 114], [36, 110], [24, 94], [24, 70], [38, 52]];
const berrybloom: CompanionArt = (() => {
  const base = smooth(berryBody);
  const fill = "#FCF3E8";
  const seeds: Point[] = [[34, 42], [50, 30], [64, 42], [78, 30], [94, 42], [42, 57], [86, 57], [64, 25], [64, 58]];
  return {
    base,
    back: [],
    ...nubArms([25, 92], [103, 92], fill, 7, 9),
    feet: feet(fill, 112, 18, 10, 6),
    body: bodyLayers(base, fill),
    face: { x: 64, y: 84, eyeGap: 18, mouthY: 92, cheekY: 93, cheekGap: 30, mouth: "open" },
    front: [
      outlined(smooth([[15, 66], [17, 44], [31, 25], [49, 15], [64, 13], [79, 15], [97, 25], [111, 44], [113, 66], [100, 73], [82, 68], [64, 71], [46, 68], [28, 73]], 0.9), "#EC7D84"),
      ...seeds.map(([x, y]) => fillOnly(ellipse(x, y, 2.2, 3), "#FFE6DA")),
      outlined(leaf([64, 15], [42, 6], 7), "#8DBF7A", 2.6),
      outlined(leaf([64, 15], [86, 6], 7), "#8DBF7A", 2.6),
      outlined(leaf([64, 15], [54, 2], 5), "#8DBF7A", 2.6),
      outlined(leaf([64, 15], [74, 2], 5), "#8DBF7A", 2.6),
    ],
    fxOrigin: [100, 22],
  };
})();

// ---------------------------------------------------------------- Momo
const momo: CompanionArt = (() => {
  const base = star(64, 70, 56, 33, 5, 0.86);
  const fill = "#FADFA3";
  return {
    base,
    back: [],
    feet: [],
    body: bodyLayers(base, fill),
    face: { x: 64, y: 74, eyeGap: 19, mouthY: 83, cheekY: 84, cheekGap: 30, mouth: "open" },
    front: [outlined(star(93, 42, 11, 5.5, 5, 0.7, 0.2), "#F6C84B", 2.6)],
    fxOrigin: [104, 26],
  };
})();

// ---------------------------------------------------------------- Pudgemo
const pudgeBody: Point[] = [[64, 20], [90, 26], [108, 52], [112, 84], [104, 106], [84, 114], [64, 115], [44, 114], [24, 106], [16, 84], [20, 52], [38, 26]];
const pudgemo: CompanionArt = (() => {
  const base = smooth(pudgeBody);
  const navy = "#4E5775";
  const flipper: Point[] = [[22, 64], [8, 90], [16, 98], [26, 86]];
  return {
    base,
    back: [],
    armL: { shapes: [outlined(smooth(flipper, 0.8), navy, 2.8)], pivot: [24, 66] },
    armR: { shapes: [outlined(smooth(mirror(flipper), 0.8), navy, 2.8)], pivot: [104, 66] },
    feet: [outlined(ellipse(44, 114, 12, 5), "#F3B14E", 2.6), outlined(ellipse(84, 114, 12, 5), "#F3B14E", 2.6)],
    body: bodyLayers(base, navy, [
      { d: smooth([[64, 40], [84, 33], [98, 46], [100, 66], [94, 84], [102, 106], [64, 120], [26, 106], [34, 84], [28, 66], [30, 46], [44, 33]], 0.9), fill: "#FBF3E6" },
    ]),
    face: { x: 64, y: 56, eyeGap: 18, mouthY: 68, cheekY: 65, cheekGap: 28, mouth: "smile", beak: true },
    front: [
      outlined(smooth([[55, 64], [73, 64], [64, 74]], 0.45), "#F3B14E", 2.4),
      outlined("M17 78 Q64 93 111 78 L112 90 Q64 105 16 90 Z", "#A7C1EA", 2.8),
      outlined(smooth([[84, 92], [100, 89], [105, 112], [90, 114]], 0.7), "#A7C1EA", 2.6),
      line("M88 98 L100 97 M89 105 L102 104", 1.6, "#7F9CCB"),
    ],
    fxOrigin: [100, 18],
  };
})();

// ---------------------------------------------------------------- Frosti
const frosti: CompanionArt = (() => {
  const base = cloud(64, 80, 52, 36, 13, 0.74);
  const fill = "#FFFFFF";
  return {
    base,
    back: [],
    ...nubArms([14, 92], [114, 92], fill, 7, 8),
    feet: [],
    body: bodyLayers(base, fill),
    face: { x: 64, y: 78, eyeGap: 20, mouthY: 85, cheekY: 87, cheekGap: 33, mouth: "cat" },
    front: [
      outlined(smooth([[30, 50], [44, 26], [58, 11], [67, 9], [76, 22], [95, 47], [64, 55]], 0.8), "#AFC7EA"),
      outlined("M27 49 Q62 61 97 45 L99 54 Q62 70 25 58 Z", "#8EB0DE", 2.8),
      line("M44 33 Q60 38 74 30 M38 42 Q60 48 84 38", 1.8, "#8EB0DE"),
      outlined(ellipse(66, 9, 7.5), "#FFFFFF", 2.6),
      outlined("M22 96 Q64 110 106 96 L106 104 Q64 118 22 104 Z", "#AFC7EA", 2.8),
      outlined(smooth([[86, 104], [99, 102], [102, 120], [89, 120]], 0.7), "#AFC7EA", 2.6),
    ],
    overlay: [fillOnly(sparkle(16, 60, 9), "#B9D0F0"), fillOnly(sparkle(112, 68, 7), "#B9D0F0")],
    fxOrigin: [100, 30],
  };
})();

// ---------------------------------------------------------------- Mochilune
const mochilune: CompanionArt = (() => {
  const base = smooth([[56, 11], [72, 12], [84, 22], [92, 30], [99, 6], [110, 24], [115, 50], [110, 80], [94, 100], [64, 108], [34, 100], [16, 80], [12, 52], [20, 29], [36, 15]], 0.9);
  const cream = "#FFF8EC";
  return {
    base,
    back: [outlined(ellipse(64, 108, 24, 11), cream, 2.8)],
    feet: [outlined(ellipse(50, 117, 8, 4), cream, 2.4), outlined(ellipse(78, 117, 8, 4), cream, 2.4)],
    body: bodyLayers(base, "#F6DA8E"),
    mid: [outlined(ellipse(64, 73, 32, 28), cream, 3)],
    face: { x: 64, y: 72, eyeGap: 16, mouthY: 79, cheekY: 80, cheekGap: 25, mouth: "cat" },
    front: [outlined(star(25, 62, 9.5, 4.8, 5, 0.7), "#F6C445", 2.4)],
    fxOrigin: [100, 20],
  };
})();

export const ART: Record<CompanionId, CompanionArt> = {
  pompom, mochino, sproutty, nyanko, berrybloom, momo, pudgemo, frosti, mochilune,
};

/** Eye + mouth + cheek shapes for a pose. */
export function faceShapes(face: FaceAnchor, eyes: EyeState, mouth?: MouthState): Shape[] {
  const out: Shape[] = [];
  const s = face.eyeSize ?? 1;
  const { x, y, eyeGap } = face;
  out.push(fillOnly(ellipse(x - face.cheekGap, face.cheekY, 7.5, 4.6), CHEEK, 0.9));
  out.push(fillOnly(ellipse(x + face.cheekGap, face.cheekY, 7.5, 4.6), CHEEK, 0.9));
  for (const side of [-1, 1] as const) {
    const ex = x + side * eyeGap;
    switch (eyes) {
      case "open":
      case "worried":
        out.push(fillOnly(ellipse(ex, y, 4.6 * s, 5.6 * s), INK));
        out.push(fillOnly(ellipse(ex + 1.5 * s, y - 2 * s, 1.6 * s), "#FFFFFF"));
        if (eyes === "worried") out.push(line(`M${ex - 5 * side} ${y - 11} L${ex + 3 * side} ${y - 8}`, 2.2));
        break;
      case "surprised":
        out.push(fillOnly(ellipse(ex, y, 5.6 * s, 6.4 * s), INK));
        out.push(fillOnly(ellipse(ex + 1.8 * s, y - 2.4 * s, 2 * s), "#FFFFFF"));
        out.push(fillOnly(ellipse(ex - 1.6 * s, y + 2.4 * s, 0.9 * s), "#FFFFFF"));
        break;
      case "closed":
        out.push(line(`M${ex - 5} ${y + 1} Q${ex} ${y + 3.5} ${ex + 5} ${y + 1}`, 2.6));
        break;
      case "sleepy":
        out.push(line(`M${ex - 5} ${y + 1} Q${ex} ${y + 5} ${ex + 5} ${y + 1}`, 2.6));
        break;
      case "happy":
        out.push(line(`M${ex - 5} ${y + 2} Q${ex} ${y - 6} ${ex + 5} ${y + 2}`, 2.6));
        break;
      case "squint": {
        const d = side * -1;
        out.push(line(`M${ex + 4 * d} ${y - 4.5} L${ex - 3.5 * d} ${y} L${ex + 4 * d} ${y + 4.5}`, 2.6));
        break;
      }
    }
  }
  if (!face.beak) {
    const m = mouth ?? face.mouth;
    const my = face.mouthY;
    switch (m) {
      case "cat":
        out.push(line(`M${x - 6} ${my - 1} Q${x - 3} ${my + 4} ${x} ${my} Q${x + 3} ${my + 4} ${x + 6} ${my - 1}`, 2.3));
        break;
      case "smile":
        out.push(line(`M${x - 4.5} ${my} Q${x} ${my + 4.5} ${x + 4.5} ${my}`, 2.3));
        break;
      case "open":
        out.push({ d: `M${x - 5} ${my - 1} C${x - 5} ${my + 8} ${x + 5} ${my + 8} ${x + 5} ${my - 1} Z`, fill: "#E8777C", strokeWidth: 2.2 });
        break;
      case "o":
        out.push({ d: ellipse(x, my + 2, 3.2, 3.8), fill: "#E8777C", strokeWidth: 2.2 });
        break;
      case "flat":
        out.push(line(`M${x - 3.5} ${my + 1} L${x + 3.5} ${my + 1}`, 2.3));
        break;
    }
  }
  return out;
}

export type FxGlyph = "sparkle" | "heart" | "z" | "note" | "question" | "exclaim" | "snow" | "star";

/** Effect glyphs centred on (0, 0), roughly 14 units across. */
export function fxShapes(glyph: FxGlyph): Shape[] {
  switch (glyph) {
    case "sparkle": return [fillOnly(sparkle(0, 0, 14), "#F7C948")];
    case "star": return [{ d: star(0, 0, 7, 3.4, 5, 0.6), fill: "#F7C948", strokeWidth: 1.6 }];
    case "heart": return [{ d: heart(0, 0, 13), fill: "#F48FA3", strokeWidth: 1.8 }];
    case "z": return [line("M-4 -4 L4 -4 L-4 4 L4 4", 2.2)];
    case "note": return [line("M2 4 L2 -7 L7 -5", 2.2), fillOnly(ellipse(-0.5, 4.5, 3, 2.4), INK)];
    case "question": return [line("M-3.5 -3.5 Q-3.5 -8 0.5 -8 Q4.5 -8 4.5 -4.5 Q4.5 -1.5 0.5 0 L0.5 2.5", 2.4), fillOnly(ellipse(0.5, 6.5, 1.5), INK)];
    case "exclaim": return [line("M-4 -7 L-4 2 M3 -7 Q6 -7 6 -4 Q6 -1 3 0 L3 2", 2.4), fillOnly(ellipse(-4, 6, 1.5), INK), fillOnly(ellipse(3, 6, 1.5), INK)];
    case "snow": return [line("M0 -7 L0 7 M-6 -3.5 L6 3.5 M-6 3.5 L6 -3.5", 2, "#8EB0DE")];
  }
}

/** Open curve helper re-exported for renderers that draw motion trails. */
export { smoothOpen };
