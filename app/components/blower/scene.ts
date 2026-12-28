/** Draws the simulation run. Everything that moves is looked up on the graphics card from the clock alone. */
import {
  AlwaysStencilFunc,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Data3DTexture,
  DataTexture,
  DecrementWrapStencilOp,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  FrontSide,
  GLSL3,
  Group,
  HemisphereLight,
  IncrementWrapStencilOp,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NotEqualStencilFunc,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  RGBAIntegerFormat,
  RGFormat,
  Scene,
  ShaderMaterial,
  ShortType,
  Spherical,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  type Material,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { COLOUR_GLSL } from "./colours";
import {
  TEXTURE_WIDTH,
  type Bundle,
  type Field,
  type Grid,
  type Shape,
} from "./data";

export type Cut = "off" | "top" | "front" | "side";
export type Face = "speed" | "pressure";
export type View = "angled" | "cut";

export interface Settings {
  cut: Cut;
  /** Where the cut sits along its axis, mm. */
  at: number;
  face: Face;
  playing: boolean;
}

const BACKGROUND = 0x090b0f;
const GLASS = 0x99bff2;
/** Frames of the run shown each second. */
const RATE = 30;
const TRAIL_SEGMENTS = 4;
const TRAIL_FRAMES = 3;
/** With a coloured cut face, only tracers up to this far in front of it are drawn, mm. */
const SLICE = 1;
/** Axis of each cut, and which side is kept: the one away from the usual viewpoint. */
const NORMALS: Record<Exclude<Cut, "off">, Vector3> = {
  top: new Vector3(0, 0, -1),
  front: new Vector3(0, 1, 0),
  side: new Vector3(1, 0, 0),
};

const TRACER_VERTEX = `
precision highp isampler2D;
in vec4 path; // first sample, sample count, start frame, loops of age
uniform isampler2D samples;
uniform float clock, loopFrames, quantum;
uniform vec2 resolution;
uniform float width;
out vec3 world;
out float speed;
out float fade;

vec4 sampleAt(float age) {
  float whole = floor(age);
  int i = int(path.x + whole);
  int j = int(path.x + min(whole + 1.0, path.y - 1.0));
  vec4 a = vec4(texelFetch(samples, ivec2(i % ${TEXTURE_WIDTH}, i / ${TEXTURE_WIDTH}), 0));
  vec4 b = vec4(texelFetch(samples, ivec2(j % ${TEXTURE_WIDTH}, j / ${TEXTURE_WIDTH}), 0));
  return mix(a, b, age - whole) * vec4(vec3(quantum), 1.0 / 255.0);
}

void main() {
  float age = mod(clock - path.z, loopFrames) + path.w * loopFrames;
  float last = path.y - 1.0;
  if (age > last) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float here = max(age - position.y * ${TRAIL_FRAMES.toFixed(1)}, 0.0);
  vec4 s = sampleAt(here);
  world = s.xyz;
  speed = s.w;
  fade = (1.0 - 0.85 * position.y) * smoothstep(0.0, 4.0, age) * smoothstep(0.0, 4.0, last - age);
  vec4 clip = projectionMatrix * viewMatrix * vec4(world, 1.0);
  vec4 ahead = projectionMatrix * viewMatrix * vec4(sampleAt(min(here + 0.5, last)).xyz, 1.0);
  vec4 behind = projectionMatrix * viewMatrix * vec4(sampleAt(max(here - 0.5, 0.0)).xyz, 1.0);
  vec2 along = (ahead.xy / ahead.w - behind.xy / behind.w) * resolution;
  along = dot(along, along) > 1e-8 ? normalize(along) : vec2(1.0, 0.0);
  clip.xy += vec2(-along.y, along.x) * position.x * width / resolution * clip.w;
  gl_Position = clip;
}`;

const TRACER_FRAGMENT = `
in vec3 world;
in float speed;
in float fade;
uniform vec4 cut; // kept where dot(normal, p) + constant >= 0
uniform float slice; // unless coloured (plain): then only this layer in front of the cut
uniform float plain;
out vec4 colour;
${COLOUR_GLSL}
void main() {
  float depth = dot(cut.xyz, world) + cut.w;
  if (plain > 0.5 ? abs(depth + slice / 2.0) > slice / 2.0 : depth < 0.0) discard;
  colour = vec4(mix(turbo(speed), vec3(1.0), plain), fade * mix(0.95, 0.6, plain));
}`;

const FACE_VERTEX = `
out vec3 world;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  world = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

const FACE_FRAGMENT = `
precision highp sampler3D;
in vec3 world;
uniform sampler3D rotorField, fixedField;
uniform vec3 rotorOrigin, rotorSize, fixedOrigin, fixedSize;
uniform float rotorSpacing, fixedSpacing;
uniform float angle, pitch, phases; // radians
uniform vec3 turning; // radius, bottom, and top of the part that turns
uniform int face;
out vec4 colour;
${COLOUR_GLSL}
vec2 look(sampler3D field, vec3 origin, vec3 size, float spacing, float phase, vec3 p) {
  vec3 g = clamp((p - origin) / spacing, vec3(0.0), size - 1.0) + 0.5;
  return texture(field, vec3(g.xy / size.xy, (g.z + phase * size.z) / (size.z * phases))).rg;
}
vec3 turned(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x + s * p.y, c * p.y - s * p.x, p.z);
}
void main() {
  if (face == 0) { colour = vec4(0.6, 0.75, 0.95, 0.13); return; }
  float within = mod(angle, pitch);
  float phase = within / pitch * phases;
  float low = min(floor(phase), phases - 1.0);
  bool wraps = low > phases - 1.5;
  float high = wraps ? 0.0 : low + 1.0;
  vec2 a, b;
  if (length(world.xy) < turning.x && world.z > turning.y && world.z < turning.z) {
    a = look(rotorField, rotorOrigin, rotorSize, rotorSpacing, low, turned(world, within));
    b = look(rotorField, rotorOrigin, rotorSize, rotorSpacing, high, turned(world, wraps ? within - pitch : within));
  } else {
    a = look(fixedField, fixedOrigin, fixedSize, fixedSpacing, low, world);
    b = look(fixedField, fixedOrigin, fixedSize, fixedSpacing, high, world);
  }
  vec2 v = (mix(a, b, phase - low) * 255.0 - 1.0) / 254.0;
  colour = vec4(face == 1 ? turbo(v.x) : cividis(v.y), 1.0);
}`;

/** Spherical angles about the shaft (+z), where three.js measures from +y. */
const aroundShaft = (v: Vector3) =>
  new Spherical().setFromVector3(new Vector3(v.x, v.z, -v.y));
function fromShaft(s: Spherical): Vector3 {
  const v = new Vector3().setFromSpherical(s);
  return new Vector3(v.x, -v.z, v.y);
}

function geometryOf(shape: Shape): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(shape.positions, 3));
  g.setIndex(new BufferAttribute(shape.index, 1));
  return g;
}

function fieldTexture(
  grid: Grid,
  phases: number,
  data: Uint8Array,
): Data3DTexture {
  const t = new Data3DTexture(
    data as Uint8Array<ArrayBuffer>,
    grid.size[0],
    grid.size[1],
    grid.size[2] * phases,
  );
  t.format = RGFormat;
  t.minFilter = t.magFilter = LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

function tracerGeometry(bundle: Bundle): InstancedBufferGeometry {
  const { lengths, starts } = bundle;
  const loop = bundle.info.tracers.loopFrames;
  const perPath: number[] = [];
  let first = 0;
  lengths.forEach((n, i) => {
    // One copy for each loop the path spans.
    for (let k = 0; k * loop < n; k++) perPath.push(first, n, starts[i], k);
    first += n;
  });
  const g = new InstancedBufferGeometry();
  const corners: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= TRAIL_SEGMENTS; i++) {
    corners.push(-1, i / TRAIL_SEGMENTS, 0, 1, i / TRAIL_SEGMENTS, 0);
    if (i < TRAIL_SEGMENTS)
      index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  g.setAttribute("position", new BufferAttribute(new Float32Array(corners), 3));
  g.setIndex(index);
  g.setAttribute(
    "path",
    new InstancedBufferAttribute(new Float32Array(perPath), 4),
  );
  g.instanceCount = perPath.length / 4;
  return g;
}

export class BlowerScene {
  /** How far each cut can move, mm. */
  readonly ranges: Record<Exclude<Cut, "off">, [number, number]>;
  /** Middle of the fan, which the view turns around. */
  private readonly middle: Vector3;
  /** The fan's size against the one the views below were set up for. */
  private readonly scale: number;
  /** Taller than wide: seen from the side rather than from above. */
  private readonly tall: boolean;

  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(36, 1, 5, 1000);
  private controls: OrbitControls;
  private impeller = new Group();
  private plane = new Plane(new Vector3(0, 0, -1), 1e6);
  private cutParts: Mesh[] = [];
  private clipped: Material[] = [];
  private tracers: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private hasField = false;
  private face: ShaderMaterial;
  private faces = new Group();
  private settings: Settings;
  private clock = 0;
  private last = 0;
  private visible = true;
  private dirty = true;
  private flight: {
    from: Spherical;
    to: Spherical;
    aimFrom: Vector3;
    aimTo: Vector3;
    start: number;
  } | null = null;
  private cleanup: (() => void)[] = [];

  constructor(
    private host: HTMLElement,
    private bundle: Bundle,
    settings: Settings,
  ) {
    const { info } = bundle;
    this.settings = settings;
    this.renderer = new WebGLRenderer({
      antialias: true,
      stencil: true,
      powerPreference: "high-performance",
    });
    this.renderer.localClippingEnabled = true;
    this.renderer.setClearColor(BACKGROUND);
    host.append(this.renderer.domElement);

    const casing = geometryOf(bundle.shapes.get("casing")!);
    const openings = geometryOf(bundle.shapes.get("openings")!);
    const impeller = geometryOf(bundle.shapes.get("impeller")!);
    const flow = mergeGeometries([casing, openings])!;
    flow.computeBoundingBox();
    const { min, max } = flow.boundingBox!;
    this.ranges = {
      top: [min.z, max.z],
      front: [min.y, max.y],
      side: [min.x, max.x],
    };
    this.middle = min.clone().add(max).divideScalar(2);
    this.scale = min.distanceTo(max) / 100;
    this.tall = max.z - min.z > max.x - min.x;

    this.scene.add(new HemisphereLight(0xffffff, 0x30363f, 1.1), this.camera);
    const lamp = new DirectionalLight(0xffffff, 1.5);
    lamp.position.set(-40, 60, 60); // over the viewer's shoulder
    this.camera.add(lamp);

    // The cut itself: count the surfaces behind it to find where it runs through each solid, then fill that in.
    const { field } = info;
    this.face = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: FACE_VERTEX,
      fragmentShader: FACE_FRAGMENT,
      side: DoubleSide,
      transparent: true,
      // In front of the walls that end at the cut; the metal's fill goes in front of this.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
      uniforms: {
        // Set by setField().
        rotorField: { value: new Data3DTexture() },
        fixedField: { value: new Data3DTexture() },
        rotorOrigin: { value: new Vector3(...field.rotor.origin) },
        rotorSize: { value: new Vector3(...field.rotor.size) },
        fixedOrigin: { value: new Vector3(...field.fixed.origin) },
        fixedSize: { value: new Vector3(...field.fixed.size) },
        rotorSpacing: { value: field.rotor.spacing },
        fixedSpacing: { value: field.fixed.spacing },
        angle: { value: 0 },
        pitch: { value: MathUtils.degToRad(field.pitchDeg) },
        phases: { value: field.phases },
        turning: {
          value: new Vector3(
            field.turning.r,
            field.turning.zMin,
            field.turning.zMax,
          ),
        },
        face: { value: 0 },
      },
    });
    const metal = new MeshBasicMaterial({
      color: 0xc9ced6,
      side: DoubleSide,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    });
    this.addFill(flow, this.scene, this.face, 1);
    this.addFill(impeller, this.impeller, metal, 3);
    this.scene.add(this.faces);

    const steel = new MeshStandardMaterial({
      color: 0x9ea8b8,
      metalness: 0.35,
      roughness: 0.45,
      side: DoubleSide,
    });
    this.impeller.add(new Mesh(toCreasedNormals(impeller, Math.PI / 6), steel));
    this.scene.add(this.impeller);

    const glass = new MeshBasicMaterial({
      color: GLASS,
      opacity: 0.07,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    const line = new LineBasicMaterial({
      color: GLASS,
      opacity: 0.4,
      transparent: true,
      depthWrite: false,
    });
    const shell = new Mesh(casing, glass);
    const outline = new LineSegments(new EdgesGeometry(casing, 35), line);
    shell.renderOrder = outline.renderOrder = 5;
    this.scene.add(shell, outline);
    this.clipped.push(steel, glass, line);

    const samples = new DataTexture(
      bundle.samples as Int16Array<ArrayBuffer>,
      TEXTURE_WIDTH,
      bundle.samples.length / 4 / TEXTURE_WIDTH,
      RGBAIntegerFormat,
      ShortType,
    );
    samples.internalFormat = "RGBA16I";
    samples.needsUpdate = true;
    const geometry = tracerGeometry(bundle);
    this.tracers = new Mesh(
      geometry,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: TRACER_VERTEX,
        fragmentShader: TRACER_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: {
          samples: { value: samples },
          clock: { value: 0 },
          loopFrames: { value: info.tracers.loopFrames },
          quantum: { value: info.tracers.quantum },
          resolution: { value: new Vector2(1, 1) },
          width: { value: 1.8 },
          cut: { value: new Vector4(0, 0, 0, 1) },
          slice: { value: SLICE },
          plain: { value: 0 },
        },
      }),
    );
    this.tracers.frustumCulled = false;
    this.tracers.renderOrder = 6;
    this.scene.add(this.tracers);

    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.aim());
    this.controls.minDistance = 30;
    this.controls.maxDistance = 400;
    // The wheel, two fingers, and vertical swipes belong to the page.
    this.controls.enableZoom = false;
    this.controls.enablePan = false;
    this.renderer.domElement.style.touchAction = "pan-y";
    this.listen();

    this.apply(settings);
    this.resize();
    this.camera.position
      .copy(fromShaft(this.viewFrom("angled")))
      .add(this.aim());
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  /** The solid's surfaces (counted into the stencil) and the fill for where the cut runs through it. */
  private addFill(
    solid: BufferGeometry,
    parent: Group | Scene,
    fill: Material,
    order: number,
  ): void {
    for (const [side, op] of [
      [BackSide, IncrementWrapStencilOp],
      [FrontSide, DecrementWrapStencilOp],
    ] as const) {
      const counter = new MeshBasicMaterial({
        side,
        colorWrite: false,
        depthWrite: false,
        depthTest: false,
        transparent: true,
        stencilWrite: true,
        stencilFunc: AlwaysStencilFunc,
        stencilFail: op,
        stencilZFail: op,
        stencilZPass: op,
      });
      const mesh = new Mesh(solid, counter);
      mesh.renderOrder = order;
      parent.add(mesh);
      this.cutParts.push(mesh);
      this.clipped.push(counter);
    }
    fill.stencilWrite = true;
    fill.stencilRef = 0;
    fill.stencilFunc = NotEqualStencilFunc;
    const mesh = new Mesh(new PlaneGeometry(300, 300), fill);
    mesh.renderOrder = order + 1;
    mesh.onAfterRender = (renderer) => renderer.clearStencil();
    this.faces.add(mesh);
    this.cutParts.push(mesh);
  }

  private listen(): void {
    const canvas = this.renderer.domElement;
    const on = (target: EventTarget, type: string, run: () => void) => {
      target.addEventListener(type, run);
      this.cleanup.push(() => target.removeEventListener(type, run));
    };
    on(canvas, "pointerdown", () => (this.flight = null));
    this.controls.addEventListener("change", () => (this.dirty = true));
    const sized = new ResizeObserver(() => this.resize());
    sized.observe(this.host);
    const seen = new IntersectionObserver(
      ([entry]) => (this.visible = entry.isIntersecting),
    );
    seen.observe(this.host);
    this.cleanup.push(
      () => sized.disconnect(),
      () => seen.disconnect(),
    );
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.tracers.material.uniforms.resolution.value.set(w * ratio, h * ratio);
    this.tracers.material.uniforms.width.value = 1.8 * ratio;
    this.dirty = true;
  }

  setField(data: Field): void {
    const { rotor, fixed, phases } = this.bundle.info.field;
    this.face.uniforms.rotorField.value = fieldTexture(
      rotor,
      phases,
      data.rotor,
    );
    this.face.uniforms.fixedField.value = fieldTexture(
      fixed,
      phases,
      data.fixed,
    );
    this.hasField = true;
    this.apply(this.settings);
  }

  apply(settings: Settings): void {
    this.settings = settings;
    const { cut, at, face } = settings;
    const cutting = cut !== "off";
    for (const part of this.cutParts) part.visible = cutting;
    for (const material of this.clipped)
      material.clippingPlanes = cutting ? [this.plane] : null;
    const tracer = this.tracers.material.uniforms;
    const coloured = cutting && this.hasField;
    if (cutting) {
      const normal = this.plane.normal.copy(NORMALS[cut]);
      const point = NORMALS[cut]
        .clone()
        .set(
          cut === "side" ? at : 0,
          cut === "front" ? at : 0,
          cut === "top" ? at : 0,
        );
      this.plane.constant = -normal.dot(point);
      this.faces.position.copy(point);
      this.faces.lookAt(point.clone().add(normal));
      tracer.cut.value.set(normal.x, normal.y, normal.z, this.plane.constant);
    } else tracer.cut.value.set(0, 0, 0, 1);
    tracer.plain.value = coloured ? 1 : 0;
    this.face.uniforms.face.value = coloured ? (face === "speed" ? 1 : 2) : 0;
    this.face.depthWrite = coloured;
    this.dirty = true;
  }

  /** What the camera looks at. From above, the inlet pipe barely shows, so centre on what is below it. */
  private aim(): Vector3 {
    const above = this.settings.cut === "off" || this.settings.cut === "top";
    return this.middle.clone().add(new Vector3(0, 0, above ? -7 : 0));
  }

  private viewFrom(view: View): Spherical {
    const offset = this.tall
      ? new Vector3(-62, -98, 62)
      : new Vector3(-40, -63, 108);
    if (view === "cut" && this.settings.cut !== "off") {
      const outward = NORMALS[this.settings.cut].clone().multiplyScalar(-120);
      // Slightly off square on, so depth still shows.
      if (this.settings.cut === "top")
        offset
          .copy(outward)
          .multiplyScalar(1.3)
          .add(new Vector3(0, -30, 0));
      else
        offset
          .copy(outward)
          .add(new Vector3(0, 0, 45))
          .multiplyScalar(0.78);
    }
    offset.multiplyScalar(this.scale);
    if (this.camera.aspect < 1.25)
      offset.multiplyScalar(1.25 / this.camera.aspect);
    return aroundShaft(offset);
  }

  look(view: View): void {
    const to = this.viewFrom(view);
    const from = aroundShaft(
      this.camera.position.clone().sub(this.controls.target),
    );
    while (to.theta - from.theta > Math.PI) to.theta -= 2 * Math.PI;
    while (to.theta - from.theta < -Math.PI) to.theta += 2 * Math.PI;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.flight = {
      from,
      to,
      aimFrom: this.controls.target.clone(),
      aimTo: this.aim(),
      start: still ? -Infinity : performance.now(),
    };
  }

  private frame(now: number): void {
    const seconds = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (!this.visible) return;
    if (this.flight) {
      const { from, to, aimFrom, aimTo, start } = this.flight;
      const t = MathUtils.smootherstep((now - start) / 700, 0, 1);
      const at = new Spherical(
        MathUtils.lerp(from.radius, to.radius, t),
        MathUtils.lerp(from.phi, to.phi, t),
        MathUtils.lerp(from.theta, to.theta, t),
      );
      this.controls.target.lerpVectors(aimFrom, aimTo, t);
      this.camera.position.copy(fromShaft(at)).add(this.controls.target);
      if (t >= 1) this.flight = null;
      this.dirty = true;
    }
    this.controls.update();
    if (this.settings.playing) {
      this.clock =
        (this.clock + seconds * RATE) % this.bundle.info.tracers.loopFrames;
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    const angle = MathUtils.degToRad(this.clock * this.bundle.info.frameDeg);
    this.impeller.rotation.z = angle;
    this.face.uniforms.angle.value = angle;
    this.tracers.material.uniforms.clock.value = this.clock;
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.cleanup.forEach((run) => run());
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
