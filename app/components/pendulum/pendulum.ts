import { lqr, solve, zeros } from "./matrix";

/** One to three poles, end on end, balanced on a cart that can only push sideways. SI units throughout. */

const GRAVITY = 9.81;
const CART_MASS = 0.6;
/** Each pole is a light rod with a weight at its end. */
const WEIGHT = 0.12;
/** All the poles together are this long, however many there are. */
const HEIGHT = 0.66;
const CART_DRAG = 0.4;
const JOINT_DRAG = 4e-4;
const MOST_FORCE = 60;
/** The cart can go this far each way. */
export const TRACK = 0.9;
/** Beyond this lean, a pole is falling, and the motor lets go. */
const LOST = 1;
/** After a fall it swings free, and then is set upright again, for this many seconds each. */
const SWING_TIME = 2.5;
const LIFT_TIME = 1.5;
/** Pushes this many seconds apart or less count as one burst. */
const PUSH_REST = 1;
/** A hand: a spring from the finger. Pulling further than `gentle` puts more in, up to full strength at `yank`. */
const HAND = { spring: 25, damping: 0.6, limit: 4, gentle: 0.25, yank: 0.4 };
/** Up to `gentle`, the most a hand pulls a balancing weight with, for one to three poles: what they can take. */
const GENTLE = [1.2, 0.15, 0.05];
/** How quickly the cart follows a new target position, rad/s. */
const FOLLOW = 2.2;

