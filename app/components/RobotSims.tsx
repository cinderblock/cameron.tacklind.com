import { useState, type ComponentType } from "react";
import { BlowerSim } from "./BlowerSim";
import type { Mode } from "./motor/motor";

type Player = ComponentType<{ onMode: (mode: Mode) => void }>;

const ABOUT: Record<Mode, string> = {
  open: "No feedback, so a load stalls it.",
  six: "Switches in six steps. Watch the pull jump.",
  foc: "Coils pull 90° ahead. Try to stop it by hand.",
};

/** Two simulations in one frame: air through a blower, and a brushless motor. */
export function RobotSims() {
  const [view, setView] = useState<"airflow" | "motor">("airflow");
  const [mode, setMode] = useState<Mode>("foc");
  const [Motor, setMotor] = useState<Player | null>(null);
  const [failed, setFailed] = useState(false);

  const showMotor = () => {
    setView("motor");
    if (Motor) return;
    setFailed(false);
    import("./motor/MotorPlayer").then(
      (player) => setMotor(() => player.default),
      (error: unknown) => {
        console.error(error);
        setFailed(true);
      },
    );
  };

  return (
    <>
      <div className="sim-picker">
        <div className="sim-choice compact" role="group" aria-label="Simulation">
          <button
            type="button"
            className="sim-button"
            aria-pressed={view === "airflow"}
            onClick={() => setView("airflow")}
          >
            Airflow
          </button>
          <button type="button" className="sim-button" aria-pressed={view === "motor"} onClick={showMotor}>
            Motor
          </button>
        </div>
        <p className="sim-hint">{view === "airflow" ? "Air through a spinning blower." : ABOUT[mode]}</p>
      </div>
      {/* Both stay while hidden, so coming back finds them as they were. Neither draws off screen. */}
      <div hidden={view !== "airflow"}>
        <BlowerSim />
      </div>
      <div hidden={view !== "motor"}>
        {Motor ? (
          <Motor onMode={setMode} />
        ) : (
          <>
            <div className="sim-stage">
              <p className="sim-status" role="status">
                {failed ? "The motor didn't load." : "Loading the motor…"}
              </p>
            </div>
            <div className="sim-controls" />
          </>
        )}
      </div>
    </>
  );
}
