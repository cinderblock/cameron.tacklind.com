/** Loads the simulation run packed in `public/blower/`. */

export interface Grid {
  origin: [number, number, number];
  size: [number, number, number];
  spacing: number;
}

export interface SceneInfo {
  frameDeg: number;
  maxSpeed: number;
  tracers: {
    paths: number;
    samples: number;
    loopFrames: number;
    quantum: number;
  };
  shapes: { name: string; points: number; triangles: number }[];
  field: {
    phases: number;
    pitchDeg: number;
    /** Above the inlet, kPa. */
    pressure: [number, number];
    rotor: Grid;
    fixed: Grid;
    turning: { r: number; zMin: number; zMax: number };
  };
}

export interface Shape {
  positions: Float32Array;
  index: Uint32Array;
}

export interface Bundle {
  info: SceneInfo;
  shapes: Map<string, Shape>;
  /** Per path: samples it has, and the frame of the loop it starts on. */
  lengths: Uint16Array;
  starts: Uint16Array;
  /** x y z in quanta, then speed from 0 to 255, for each sample. */
  samples: Int16Array;
}

/** Speed and pressure from 1 to 255, all blade positions stacked along z. */
export interface Field {
  rotor: Uint8Array;
  fixed: Uint8Array;
}

export const TEXTURE_WIDTH = 4096;

const BASE = "/blower/";

async function fetchOk(name: string): Promise<Response> {
  const response = await fetch(BASE + name);
  if (!response.ok)
    throw new Error(`${name}: ${response.status} ${response.statusText}`);
  return response;
}

async function unpack(name: string): Promise<ArrayBuffer> {
  const response = await fetchOk(name);
  const blob = await response.blob();
  // Some servers label .gz files as compressed content, which the browser then unpacks itself.
  const magic = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (magic[0] !== 0x1f || magic[1] !== 0x8b) return blob.arrayBuffer();
  return new Response(
    blob.stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}

function readShapes(info: SceneInfo, buffer: ArrayBuffer): Map<string, Shape> {
  const shapes = new Map<string, Shape>();
  let at = 0;
  for (const s of info.shapes) {
    shapes.set(s.name, {
      index: new Uint32Array(buffer, at, s.triangles * 3),
      positions: new Float32Array(),
    });
    at += s.triangles * 12;
  }
  for (const s of info.shapes) {
    const raw = new Int16Array(buffer, at, s.points * 3);
    shapes.get(s.name)!.positions = Float32Array.from(
      raw,
      (v) => v * info.tracers.quantum,
    );
    at += s.points * 6;
  }
  return shapes;
}

function readPaths(info: SceneInfo, buffer: ArrayBuffer) {
  const { paths, samples: n } = info.tracers;
  const lengths = new Uint16Array(buffer, 0, paths);
  const starts = new Uint16Array(buffer, paths * 2, paths);
  const bytes = new Uint8Array(buffer, paths * 4);
  // The texture is filled row by row, so round up to whole rows.
  const samples = new Int16Array(
    Math.ceil(n / TEXTURE_WIDTH) * TEXTURE_WIDTH * 4,
  );
  for (let axis = 0; axis < 3; axis++) {
    const low = axis * 2 * n;
    const high = low + n;
    let i = 0;
    for (const length of lengths) {
      let value = 0;
      let step = 0;
      for (let j = 0; j < length; j++, i++) {
        const d = ((bytes[low + i] | (bytes[high + i] << 8)) << 16) >> 16;
        // Stored as differences of differences; the first sample carries the position itself.
        if (j === 0) value = d;
        else {
          step = j === 1 ? d + value : step + d;
          value += step;
        }
        samples[i * 4 + axis] = value;
      }
    }
  }
  let speed = 0;
  for (let i = 0; i < n; i++) {
    speed = (speed + bytes[6 * n + i]) & 255;
    samples[i * 4 + 3] = speed;
  }
  return { lengths, starts, samples };
}

function readField(info: SceneInfo, buffer: ArrayBuffer): Field {
  const bytes = new Uint8Array(buffer);
  let at = 0;
  const zone = (grid: Grid) => {
    const n = grid.size[0] * grid.size[1] * grid.size[2] * info.field.phases;
    const out = new Uint8Array(n * 2);
    for (let channel = 0; channel < 2; channel++) {
      let value = 0;
      for (let i = 0; i < n; i++) {
        value = (value + bytes[at + i]) & 255;
        out[i * 2 + channel] = value;
      }
      at += n;
    }
    return out;
  };
  return { rotor: zone(info.field.rotor), fixed: zone(info.field.fixed) };
}

export async function load(): Promise<Bundle> {
  const info = (await (await fetchOk("scene.json")).json()) as SceneInfo;
  const [shapes, paths] = await Promise.all([
    unpack("shapes.bin.gz"),
    unpack("paths.bin.gz"),
  ]);
  return { info, shapes: readShapes(info, shapes), ...readPaths(info, paths) };
}

/** Only cuts need this, so it is fetched on the first one. */
export const loadField = async (info: SceneInfo): Promise<Field> =>
  readField(info, await unpack("field.bin.gz"));