const STEP = 1e-3;
const CONTROL_STEPS = 5;
const clamp = (x: number, limit: number) =>
  Math.min(limit, Math.max(-limit, x));
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export class Pendulum {
  readonly links: number;
  readonly length: number;
  /** The cart's position, then each pole's angle from straight up. */
  at: number[];
  /** How fast each of those changes. */
  rate: number[];
  /** What the motor pushes the cart with, N. */
  force = 0;
  state: "balancing" | "fallen" | "lifting" = "balancing";
  /** Where the cart should be. */
  target = 0;
  /** Which weight a hand has hold of, counting up from 1, and where it pulls it to. */
  hand: { on: number; x: number; y: number } | null = null;

  /** How much the controller pushes for each unit of error in position, angles, and their speeds. */
  private gains: number[];
  /** The target, smoothed into something the cart can follow: position and speed. */
  private lead = [0, 0];
  private since = 0;
  private side = -1;
  private sincePush = Infinity;
  private liftFrom: number[] = [];
  private spare = 0;
  private steps = 0;

  constructor(links: number) {
    this.links = links;
    this.length = HEIGHT / links;
    this.at = [0, ...new Array<number>(links).fill(0)];
    this.rate = this.at.map(() => 0);
    this.gains = this.design();
  }

  /** The weight carried by pole `j`, counting from 1: its own and every one above. */
  private carried(j: number) {
    return WEIGHT * (this.links - j + 1);
  }

  /** The mass matrix: how hard each coordinate is to speed up, and how they drag each other along. */
  private mass(at: number[]) {
    const M = zeros(this.links + 1);
    M[0][0] = CART_MASS + this.carried(1);
    for (let j = 1; j <= this.links; j++) {
      M[0][j] = M[j][0] = this.carried(j) * this.length * Math.cos(at[j]);
      for (let k = 1; k <= this.links; k++)
        M[j][k] =
          this.carried(Math.max(j, k)) *
          this.length ** 2 *
          Math.cos(at[j] - at[k]);
    }
    return M;
  }

  /** Turning force on pole `j` from the friction in the joints at its two ends. */
  private rub(rate: number[], j: number) {
    const below = j > 1 ? rate[j - 1] : 0;
    const above = j < this.links ? rate[j] - rate[j + 1] : 0;
    return -JOINT_DRAG * (rate[j] - below + above);
  }

  /** Near upright the motion is close to linear, and there the best gains can be worked out. */
  private design() {
    const n = this.links + 1;
    const upright = new Array<number>(n).fill(0);
    // Speeding up from each position error, then from each speed, then from the motor's push.
    const pushes = zeros(n, 2 * n + 1);
    for (let j = 1; j < n; j++)
      pushes[j][j] = this.carried(j) * GRAVITY * this.length;
    pushes[0][n] = -CART_DRAG;
    for (let k = 1; k < n; k++) {
      const moving = upright.map((_, i) => Number(i === k));
      for (let j = 1; j < n; j++) pushes[j][n + k] = this.rub(moving, j);
    }
    pushes[0][2 * n] = 1;
    const speedUp = solve(this.mass(upright), pushes);
    const a = [
      ...upright.map((_, r) =>
        new Array<number>(2 * n).fill(0).map((_, c) => Number(c === n + r)),
      ),
      ...speedUp.map((row) => row.slice(0, 2 * n)),
    ];
    const b = [
      ...upright.map(() => [0]),
      ...speedUp.map((row) => [row[2 * n]]),
    ];
    const cost = [
      40,
      ...new Array<number>(this.links).fill(100),
      4,
      ...new Array<number>(this.links).fill(1),
    ];
    return lqr(a, b, cost, 0.05, STEP * CONTROL_STEPS);
  }

  /** Where the cart (0) and each weight are. */
  points(at = this.at) {
    const points = [{ x: at[0], y: 0 }];
    for (let j = 1; j <= this.links; j++) {
      const { x, y } = points[j - 1];
      points.push({
        x: x + this.length * Math.sin(at[j]),
        y: y + this.length * Math.cos(at[j]),
      });
    }
    return points;
  }

  /**
   * A sideways knock that tips the poles over as one, by the speed the top gains.
   * Knocks in quick succession go the same way, so they add up; after a rest, it takes turns.
   */
  push(speed: number) {
    if (this.state === "lifting") return;
    if (this.sincePush > PUSH_REST) this.side *= -1;
    this.sincePush = 0;
    this.rate = this.rate.map((r, k) =>
      k ? r + (this.side * speed) / HEIGHT : r,
    );
  }

  advance(seconds: number) {
    this.spare += seconds;
    while (this.spare >= STEP) {
      this.spare -= STEP;
      this.step();
    }
  }

  private accelerations(at: number[], rate: number[]) {
    const { length } = this;
    const forces = at.map(() => 0);
    forces[0] = this.force - CART_DRAG * rate[0];
    for (let j = 1; j <= this.links; j++) {
      const load = this.carried(j) * length;
      forces[0] += load * Math.sin(at[j]) * rate[j] ** 2;
      forces[j] += load * GRAVITY * Math.sin(at[j]) + this.rub(rate, j);
      for (let k = 1; k <= this.links; k++)
        forces[j] -=
          this.carried(Math.max(j, k)) *
          length ** 2 *
          Math.sin(at[j] - at[k]) *
          rate[k] ** 2;
    }
    if (this.hand) {
      const { on, x, y } = this.hand;
      const held = this.points(at)[on];
      let vx = rate[0];
      let vy = 0;
      for (let j = 1; j <= on; j++) {
        vx += length * Math.cos(at[j]) * rate[j];
        vy -= length * Math.sin(at[j]) * rate[j];
      }
      const far =
        (Math.hypot(x - held.x, y - held.y) - HAND.gentle) /
        (HAND.yank - HAND.gentle);
      const effort =
        this.state === "balancing" ? Math.min(1, Math.max(0, far)) : 1;
      const limit =
        GENTLE[this.links - 1] +
        (HAND.limit - GENTLE[this.links - 1]) * effort ** 2;
      let fx = HAND.spring * (x - held.x) - HAND.damping * vx;
      let fy = HAND.spring * (y - held.y) - HAND.damping * vy;
      const most = Math.min(1, limit / Math.hypot(fx, fy));
      fx *= most;
      fy *= most;
      forces[0] += fx;
      for (let j = 1; j <= on; j++)
        forces[j] += length * (fx * Math.cos(at[j]) - fy * Math.sin(at[j]));
    }
    return solve(
      this.mass(at),
      forces.map((f) => [f]),
    ).map(([a]) => a);
  }

  private control() {
    if (this.state !== "balancing") {
      this.force = 0;
      return;
    }
    const n = this.links + 1;
    const error = [...this.at, ...this.rate];
    error[0] -= this.lead[0];
    error[n] -= this.lead[1];
    this.force = clamp(
      -error.reduce((sum, e, k) => sum + e * this.gains[k], 0),
      MOST_FORCE,
    );
  }

  private step() {
    this.since += STEP;
    this.sincePush += STEP;
    if (this.state === "lifting") {
      this.lift();
      return;
    }
    const [x, v] = this.lead;
    this.lead = [
      x + v * STEP,
      v + (FOLLOW ** 2 * (this.target - x) - 2 * FOLLOW * v) * STEP,
    ];
    if (this.steps++ % CONTROL_STEPS === 0) this.control();

    // Runge-Kutta, because loose poles are chaotic and simpler methods add energy.
    const move = (from: number[], by: number[], dt: number) =>
      from.map((f, k) => f + by[k] * dt);
    const v1 = this.rate;
    const a1 = this.accelerations(this.at, v1);
    const v2 = move(this.rate, a1, STEP / 2);
    const a2 = this.accelerations(move(this.at, v1, STEP / 2), v2);
    const v3 = move(this.rate, a2, STEP / 2);
    const a3 = this.accelerations(move(this.at, v2, STEP / 2), v3);
    const v4 = move(this.rate, a3, STEP);
    const a4 = this.accelerations(move(this.at, v3, STEP), v4);
    this.at = this.at.map(
      (q, k) => q + ((v1[k] + 2 * v2[k] + 2 * v3[k] + v4[k]) * STEP) / 6,
    );
    this.rate = this.rate.map(
      (r, k) => r + ((a1[k] + 2 * a2[k] + 2 * a3[k] + a4[k]) * STEP) / 6,
    );

    // The ends of the track stop the cart.
    if (Math.abs(this.at[0]) > TRACK) {
      this.at[0] = clamp(this.at[0], TRACK);
      if (this.at[0] * this.rate[0] > 0) this.rate[0] = 0;
    }

    if (
      this.state === "balancing" &&
      this.at.slice(1).some((a) => Math.abs(a) > LOST)
    )
      this.enter("fallen");
    if (this.state === "fallen") {
      // Wait for a hand to let go.
      if (this.hand) this.since = 0;
      if (this.since > SWING_TIME) {
        this.liftFrom = this.at.map((q, k) => (k ? wrap(q) : q));
        this.enter("lifting");
      }
    }
  }

  private enter(state: Pendulum["state"]) {
    this.state = state;
    this.since = 0;
    this.force = 0;
  }

  /** Sets it upright, as a person would before switching the motor on. */
  private lift() {
    const t = Math.min(1, this.since / LIFT_TIME);
    const left = 1 - t * t * (3 - 2 * t);
    this.at = this.liftFrom.map((q) => q * left);
    this.rate = this.at.map(() => 0);
    if (t < 1) return;
    this.lead = [0, 0];
    this.enter("balancing");
  }
}
