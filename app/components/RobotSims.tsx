import { useCallback, useEffect, useState, type ComponentType } from "react";
import { BlowerSim } from "./BlowerSim";

type Player = ComponentType<{ onHint: (hint: string) => void }>;

const PLAYERS = {
  motor: { name: "Motor", load: () => import("./motor/MotorPlayer") },
  balance: { name: "Balance", load: () => import("./pendulum/PendulumPlayer") },
};
type Id = keyof typeof PLAYERS;
const IDS = Object.keys(PLAYERS) as Id[];

/** A simulation that loads the first time it is chosen, then stays, to be found as it was left. */
function Loaded({
  id,
  onHint,
}: {
  id: Id;
  onHint: (id: Id, hint: string) => void;
}) {
  const [Player, setPlayer] = useState<Player | null>(null);
  const [failed, setFailed] = useState(false);
  const hint = useCallback((text: string) => onHint(id, text), [id, onHint]);
  useEffect(() => {
    PLAYERS[id].load().then(
      (player) => setPlayer(() => player.default),
      (error: unknown) => {
        console.error(error);
        setFailed(true);
      },
    );
  }, [id]);

  if (Player) return <Player onHint={hint} />;
  return (
    <>
      <div className="sim-stage">
        <p className="sim-status" role="status">
          {failed ? "The simulation didn't load." : "Loading the simulation…"}
        </p>
      </div>
      <div className="sim-controls" />
    </>
  );
}

/** Three simulations in one frame: air through a blower, a brushless motor, and a balancing cart. */
export function RobotSims() {
  const [view, setView] = useState<"airflow" | Id>("airflow");
  const [opened, setOpened] = useState<Id[]>([]);
  const [hints, setHints] = useState<Partial<Record<Id, string>>>({});
  const onHint = useCallback(
    (id: Id, hint: string) => setHints((h) => ({ ...h, [id]: hint })),
    [],
  );

  const choice = (id: typeof view, name: string) => (
    <button
      key={id}
      type="button"
      className="sim-button"
      aria-pressed={view === id}
      onClick={() => {
        setView(id);
        if (id !== "airflow" && !opened.includes(id))
          setOpened([...opened, id]);
      }}
    >
      {name}
    </button>
  );

  return (
    <>
      <div className="sim-picker">
        <div
          className="sim-choice compact"
          role="group"
          aria-label="Simulation"
        >
          {choice("airflow", "Airflow")}
          {IDS.map((id) => choice(id, PLAYERS[id].name))}
        </div>
        <p className="sim-hint">
          {view === "airflow"
            ? "Air through a spinning blower."
            : (hints[view] ?? "\u00a0")}
        </p>
      </div>
      {/* None of them draws while hidden. */}
      <div hidden={view !== "airflow"}>
        <BlowerSim />
      </div>
      {opened.map((id) => (
        <div key={id} hidden={view !== id}>
          <Loaded id={id} onHint={onHint} />
        </div>
      ))}
    </>
  );
}
