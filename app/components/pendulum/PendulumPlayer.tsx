import { useEffect, useRef, useState } from "react";
import { Button } from "react-aria-components";
import { CenteredSlider, Choice, PlayButton } from "../sims/controls";
import { animate, prefersStill } from "../sims/loop";
import { Pendulum, TRACK } from "./pendulum";

type Poles = "1" | "2" | "3";

const TAU = 2 * Math.PI;
/** How much of the world the stage shows from top to bottom, in metres: room for the poles to stand or to hang. */
const VIEW = 1.75;
const POLE_COLORS = ["#35c2a8", "#b98cf5", "#f0913a"];
/** How far from the middle the cart can be sent, in centimetres. */
const FURTHEST = 60;
/** How close to the cart or a weight a finger has to be, in CSS pixels. */
const REACH = 30;
/** A knock each can recover from, but not from a quick run of them, by the speed the top gains, m/s. */
const PUSH: Record<Poles, number> = { "1": 2, "2": 0.5, "3": 0.33 };

/** Turns metres into places on a stage `w` by `h`. */
const place = (w: number, h: number) => ({
  scale: h / VIEW,
  x: w / 2,
  y: h * 0.51,
});

function draw(
  c: CanvasRenderingContext2D,
  sim: Pendulum,
  w: number,
  h: number,
) {
  const { scale, x, y } = place(w, h);
  c.save();
  c.translate(x, y);
  c.scale(scale, -scale);
  c.lineCap = "round";

  const end = TRACK + 0.12;
  c.strokeStyle = "#4a5464";
  c.lineWidth = 0.014;
  c.beginPath();
  c.moveTo(-end, -0.075);
  c.lineTo(end, -0.075);
  for (const side of [-end, end]) {
    c.moveTo(side, -0.075);
    c.lineTo(side, 0.03);
  }
  c.stroke();
  // Where the cart is meant to be.
  c.fillStyle = "#8fb8f5";
  c.beginPath();
  c.moveTo(sim.target, -0.095);
  c.lineTo(sim.target - 0.03, -0.145);
  c.lineTo(sim.target + 0.03, -0.145);
  c.fill();

  const points = sim.points();
  const cart = points[0].x;
  c.fillStyle = "#65738a";
  c.beginPath();
  c.roundRect(cart - 0.11, -0.05, 0.22, 0.09, 0.02);
  c.fill();
  c.fillStyle = "#b6c0ce";
  c.beginPath();
  for (const wheel of [-0.065, 0.065]) {
    c.moveTo(cart + wheel + 0.024, -0.052);
    c.arc(cart + wheel, -0.052, 0.024, 0, TAU);
  }
  c.fill();

  // How hard the motor pushes, and which way.
  const push =
    Math.sign(sim.force) * Math.min(0.3, Math.sqrt(Math.abs(sim.force)) * 0.07);
  if (Math.abs(push) > 0.03) {
    const from = cart + Math.sign(push) * 0.13;
    const tip = from + push;
    const back = Math.sign(push) * 0.045;
    c.strokeStyle = c.fillStyle = "#ffe066";
    c.lineWidth = 0.016;
    c.beginPath();
    c.moveTo(from, -0.005);
    c.lineTo(tip - back, -0.005);
    c.stroke();
    c.beginPath();
    c.moveTo(tip, -0.005);
    c.lineTo(tip - back, 0.025);
    c.lineTo(tip - back, -0.035);
    c.fill();
  }

  points.slice(1).forEach((point, k) => {
    c.strokeStyle = "#cfd7e2";
    c.lineWidth = 0.02;
    c.beginPath();
    c.moveTo(points[k].x, points[k].y);
    c.lineTo(point.x, point.y);
    c.stroke();
  });
  points.slice(1).forEach((point, k) => {
    c.fillStyle = POLE_COLORS[k];
    c.beginPath();
    c.arc(point.x, point.y, 0.042, 0, TAU);
    c.fill();
  });

  if (sim.hand) {
    const held = points[sim.hand.on];
    c.strokeStyle = "#fff";
    c.lineWidth = 0.008;
    c.beginPath();
    c.arc(held.x, held.y, 0.065, 0, TAU);
    c.stroke();
    c.setLineDash([0.015, 0.02]);
    c.beginPath();
    c.moveTo(held.x, held.y);
    c.lineTo(sim.hand.x, sim.hand.y);
    c.stroke();
  }
  c.restore();
}

