import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { load, type Bundle } from "./blower/data";
import "./blower/player.css";

const BlowerPlayer = lazy(() => import("./blower/BlowerPlayer"));

const Still = ({ status }: { status?: string }) => (
  <>
    <div className="sim-stage">
      <img
        src="/photos/roboticist.jpg"
        alt="Simulation of air streaming through a spinning centrifugal blower, colored by speed from slow blue at the inlet to fast orange through the blades."
        loading="lazy"
      />
      {status && (
        <p className="sim-status" role="status">
          {status}
        </p>
      )}
    </div>
    <div className="sim-controls" />
  </>
);

/** An interactive airflow simulation. Shows a still picture until it is on screen and its data has loaded. */
export function BlowerSim() {
  const root = useRef<HTMLDivElement>(null);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [status, setStatus] = useState<string>();

  useEffect(() => {
    let timer: number | undefined;
    const start = () => {
      observer.disconnect();
      if (!document.createElement("canvas").getContext("webgl2")) {
        setStatus("This browser can't run the 3D simulation.");
        return;
      }
      setStatus("Loading the simulation…");
      load().then(setBundle, (error: unknown) => {
        console.error(error);
        setStatus("The 3D simulation didn't load.");
      });
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        // Scrolling straight past should not download it.
        if (entry.isIntersecting) timer = window.setTimeout(start, 400);
      },
      { threshold: 0.25 },
    );
    observer.observe(root.current!);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={root}>
      {bundle ? (
        <Suspense fallback={<Still status={status} />}>
          <BlowerPlayer bundle={bundle} />
        </Suspense>
      ) : (
        <Still status={status} />
      )}
    </div>
  );
}
