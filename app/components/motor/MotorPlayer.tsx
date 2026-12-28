import { useEffect, useRef, useState } from "react";
import { ToggleButton } from "react-aria-components";
import { CenteredSlider, Choice, PlayButton } from "../sims/controls";
import { animate, prefersStill } from "../sims/loop";
import { draw, FIELD_COLOR, MAGNETS_COLOR, motorPlace, SAMPLES } from "./draw";
import { Motor, STEP, type Mode } from "./motor";

const RPM = 60 / (2 * Math.PI);
const TOP_SPEED = 90;
/** The current graph takes a point every two milliseconds. */
const SAMPLE_STEPS = Math.round(0.002 / STEP);

const ABOUT: Record<Mode, string> = {
  open: "No feedback, so a load stalls it.",
  six: "Switches in six steps. Slow it to see them.",
  foc: "Coils pull 90° ahead. Try to stop it by hand.",
};

/** Runs the motor on a canvas until disposed. */
function run(
  canvas: HTMLCanvasElement,
  grip: HTMLElement,
  speed: HTMLElement,
  current: HTMLElement,
  onGrab: () => void,
) {
  const motor = new Motor();
  const history: number[][] = [];
  let sinceSample = 0;
  /** The pointer holding the rotor, and where it is around the shaft. */
  let finger: { id: number; angle: number } | null = null;

  const advance = (seconds: number) =>
    motor.advance(seconds, () => {
      if (++sinceSample < SAMPLE_STEPS) return;
      sinceSample = 0;
      history.push(motor.phases);
      if (history.length > SAMPLES) history.shift();
    });
  const write = () => {
    // No "-0" while it trembles around a stop.
    speed.textContent = String(Math.round(motor.speed * RPM) || 0);
    current.textContent = motor.current.toFixed(1);
  };
  const loop = animate(canvas, {
    advance,
    write,
    paint: (context, w, h) =>
      draw(context, motor, history, finger && finger.angle, w, h),
  });

  // Holding the rotor: it follows the finger around the shaft.
  const pointerAngle = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const { x, y, r } = motorPlace(box.height);
    const dx = e.clientX - box.left - x;
    const dy = y - (e.clientY - box.top);
    return { angle: Math.atan2(dy, dx), out: Math.hypot(dx, dy) / r };
  };
  /** Around the middle of the shaft, tiny moves are big turns. */
  const tooClose = 0.15;
  const grab = (e: PointerEvent) => {
    const { angle, out } = pointerAngle(e);
    if (finger || out < tooClose || e.button !== 0) return;
    grip.setPointerCapture(e.pointerId);
    finger = { id: e.pointerId, angle };
    motor.hand = motor.angle;
    onGrab();
  };
  const drag = (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    const { angle, out } = pointerAngle(e);
    if (out < tooClose) return;
    const moved = angle - finger.angle;
    motor.hand! += moved - 2 * Math.PI * Math.round(moved / (2 * Math.PI));
    finger.angle = angle;
  };
  // Covers letting go, and the browser taking the touch away.
  const release = (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    finger = null;
    motor.hand = null;
  };
  grip.addEventListener("pointerdown", grab);
  grip.addEventListener("pointermove", drag);
  grip.addEventListener("lostpointercapture", release);

  return {
    motor,
    play: loop.play,
    /** Skips the start, so a paused motor shows itself running and not a blank. */
    settle() {
      advance(1.5);
      loop.paint();
      write();
    },
    dispose() {
      loop.dispose();
      grip.removeEventListener("pointerdown", grab);
      grip.removeEventListener("pointermove", drag);
      grip.removeEventListener("lostpointercapture", release);
    },
  };
}

/** A brushless motor to drive three ways, load, and grab. */
export default function MotorPlayer({
  onHint,
}: {
  onHint: (hint: string) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const speedText = useRef<HTMLElement>(null);
  const currentText = useRef<HTMLElement>(null);
  const sim = useRef<ReturnType<typeof run> | null>(null);
  const [mode, setMode] = useState<Mode>("foc");
  const [target, setTarget] = useState(50);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(() => !prefersStill());

  useEffect(() => {
    const canvas = document.createElement("canvas");
    stage.current!.append(canvas);
    const created = run(
      canvas,
      grip.current!,
      speedText.current!,
      currentText.current!,
      () => setPlaying(true),
    );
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
  }, [mode, target, loaded]);
  useEffect(() => onHint(ABOUT[mode]), [mode, onHint]);
  useEffect(() => sim.current!.play(playing), [playing]);
  useEffect(() => {
    if (!playing) sim.current!.settle();
    // Only for a motor that starts out paused.
  }, []);

  return (
    <>
      <div className="sim-stage">
        <div
          ref={stage}
          className="sim-canvas"
          role="img"
          aria-label="Cutaway of a brushless motor: a ring of magnets turning around twelve coils, with a graph of the current in its three phases."
        />
        <div ref={grip} className="motor-grip" />
        <div className="motor-numbers">
          <span style={{ color: MAGNETS_COLOR }}>Magnets</span>
          <span style={{ color: FIELD_COLOR }}>Coils’ pull</span>
          <span>
            <b ref={speedText}>0</b> rpm
          </span>
          <span>Current</span>
          <span>
            <b ref={currentText}>0.0</b> A
          </span>
        </div>
      </div>
      <div className="sim-controls">
        <div className="sim-row">
          <PlayButton what="motor" playing={playing} onChange={setPlaying} />
          <Choice
            label="How the motor is driven"
            value={mode}
            options={[
              ["open", "Open loop"],
              ["six", "Six-step"],
              ["foc", "FOC", "FOC, field-oriented control"],
            ]}
            onChange={setMode}
          />
        </div>
        <div className="sim-row">
          <CenteredSlider
            name="Speed"
            label="Target speed, rpm"
            value={target}
            most={TOP_SPEED}
            step={10}
            onChange={setTarget}
          />
          <ToggleButton
            className="sim-button sim-action"
            isSelected={loaded}
            onChange={setLoaded}
          >
            Load
          </ToggleButton>
        </div>
      </div>
    </>
  );
}
