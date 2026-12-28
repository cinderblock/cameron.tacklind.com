/** Runs a 2D canvas: sized for the screen, and only moving while playing and in view. */
export function animate(
  canvas: HTMLCanvasElement,
  sim: {
    /** Moves the simulation on. */
    advance(seconds: number): void;
    /** Draws it on `w` by `h` CSS pixels. */
    paint(context: CanvasRenderingContext2D, w: number, h: number): void;
    /** Writes any numbers shown as text, a few times a second and on stopping. */
    write?(): void;
  },
) {
  const context = canvas.getContext("2d")!;
  let playing = false;
  let visible = true;
  let running = false;
  let request = 0;
  let last = 0;
  let nextText = 0;

  const paint = () => {
    context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    sim.paint(context, canvas.clientWidth, canvas.clientHeight);
  };
  const loop = (now: number) => {
    // After a stall, carry on instead of catching up.
    sim.advance(Math.min(0.05, Math.max(0, (now - last) / 1000)));
    last = now;
    paint();
    if (now >= nextText) {
      nextText = now + 200;
      sim.write?.();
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
      sim.write?.();
    }
  };

  const sizes = new ResizeObserver(() => {
    if (!canvas.clientWidth) return;
    const scale = Math.min(window.devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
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

  return {
    paint,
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

export const prefersStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
