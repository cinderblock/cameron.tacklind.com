/** Colour maps, as GLSL for the scene and CSS for the legend, from the same numbers. */

/** Turbo (Mikhailov, Google, Apache-2.0), polynomial fit: coefficients per channel, constant first. */
const TURBO = [
  [
    0.13572138, 4.6153926, -42.66032258, 132.13108234, -152.94239396,
    59.28637943,
  ],
  [0.09140261, 2.19418839, 4.84296658, -14.18503333, 4.27729857, 2.82956604],
  [
    0.1066733, 12.64194608, -60.58204836, 110.36276771, -89.90310912,
    27.34824973,
  ],
];

/** Cividis, dark blue to yellow: brightness only ever rises, and it is easy to tell from Turbo. */
const CIVIDIS = [
  [0, 0.135, 0.305],
  [0.2, 0.254, 0.427],
  [0.349, 0.365, 0.426],
  [0.487, 0.483, 0.471],
  [0.643, 0.607, 0.459],
  [0.812, 0.744, 0.387],
  [0.995, 0.909, 0.218],
];

const vec = (v: number[]) => `vec3(${v.map((x) => x.toFixed(6)).join(",")})`;
const turboTerm = (power: number) => vec(TURBO.map((c) => c[power]));

export const COLOUR_GLSL = `
vec3 turbo(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = ${turboTerm(5)};
  ${[4, 3, 2, 1, 0].map((power) => `c = c * t + ${turboTerm(power)};`).join("\n  ")}
  return clamp(c, 0.0, 1.0);
}
vec3 cividis(float t) {
  t = clamp(t, 0.0, 1.0) * ${(CIVIDIS.length - 1).toFixed(1)};
  vec3 c = ${vec(CIVIDIS[0])};
  ${CIVIDIS.slice(1)
    .map(
      (stop, i) =>
        `c = mix(c, ${vec(stop)}, clamp(t - ${i.toFixed(1)}, 0.0, 1.0));`,
    )
    .join("\n  ")}
  return c;
}`;

const css = (rgb: number[]) =>
  `rgb(${rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(" ")})`;
const turboAt = (t: number) =>
  TURBO.map((c) => c.reduceRight((sum, k) => sum * t + k, 0));
const bar = (colours: string[]) =>
  `linear-gradient(to right, ${colours.join(",")})`;

export const GRADIENTS = {
  speed: bar(Array.from({ length: 17 }, (_, i) => css(turboAt(i / 16)))),
  pressure: bar(CIVIDIS.map(css)),
};
