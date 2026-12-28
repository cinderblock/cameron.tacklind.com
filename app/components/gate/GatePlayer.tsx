import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button, ToggleButton, ToggleButtonGroup } from "react-aria-components";
import { GateEngine } from "./engine";
import { fromScreen, INNER_OVER_OUTER, PIXELS, SPOKES } from "./geometry";
import { SCENES } from "./presets";
import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shaders";

/** The ring's radius as a fraction of the canvas's half width, as the vertex shader draws it. */
const RING = 0.96;

/** Compiles the gate's shaders without freezing the page, or throws with the reason. */
async function setUp(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl) throw new Error("No WebGL2");
  // Compiling takes seconds in some browsers. Asking for any result blocks until it's done, so ask only for this.
  const background = gl.getExtension("KHR_parallel_shader_compile");
  const program = gl.createProgram();
  const shaders: WebGLShader[] = [];
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    shaders.push(shader);
  }
  gl.linkProgram(program);
  // Firefox has no such extension and will block below, so let it show the loading message first.
  if (!background) await new Promise((done) => setTimeout(done, 100));
  while (
    background &&
    !gl.isContextLost() &&
    !gl.getProgramParameter(program, background.COMPLETION_STATUS_KHR)
  )
    await new Promise((done) => setTimeout(done, 50));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(
      [
        gl.getProgramInfoLog(program),
        ...shaders.map((s) => gl.getShaderInfoLog(s)),
      ].join("\n"),
    );
  gl.useProgram(program);
  // The vertex shader derives every LED from gl_VertexID, but WebGL2 still needs a vertex array to draw.
  gl.bindVertexArray(gl.createVertexArray());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform1f(at("u_spokes"), SPOKES);
  gl.uniform1f(at("u_pixels"), PIXELS);
  gl.uniform1f(at("u_inner"), INNER_OVER_OUTER);
  gl.uniform1f(at("u_master"), 1.25);
  return { gl, at };
}