/** Runs the cart and poles on a canvas until disposed. */
function run(
  canvas: HTMLCanvasElement,
  poles: number,
  on: {
    grab(): void;
    steer(to: number): void;
    state(state: Pendulum["state"]): void;
  },
) {
  const sim = new Pendulum(poles);
  let state = sim.state;
  const loop = animate(canvas, {
    advance(seconds) {
      sim.advance(seconds);
      if (sim.state !== state) on.state((state = sim.state));
    },
    paint: (context, w, h) => draw(context, sim, w, h),
  });

  const where = (e: { clientX: number; clientY: number }) => {
    const box = canvas.getBoundingClientRect();
    const { scale, x, y } = place(box.width, box.height);
    return {
      x: (e.clientX - box.left - x) / scale,
      y: (y - (e.clientY - box.top)) / scale,
      reach: REACH / scale,
    };
  };
  /** The cart (0) or weight nearest to a pointer, if any is within reach. */
  const nearest = (e: { clientX: number; clientY: number }) => {
    // Something else has hold of it while it is set upright.
    if (sim.state === "lifting") return null;
    const { x, y, reach } = where(e);
    const distances = sim.points().map((p) => Math.hypot(p.x - x, p.y - y));
    const best = distances.indexOf(Math.min(...distances));
    return distances[best] < reach ? best : null;
  };

  let finger: number | null = null;
  let held = 0;
  /** Dragging the cart tells the controller where to go; dragging a weight pulls on it. */
  const drag = (e: PointerEvent) => {
    const { x, y } = where(e);
    if (held) sim.hand = { on: held, x, y };
    else on.steer(Math.min(FURTHEST, Math.max(-FURTHEST, Math.round(x * 100))));
  };
  canvas.addEventListener("pointerdown", (e) => {
    const found = nearest(e);
    if (finger !== null || found === null || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    finger = e.pointerId;
    held = found;
    drag(e);
    on.grab();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (finger === null)
      canvas.style.cursor = nearest(e) === null ? "" : "grab";
    if (finger !== e.pointerId) return;
    canvas.style.cursor = "grabbing";
    drag(e);
  });
  canvas.addEventListener("lostpointercapture", (e) => {
    if (finger !== e.pointerId) return;
    finger = null;
    sim.hand = null;
    canvas.style.cursor = "";
  });
  // A touch on something to grab holds it; anywhere else, it scrolls the page.
  canvas.addEventListener(
    "touchstart",
    (e) => {
      if (finger !== null || nearest(e.changedTouches[0]) !== null)
        e.preventDefault();
    },
    { passive: false },
  );

  return { sim, play: loop.play, paint: loop.paint, dispose: loop.dispose };
}

/** A cart keeping one to three poles standing on end, to steer, pull at, and push over. */
export default function PendulumPlayer({
  onHint,
}: {
  onHint: (hint: string) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<ReturnType<typeof run> | null>(null);
  const [poles, setPoles] = useState<Poles>("1");
  const [target, setTarget] = useState(0);
  const [state, setState] = useState<Pendulum["state"]>("balancing");
  const [playing, setPlaying] = useState(() => !prefersStill());

  useEffect(() => {
    const canvas = document.createElement("canvas");
    stage.current!.append(canvas);
    const created = run(canvas, Number(poles), {
      grab: () => setPlaying(true),
      steer: setTarget,
      state: setState,
    });
    player.current = created;
    setState("balancing");
    return () => {
      created.dispose();
      canvas.remove();
    };
  }, [poles]);

  useEffect(() => {
    player.current!.sim.target = target / 100;
    player.current!.paint();
  }, [target, poles]);
  useEffect(() => player.current!.play(playing), [playing, poles]);
  useEffect(
    () => onHint("200 corrections a second. Drag or push it."),
    [onHint],
  );

  return (
    <>
      <div className="sim-stage">
        <div
          ref={stage}
          className="sim-canvas"
          role="img"
          aria-label={`A cart on a track, keeping ${poles === "1" ? "a pole" : `${poles} poles, end on end,`} balanced upright.`}
        />
        <p className="sim-status" role="status">
          {state === "fallen"
            ? "Down it goes."
            : state === "lifting"
              ? "Setting it upright…"
              : ""}
        </p>
      </div>
      <div className="sim-controls">
        <div className="sim-row">
          <PlayButton
            what="balancing"
            playing={playing}
            onChange={setPlaying}
          />
          <Choice
            label="Poles on the cart"
            value={poles}
            options={[
              ["1", "1 pole"],
              ["2", "2 poles"],
              ["3", "3 poles"],
            ]}
            onChange={setPoles}
          />
        </div>
        <div className="sim-row">
          <CenteredSlider
            name="Cart"
            label="Cart position, centimeters from the middle"
            value={target}
            most={FURTHEST}
            step={10}
            onChange={setTarget}
          />
          <Button
            className="sim-button sim-action"
            onPress={() => {
              player.current!.sim.push(PUSH[poles]);
              setPlaying(true);
            }}
          >
            Push
          </Button>
        </div>
      </div>
    </>
  );
}
