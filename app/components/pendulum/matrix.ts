/** Just enough matrix math to design the balancing controller. */

export type Matrix = number[][];

export const zeros = (rows: number, columns = rows): Matrix =>
  Array.from({ length: rows }, () => new Array<number>(columns).fill(0));

export const identity = (n: number): Matrix =>
  zeros(n).map((row, r) => row.map((_, c) => Number(r === c)));

export const transpose = (a: Matrix): Matrix =>
  a[0].map((_, c) => a.map((row) => row[c]));

export const add = (a: Matrix, b: Matrix): Matrix =>
  a.map((row, r) => row.map((x, c) => x + b[r][c]));

export const scale = (a: Matrix, by: number): Matrix =>
  a.map((row) => row.map((x) => x * by));

export const multiply = (a: Matrix, b: Matrix): Matrix =>
  a.map((row) =>
    b[0].map((_, c) => row.reduce((sum, x, k) => sum + x * b[k][c], 0)),
  );

/** Solves `a x = b` by Gaussian elimination, leaving both as they were. */
export function solve(a: Matrix, b: Matrix): Matrix {
  const n = a.length;
  const rows = a.map((row, r) => [...row, ...b[r]]);
  for (let k = 0; k < n; k++) {
    let pivot = k;
    for (let r = k + 1; r < n; r++)
      if (Math.abs(rows[r][k]) > Math.abs(rows[pivot][k])) pivot = r;
    [rows[k], rows[pivot]] = [rows[pivot], rows[k]];
    for (let r = 0; r < n; r++) {
      if (r === k) continue;
      const factor = rows[r][k] / rows[k][k];
      if (factor)
        for (let c = k; c < rows[r].length; c++)
          rows[r][c] -= factor * rows[k][c];
    }
  }
  return rows.map((row, r) => row.slice(n).map((x) => x / row[r]));
}

/**
 * The feedback gains that best trade error against effort (LQR), for `x' = a x + b u` controlled every `dt`.
 * Solves the Riccati equation by doubling: each round looks twice as far ahead.
 */
export function lqr(
  a: Matrix,
  b: Matrix,
  errorCost: number[],
  effortCost: number,
  dt: number,
): number[] {
  const n = a.length;
  // The exact motion over one step, holding the effort still, from a power series.
  const both = [
    ...a.map((row, r) => [...row, b[r][0]]),
    new Array<number>(n + 1).fill(0),
  ];
  let motion = identity(n + 1);
  let term = motion;
  for (let k = 1; k < 12; k++) {
    term = scale(multiply(term, both), dt / k);
    motion = add(motion, term);
  }
  const stepA = motion.slice(0, n).map((row) => row.slice(0, n));
  const stepB = motion.slice(0, n).map((row) => [row[n]]);

  let A = stepA;
  let G = scale(multiply(stepB, transpose(stepB)), 1 / effortCost);
  let H = identity(n).map((row, r) => row.map((x) => x * errorCost[r]));
  for (let round = 0; round < 20; round++) {
    const W = add(identity(n), multiply(G, H));
    const forward = solve(W, A);
    const spread = solve(W, G);
    const nextH = add(H, multiply(multiply(transpose(A), H), forward));
    G = add(G, multiply(multiply(A, spread), transpose(A)));
    A = multiply(A, forward);
    H = nextH;
  }
  const BtH = multiply(transpose(stepB), H);
  const effort = effortCost + multiply(BtH, stepB)[0][0];
  return multiply(BtH, stepA)[0].map((x) => x / effort);
}