/** Runs the lights on a canvas until disposed. */
function run(
  canvas: HTMLCanvasElement,
  engine: GateEngine,
  { gl, at }: Awaited<ReturnType<typeof setUp>>,
) {
  const u = {
    drawn: at("u_drawn"),
    size: at("u_point_size"),
    layer: at("u_layer"),
    layers: at("u_layer_count"),
    split: at("u_split"),
    mix: at("u_mix"),
    tilt: at("u_tilt"),
    audio: at("u_audio"),
    beat: at("u_beat"),
    ripple: at("u_ripple"),
    ripples: at("u_ripple_count"),
  };
  let playing = false;
  let visible = true;
  let running = false;
  let request = 0;
  let last = performance.now() / 1000;

  const draw = () => {
    const now = performance.now() / 1000;
    engine.step(now, Math.min(0.1, Math.max(0, now - last)));
    last = now;
    // The strips are denser than any screen, so draw only as many LEDs as can be told apart.
    const span = (canvas.width / 2) * RING * (1 - INNER_OVER_OUTER);
    const drawn = Math.max(32, Math.min(PIXELS, Math.round(span / 1.3)));
    gl.uniform1i(u.drawn, drawn);
    gl.uniform1f(u.size, Math.max(2, (span / (drawn - 1)) * 3));
    gl.uniform4fv(u.layer, engine.uniforms);
    gl.uniform1i(u.layers, engine.layerCount);
    gl.uniform1i(u.split, engine.split);
    gl.uniform1f(u.mix, engine.mix);
    gl.uniform2f(u.tilt, engine.tilt[0], engine.tilt[1]);
    gl.uniform4f(
      u.audio,
      engine.audio.level,
      engine.audio.bass,
      engine.audio.mid,
      engine.audio.treble,
    );
    gl.uniform2f(u.beat, engine.audio.beatPhase, engine.audio.onset);
    gl.uniform4fv(u.ripple, engine.rippleUniforms);
    gl.uniform1i(u.ripples, engine.rippleCount);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, SPOKES * drawn);
  };
  const loop = () => {
    draw();
    request = requestAnimationFrame(loop);
  };
  const update = () => {
    const should = playing && visible && document.visibilityState === "visible";
    if (should === running) return;
    running = should;
    if (should) {
      last = performance.now() / 1000;
      request = requestAnimationFrame(loop);
    } else cancelAnimationFrame(request);
  };

  const sizes = new ResizeObserver(() => {
    const scale = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
  });
  sizes.observe(canvas);
  const onScreen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  onScreen.observe(canvas);
  document.addEventListener("visibilitychange", update);

  return {
    play(value: boolean) {
      playing = value;
      update();
    },
    dispose() {
      cancelAnimationFrame(request);
      sizes.disconnect();
      onScreen.disconnect();
      document.removeEventListener("visibilitychange", update);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/**
 * The Empyrean Gate's ring of LEDs, running a browser port of its own light patterns.
 * The engine files beside this one come from github.com/cinderblock/empyreangate.org (app/gate).
 */
export default function GatePlayer({
  onClose,
  takeFocus,
}: {
  onClose: () => void;
  takeFocus: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const lights = useRef<{
    engine: GateEngine;
    play(value: boolean): void;
  } | null>(null);
  const [scene, setScene] = useState(SCENES[0]);
  const [playing, setPlaying] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    // A canvas whose context was given up can't get another, so each run makes its own.
    const canvas = document.createElement("canvas");
    stage.current!.append(canvas);
    const engine = new GateEngine(SCENES[0]);
    let running: ReturnType<typeof run> | undefined;
    let closed = false;
    setUp(canvas).then(
      (ready) => {
        if (closed) return;
        running = run(canvas, engine, ready);
        lights.current = { engine, play: running.play };
        setState("ready");
      },
      (error: unknown) => {
        if (closed) return;
        console.error(error);
        setState("failed");
      },
    );

    const point = (e: MouseEvent) => {
      const box = canvas.getBoundingClientRect();
      const x = (((e.clientX - box.left) / box.width) * 2 - 1) / RING;
      const y = (1 - ((e.clientY - box.top) / box.height) * 2) / RING;
      return [x, y] as const;
    };
    canvas.addEventListener("pointermove", (e) => {
      const [x, y] = point(e);
      engine.setTilt(x * 0.35, y * 0.35);
    });
    canvas.addEventListener("pointerleave", () => engine.setTilt(0, 0));
    canvas.addEventListener("click", (e) => {
      const { theta, rn } = fromScreen(...point(e));
      if (rn > 1.08 || rn < INNER_OVER_OUTER - 0.1) return;
      engine.tap(
        theta,
        Math.min(1, Math.max(INNER_OVER_OUTER, rn)),
        performance.now() / 1000,
      );
      setPlaying(true);
    });

    return () => {
      closed = true;
      lights.current = null;
      running?.dispose();
      canvas.remove();
    };
  }, []);

  useEffect(() => lights.current?.play(playing), [playing, state]);
  useEffect(
    () => lights.current?.engine.setScene(scene, performance.now() / 1000),
    [scene, state],
  );

  return (
    <>
      <div className="sim-stage">
        <div
          ref={stage}
          className="gate-view"
          role="img"
          aria-label={`The Empyrean Gate's ring of lights, running the ${scene.name} pattern.`}
        />
        {state !== "ready" && (
          <p className="sim-status" role="status">
            {state === "loading"
              ? "Loading the lights…"
              : "This browser can't run the lights."}
          </p>
        )}
      </div>
      <div className="sim-controls gate-controls">
        {state !== "failed" && (
          <div className="sim-row">
            <Button
              autoFocus={takeFocus}
              className="sim-button"
              aria-label={playing ? "Pause lights" : "Play lights"}
              onPress={() => setPlaying(!playing)}
            >
              {playing ? (
                <Pause size={18} fill="currentColor" aria-hidden="true" />
              ) : (
                <Play size={18} fill="currentColor" aria-hidden="true" />
              )}
            </Button>
            <ToggleButtonGroup
              className="sim-choice"
              aria-label="Light pattern"
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[scene.id]}
              onSelectionChange={(keys) =>
                setScene(SCENES.find((s) => s.id === [...keys][0])!)
              }
            >
              {SCENES.map((s) => (
                <ToggleButton key={s.id} id={s.id} className="sim-button">
                  {s.name}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </div>
        )}
        <div className="sim-row">
          {state !== "failed" && (
            <p className="sim-hint">Tap the ring to send a ripple.</p>
          )}
          <Button className="sim-button gate-close" onPress={onClose}>
            Show photo
          </Button>
        </div>
      </div>
    </>
  );
}
