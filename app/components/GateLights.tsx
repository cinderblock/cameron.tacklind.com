import { lazy, Suspense, useState } from "react";
import { Sparkles } from "lucide-react";
import artist from "../images/artist.jpg?picture";
import { FIGURE_SIZES, Picture } from "./Picture";
import "./blower/player.css";

const GatePlayer = lazy(() => import("./gate/GatePlayer"));

/** The Empyrean Gate: a photo, with the option to play with its lights in the browser. */
export function GateLights() {
  const [live, setLive] = useState(false);
  const [closed, setClosed] = useState(false);
  // The start button goes away, so keyboard users need their focus put somewhere.
  const [byKeyboard, setByKeyboard] = useState(false);

  const photo = (
    <>
      <div className="sim-stage">
        <Picture
          src={artist}
          sizes={FIGURE_SIZES}
          alt="The Empyrean Gate circular LED canopy art installation glowing cyan and blue at night."
        />
      </div>
      <div className="sim-controls gate-controls">
        <button
          type="button"
          // Coming back from the lights, focus returns to where it was.
          autoFocus={closed}
          disabled={live}
          className="gate-start"
          onClick={(e) => {
            setByKeyboard(e.detail === 0);
            setLive(true);
          }}
        >
          <Sparkles size={18} aria-hidden="true" />{" "}
          {live ? "Loading the lights…" : "Play with the lights"}
        </button>
      </div>
    </>
  );

  if (!live) return photo;
  return (
    <Suspense fallback={photo}>
      <GatePlayer
        takeFocus={byKeyboard}
        onClose={() => {
          setClosed(true);
          setLive(false);
        }}
      />
    </Suspense>
  );
}
