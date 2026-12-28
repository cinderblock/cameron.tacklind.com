import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  Button,
  Slider,
  SliderThumb,
  SliderTrack,
  ToggleButton,
  ToggleButtonGroup,
} from "react-aria-components";
import { draw, FIELD_COLOR, MAGNETS_COLOR, motorPlace, SAMPLES } from "./draw";
import { Motor, STEP, type Mode } from "./motor";

const RPM = 60 / (2 * Math.PI);
const TOP_SPEED = 90;
/** The current graph takes a point every two milliseconds. */
const SAMPLE_STEPS = Math.round(0.002 / STEP);

const MODES: [Mode, string][] = [
  ["open", "Open loop"],
  ["six", "Six-step"],
  ["foc", "FOC"],
];

/** Runs the motor on a canvas until disposed. */
function run(canvas: HTMLCanvasElement, speed: HTMLElement, current: HTMLElement, onGrab: () => void) {
  const motor = new Motor();
  const context = canvas.getContext("2d")!;
  const history: number[][] = [];
  let playing = false;
  let visible = true;
  let running = false;
  let request = 0;
  let last = 0;
  let sinceSample = 0;
  let nextText = 0;

  const paint = () => draw(context, motor, history, canvas.clientWidth, canvas.clientHeight);
  const write = () => {
    // No "-0" while it trembles around a stop.
    speed.textContent = String(Math.round(motor.speed * RPM) || 0);
    current.textContent = motor.current.toFixed(1);
  };
  const loop = (now: number) => {
    // After a stall, carry on instead of catching up.
    const seconds = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    motor.advance(seconds, () => {
      if (++sinceSample < SAMPLE_STEPS) return;
      sinceSample = 0;
      history.push(motor.phases);
      if (history.length > SAMPLES) history.shift();
    });
    paint();
    if (now >= nextText) {
      nextText = now + 200;
      write();
    }
    request = requestAnimationFrame(loop);
  };
  const update = () => {
    const should = playing && visible && document.visibilityState === "visible";
    if (should === running) return;
    running = should;
    if (should) {
      last = performance.now();
      request = requestAnimationFrame(loop);
    } else {
      cancelAnimationFrame(request);
      write();
    }
  };

  const sizes = new ResizeObserver(() => {
    const scale = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
    context.setTransform(scale, 0, 0, scale, 0, 0);
    paint();
  });
  sizes.observe(canvas);
  const onScreen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  onScreen.observe(canvas);
  document.addEventListener("visibilitychange", update);

  // Holding the rotor: it follows the finger around the shaft.
  const pointerAngle = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const { x, y, r } = motorPlace(box.height);
    const dx = e.clientX - box.left - x;
    const dy = y - (e.clientY - box.top);
    return { angle: Math.atan2(dy, dx), out: Math.hypot(dx, dy) / r };
  };
  let finger = 0;
  canvas.addEventListener("pointerdown", (e) => {
    const { angle, out } = pointerAngle(e);
    if (out > 1.05 || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    finger = angle;
    motor.hand = motor.angle;
    onGrab();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (motor.hand === null) return;
    const { angle } = pointerAngle(e);
    const moved = angle - finger;
    motor.hand += moved - 2 * Math.PI * Math.round(moved / (2 * Math.PI));
    finger = angle;
  });
  // Covers letting go, and the browser taking the touch over to scroll.
  canvas.addEventListener("lostpointercapture", () => (motor.hand = null));

  return {
    motor,
    play(value: boolean) {
      playing = value;
      update();
    },
    dispose() {
      cancelAnimationFrame(request);
      sizes.disconnect();
      onScreen.disconnect();
      document.removeEventListener("visibilitychange", update);
    },
  };
}

/** A brushless motor to drive three ways, load, and grab. */
export default function MotorPlayer({ onMode }: { onMode: (mode: Mode) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const speedText = useRef<HTMLElement>(null);
  const currentText = useRef<HTMLElement>(null);
  const sim = useRef<ReturnType<typeof run> | null>(null);
  const [mode, setMode] = useState<Mode>("foc");
  const [target, setTarget] = useState(45);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    stage.current!.append(canvas);
    const created = run(canvas, speedText.current!, currentText.current!, () => setPlaying(true));
    sim.current = created;
    return () => {
      created.dispose();
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    const { motor } = sim.current!;
    motor.setMode(mode);
    motor.target = target / RPM;
    motor.loaded = loaded;
    onMode(mode);
  }, [mode, target, loaded, onMode]);
  useEffect(() => sim.current!.play(playing), [playing]);

  return (
    <>
      <div className="sim-stage">
        <div
          ref={stage}
          className="motor-view"
          role="img"
          aria-label="Cutaway of a brushless motor: a ring of magnets turning around twelve coils, with a graph of the current in its three phases."
        />
        <div className="motor-numbers">
          <span style={{ color: MAGNETS_COLOR }}>↑ Magnets</span>
          <span style={{ color: FIELD_COLOR }}>↑ Coils</span>
          <span>
            <b ref={speedText}>0</b> rpm
          </span>
          <span>
            <b ref={currentText}>0.0</b> A
          </span>
        </div>
      </div>
      <div className="sim-controls">
        <div className="sim-row">
          <Button
            className="sim-button"
            aria-label={playing ? "Pause motor" : "Play motor"}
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
            aria-label="How the motor is driven"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[mode]}
            onSelectionChange={(keys) => setMode([...keys][0] as Mode)}
          >
            {MODES.map(([id, name]) => (
              <ToggleButton key={id} id={id} className="sim-button">
                {name}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </div>
        <div className="sim-row">
          <span className="sim-hint" aria-hidden="true">
            Speed
          </span>
          <Slider
            className="sim-slider"
            aria-label="Target speed, rpm"
            value={target}
            minValue={-TOP_SPEED}
            maxValue={TOP_SPEED}
            step={5}
            onChange={(value) => setTarget(value as number)}
          >
            <SliderTrack className="sim-track">
              <SliderThumb className="sim-thumb" />
            </SliderTrack>
          </Slider>
          <ToggleButton className="sim-button motor-load" isSelected={loaded} onChange={setLoaded}>
            Add load
          </ToggleButton>
        </div>
      </div>
    </>
  );
}
