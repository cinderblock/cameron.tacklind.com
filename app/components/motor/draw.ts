import {
  COILS,
  MAGNET_OFFSET,
  MAX_CURRENT,
  POLE_PAIRS,
  TEETH,
  type Motor,
} from "./motor";

const TAU = 2 * Math.PI;
const PHASES = ["#f0913a", "#35c2a8", "#b98cf5"];
const NORTH = [221, 92, 78];
const SOUTH = [74, 124, 214];
const STEEL = [74, 84, 100];
export const MAGNETS_COLOR = "#e8ecf2";
export const FIELD_COLOR = "#ffe066";

/** How many points of current history the graph shows, newest last. */
export const SAMPLES = 175;

const rgb = (c: number[]) => `rgb(${c.map(Math.round).join()})`;
const blend = (from: number[], to: number[], amount: number) =>
  from.map((f, n) => f + (to[n] - f) * amount);

/** Where the motor sits in a stage `h` tall, in CSS pixels. */
export const motorPlace = (h: number) => ({
  x: h * 0.49,
  y: h * 0.5,
  r: h * 0.46,
});

/** The motor seen end on: coils stay still in the middle, and the ring of magnets turns around them. */
function drawMotor(
  c: CanvasRenderingContext2D,
  motor: Motor,
  grip: number | null,
) {
  const phases = motor.phases;

  c.fillStyle = rgb(STEEL);
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.arc(0, 0, 0.92, 0, TAU, true);
  c.fill();
  const pole = TAU / (2 * POLE_PAIRS);
  for (let k = 0; k < 2 * POLE_PAIRS; k++) {
    // A coil's north end pulls on a south pole, so the magnet that counts as zero is a south.
    c.fillStyle = rgb(k % 2 ? NORTH : SOUTH);
    const at = motor.angle + MAGNET_OFFSET + k * pole;
    c.beginPath();
    c.arc(0, 0, 0.92, at - pole * 0.45, at + pole * 0.45);
    c.arc(0, 0, 0.81, at + pole * 0.45, at - pole * 0.45, true);
    c.fill();
  }
  // A mark on the outside makes slow turning easy to see.
  c.fillStyle = MAGNETS_COLOR;
  c.beginPath();
  c.arc(
    0.96 * Math.cos(motor.angle),
    0.96 * Math.sin(motor.angle),
    0.026,
    0,
    TAU,
  );
  c.fill();

  c.fillStyle = rgb(STEEL);
  c.beginPath();
  c.arc(0, 0, 0.3, 0, TAU);
  c.arc(0, 0, 0.13, 0, TAU, true);
  c.fill();
  COILS.forEach(({ phase, turns }, k) => {
    const current = (phases[phase] * turns) / MAX_CURRENT;
    const strength = Math.min(1, Math.abs(current));
    c.save();
    c.rotate((k * TAU) / TEETH);
    c.fillStyle = rgb(STEEL);
    c.fillRect(0.28, -0.045, 0.45, 0.09);
    // The tooth takes on the color of the pole its coil makes it.
    c.fillStyle = rgb(
      blend(STEEL, current > 0 ? NORTH : SOUTH, Math.sqrt(strength)),
    );
    c.beginPath();
    c.arc(0, 0, 0.785, -0.21, 0.21);
    c.arc(0, 0, 0.71, 0.21, -0.21, true);
    c.fill();
    for (let turn = 0; turn < 5; turn++) {
      c.globalAlpha = 0.3 + 0.7 * Math.sqrt(strength);
      c.fillStyle = PHASES[phase];
      c.beginPath();
      c.roundRect(0.4 + turn * 0.056, -0.1, 0.044, 0.2, 0.02);
      c.fill();
    }
    c.restore();
  });

  if (grip === null) return;
  c.strokeStyle = "#fff";
  c.fillStyle = "rgba(255, 255, 255, 0.35)";
  c.lineWidth = 0.025;
  c.beginPath();
  c.arc(0.88 * Math.cos(grip), 0.88 * Math.sin(grip), 0.1, 0, TAU);
  c.fill();
  c.stroke();
}

function arrow(
  c: CanvasRenderingContext2D,
  angle: number,
  length: number,
  color: string,
) {
  c.save();
  c.rotate(angle);
  c.strokeStyle = c.fillStyle = color;
  c.lineWidth = 0.1;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(Math.max(0, length - 0.2), 0);
  c.stroke();
  c.beginPath();
  c.moveTo(length, 0);
  c.lineTo(length - 0.3, 0.17);
  c.lineTo(length - 0.3, -0.17);
  c.fill();
  c.restore();
}

/** Which way the coils pull, seen riding along with the magnets, which always point up. */
function drawDial(c: CanvasRenderingContext2D, motor: Motor) {
  c.strokeStyle = "#3a4452";
  c.lineWidth = 0.04;
  c.beginPath();
  c.arc(0, 0, 0.98, 0, TAU);
  // Marks at each quarter turn: the strongest pull is a quarter turn from the magnets.
  for (let k = 0; k < 4; k++) {
    c.moveTo(0.78 * Math.cos((k * TAU) / 4), 0.78 * Math.sin((k * TAU) / 4));
    c.lineTo(0.98 * Math.cos((k * TAU) / 4), 0.98 * Math.sin((k * TAU) / 4));
  }
  c.stroke();
  arrow(c, TAU / 4, 0.9, MAGNETS_COLOR);
  const strength = Math.min(1, motor.current / MAX_CURRENT);
  if (strength > 0.01)
    arrow(
      c,
      TAU / 4 + motor.fieldAngle - motor.magnetAngle,
      0.35 + 0.55 * Math.sqrt(strength),
      FIELD_COLOR,
    );
}

/** The three currents over the last moments. */
function drawTraces(
  c: CanvasRenderingContext2D,
  history: number[][],
  w: number,
  h: number,
) {
  c.strokeStyle = "#3a4452";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, h / 2);
  c.lineTo(w, h / 2);
  c.stroke();
  c.lineWidth = 1.5;
  c.lineJoin = "round";
  PHASES.forEach((color, phase) => {
    c.strokeStyle = color;
    c.beginPath();
    history.forEach((sample, n) => {
      const x = w * (1 - (history.length - 1 - n) / (SAMPLES - 1));
      c.lineTo(x, (h / 2) * (1 - (0.95 * sample[phase]) / MAX_CURRENT));
    });
    c.stroke();
  });
}

/** Draws everything on a canvas `w` by `h` CSS pixels. `grip` is the angle of a finger holding the rotor. */
export function draw(
  c: CanvasRenderingContext2D,
  motor: Motor,
  history: number[][],
  grip: number | null,
  w: number,
  h: number,
) {
  // Angles grow counterclockwise, as in math, so up is positive here.
  const { x, y, r } = motorPlace(h);
  c.save();
  c.translate(x, y);
  c.scale(r, -r);
  drawMotor(c, motor, grip);
  c.restore();

  const left = h * 0.99;
  const side = w - left - 8;
  c.save();
  c.translate(left + side / 2, h * 0.2);
  const dial = Math.min(side / 2, h * 0.16);
  c.scale(dial, -dial);
  drawDial(c, motor);
  c.restore();

  c.save();
  c.translate(left, h * 0.75);
  drawTraces(c, history, side, h * 0.21);
  c.restore();
}
