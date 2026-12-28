import { lazy, Suspense, useEffect, useRef, useState } from "react";
import roboticist from "../images/roboticist.jpg?picture";
import { FIGURE_SIZES, Picture } from "./Picture";
import { load, type Bundle } from "./blower/data";
import "./blower/player.css";

const importPlayer = () => import("./blower/BlowerPlayer");
const BlowerPlayer = lazy(importPlayer);

const Still = ({ status }: { status?: string }) => (
  <>
    <div className="sim-stage">
      <Picture
        src={roboticist}
        sizes={FIGURE_SIZES}
        alt="Simulation of air streaming through a spinning centrifugal blower, colored by speed from slow blue at the inlet to fast orange through the blades."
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

/** An interactive airflow simulation. Shows a still picture until it has loaded, which starts one section early. */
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
      Promise.all([load(), importPlayer()]).then(
        ([data]) => setBundle(data),
        (error: unknown) => {
          console.error(error);
          setStatus("The 3D simulation didn't load.");
        },
      );
    };
    const { connection } = navigator as { connection?: { saveData: boolean } };
    const saveData = connection?.saveData;
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        // Scrolling straight past should not download it.
        if (entry.isIntersecting) timer = window.setTimeout(start, 400);
      },
      // Reaching the section above counts. Margins only apply to the element that scrolls, so name it.
      {
        root: root.current!.closest(".page"),
        rootMargin: saveData ? "0px" : "0px 0px 50% 0px",
      },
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
