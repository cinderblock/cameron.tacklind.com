/** A small brushless motor with a flywheel, and three ways to drive it. SI units throughout. */

export type Mode = "open" | "six" | "foc";

/** Twelve coils around seven pairs of magnets, as in many small outrunner motors. */
export const TEETH = 12;
export const POLE_PAIRS = 7;

const RESISTANCE = 1;
const INDUCTANCE = 1e-3;
/** Magnet flux through one phase. */
const FLUX = 0.008;
const INERTIA = 2e-3;
const DRAG = 7e-3;
/** The load rubs with a steady torque: less than closed-loop control can give, more than open loop can. */
const LOAD = 0.17;
const BUS = 12;
export const MAX_CURRENT = 3;
const OPEN_LOOP_CURRENT = 2;
/** Current loop gains for a 200 Hz bandwidth, tuned as usual from the coils' inductance and resistance. */
const BANDWIDTH = 2 * Math.PI * 200;
const CURRENT_P = INDUCTANCE * BANDWIDTH;
const CURRENT_I = RESISTANCE * BANDWIDTH;
const SPEED_P = 1.2;
const SPEED_I = 10;
/** How quickly the wanted speed may change, so a new target spins up instead of jumping. */
const RAMP = 12;
/** A hand on the rotor: a spring from the finger to where it took hold, no stronger than a hand. */
const HAND = { spring: 8, damping: 0.08, limit: 0.5 };

/** Length of one simulation step, seconds. */
export const STEP = 5e-5;
const TAU = 2 * Math.PI;
const PHASE_AXES = [0, TAU / 3, (2 * TAU) / 3];
/** Turns a vector by `angle`: the inverse Park transform. Turning by `-angle` is the Park transform. */
const turn = ([x, y]: number[], angle: number) => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c - y * s, x * s + y * c];
};
const clamp = (x: number, limit: number) =>
  Math.min(limit, Math.max(-limit, x));

/** Each tooth's place in the electrical turn, set so phase A's coils straddle zero. */
const toothAngle = (k: number) => (k * TAU * POLE_PAIRS) / TEETH - TAU / 24;
/** The same shift on the rotor itself: how far a magnet sits past the first tooth at angle zero. */
export const MAGNET_OFFSET = TAU / 24 / POLE_PAIRS;

/** Which phase each tooth's coil belongs to, and which way it is wound. */
export const COILS = Array.from({ length: TEETH }, (_, k) => {
  const pulls = PHASE_AXES.map((axis) => Math.cos(toothAngle(k) - axis));
  const phase = pulls.reduce(
    (best, pull, i) => (Math.abs(pull) > Math.abs(pulls[best]) ? i : best),
    0,
  );
  return { phase, turns: Math.sign(pulls[phase]) };
});

export class Motor {
  mode: Mode = "foc";
  /** Wanted speed, rad/s. */
  target = 0;
  loaded = false;
  /** The angle a hand is pulling the rotor to, if one is on it. */
  hand: number | null = null;

  /** Rotor angle and speed, rad and rad/s. */
  angle = 0;
  speed = 0;
  /** Motor torque, N·m. */
  torque = 0;
  /** Current as a vector: as long as the phases' peak, pointing the way the coils' field does. */
  private i = [0, 0];
  private ramped = 0;
  private integral = 0;
  /** What the two current loops have added up, in volts. */
  private settled = [0, 0];
  private openAngle = 0;
  private spare = 0;

  /** Where the magnets point, in the electrical turn. */
  get magnetAngle() {
    return this.angle * POLE_PAIRS;
  }

  get fieldAngle() {
    return Math.atan2(this.i[1], this.i[0]);
  }

  get current() {
    return Math.hypot(this.i[0], this.i[1]);
  }

  get phases() {
    return PHASE_AXES.map(
      (axis) => this.i[0] * Math.cos(axis) + this.i[1] * Math.sin(axis),
    );
  }

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.integral = 0;
    this.settled = [0, 0];
    this.ramped = this.speed;
    // Open loop takes over with its field on the magnets.
    this.openAngle = this.magnetAngle;
  }

  /** Moves time on by `seconds`, calling `sample` after each step. */
  advance(seconds: number, sample?: () => void) {
    this.spare += seconds;
    while (this.spare >= STEP) {
      this.spare -= STEP;
      this.step(STEP);
      sample?.();
    }
  }

  private step(dt: number) {
    const magnets = this.magnetAngle;
    this.ramped += clamp(this.target - this.ramped, RAMP * dt);

    // Each drive picks a frame to control the current in, and the current it wants there.
    let frame = this.openAngle;
    let wanted = [OPEN_LOOP_CURRENT, 0];
    if (this.mode === "open") {
      this.openAngle += this.ramped * POLE_PAIRS * dt;
    } else {
      const error = this.ramped - this.speed;
      const asked = SPEED_P * error + this.integral;
      const strength = clamp(asked, MAX_CURRENT);
      // Don't add up error the motor has no current left to correct.
      if (asked === strength || Math.sign(asked) !== Math.sign(error))
        this.integral += SPEED_I * error * dt;
      if (this.mode === "foc") {
        // The rotor's own frame: nothing along the magnets (d), all of it across them (q), where it makes torque.
        frame = magnets;
        wanted = [0, strength];
      } else {
        // Three on-off sensors only tell which sixth of the turn the magnets are in, so the frame moves in jumps.
        const sixth = TAU / 6;
        frame = (Math.floor((magnets + TAU / 4) / sixth) + 0.5) * sixth;
        wanted = [strength, 0];
      }
    }

    // Two PI loops in that frame set the voltage, up to what the supply can give.
    const measured = turn(this.i, -frame);
    const errors = wanted.map((w, n) => w - measured[n]);
    const asked = errors.map((e, n) => CURRENT_P * e + this.settled[n]);
    const scale = Math.min(
      1,
      BUS / Math.sqrt(3) / Math.hypot(asked[0], asked[1]),
    );
    if (scale === 1)
      this.settled = this.settled.map((s, n) => s + CURRENT_I * errors[n] * dt);
    const volts = turn([asked[0] * scale, asked[1] * scale], frame);

    // The motor: resistance, inductance, and the spinning magnets decide what current flows.
    const spin = FLUX * POLE_PAIRS * this.speed;
    const back = [-spin * Math.sin(magnets), spin * Math.cos(magnets)];
    this.i = this.i.map(
      (i, n) => i + ((volts[n] - RESISTANCE * i - back[n]) / INDUCTANCE) * dt,
    );

    this.torque =
      1.5 *
      POLE_PAIRS *
      FLUX *
      (this.i[1] * Math.cos(magnets) - this.i[0] * Math.sin(magnets));
    let outside = -DRAG * this.speed;
    if (this.loaded) outside -= LOAD * Math.tanh(this.speed / 0.05);
    if (this.hand !== null)
      outside += clamp(
        HAND.spring * (this.hand - this.angle) - HAND.damping * this.speed,
        HAND.limit,
      );
    this.speed += ((this.torque + outside) / INERTIA) * dt;
    this.angle += this.speed * dt;
  }
}
