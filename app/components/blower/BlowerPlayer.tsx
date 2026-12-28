import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  Button,
  Slider,
  SliderThumb,
  SliderTrack,
  ToggleButton,
  ToggleButtonGroup,
} from "react-aria-components";
import { GRADIENTS } from "./colours";
import { loadField, type Bundle, type Field } from "./data";
import { BlowerScene, type Cut, type Face, type Settings } from "./scene";

const CUTS: [Cut, string][] = [
  ["off", "Whole"],
  ["top", "Top"],
  ["front", "Front"],
  ["side", "Side"],
];
const FACES: [Face, string][] = [
  ["speed", "Speed"],
  ["pressure", "Pressure"],
];

function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  compact?: boolean;
}) {
  return (
    <ToggleButtonGroup
      className={props.compact ? "sim-choice compact" : "sim-choice"}
      aria-label={props.label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[props.value]}
      onSelectionChange={(keys) => props.onChange([...keys][0] as T)}
    >
      {props.options.map(([id, name]) => (
        <ToggleButton key={id} id={id} className="sim-button">
          {name}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

function Legend(props: {
  title: string;
  unit: string;
  ends: [number, number];
  bar: string;
}) {
  return (
    <div className="sim-legend">
      {props.title}, {props.unit}
      <div className="sim-legend-bar" style={{ background: props.bar }} />
      <div className="sim-legend-ends">
        {props.ends.map((value) => (
          <span key={value}>
            {value.toLocaleString("en-US", { maximumFractionDigits: 1 })}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function BlowerPlayer({ bundle }: { bundle: Bundle }) {
  const { info } = bundle;
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<BlowerScene | null>(null);
  const [ranges, setRanges] = useState<BlowerScene["ranges"] | null>(null);
  const [field, setField] = useState<Field | null>(null);
  const [fieldState, setFieldState] = useState<"none" | "loading" | "failed">(
    "none",
  );
  const [settings, setSettings] = useState<Settings>(() => ({
    cut: "off",
    at: 0,
    face: "speed",
    playing: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  }));
  const change = (part: Partial<Settings>) =>
    setSettings((s) => ({ ...s, ...part }));

  useEffect(() => {
    const created = new BlowerScene(stage.current!, bundle, settings);
    scene.current = created;
    setRanges(created.ranges);
    return () => created.dispose();
    // The scene is built once for each bundle; later settings reach it below.
  }, [bundle]);

  useEffect(() => scene.current?.apply(settings), [settings]);
  useEffect(() => {
    if (field) scene.current?.setField(field);
  }, [field, bundle]);

  const chooseCut = (cut: Cut) => {
    // Start through the blades from the top, and through the shaft from the other two.
    const next = { ...settings, cut, at: cut === "top" ? 3.5 : 0 };
    setSettings(next);
    scene.current!.apply(next);
    scene.current!.look(cut === "off" ? "angled" : "cut");
    if (cut === "off" || field || fieldState === "loading") return;
    setFieldState("loading");
    loadField(info).then(setField, (error: unknown) => {
      console.error(error);
      setFieldState("failed");
    });
  };

  const { cut, face, playing } = settings;
  const range = ranges && cut !== "off" ? ranges[cut] : null;

  return (
    <>
      <div className="sim-stage">
        <div
          ref={stage}
          className="sim-view"
          role="img"
          aria-label="Simulation of air streaming through a spinning centrifugal blower, colored by speed from slow blue at the inlet to fast orange through the blades."
        />
        {cut !== "off" && !field ? (
          <p className="sim-status" role="status">
            {fieldState === "failed"
              ? "Cut data didn't load."
              : "Loading cut data…"}
          </p>
        ) : cut !== "off" && face === "pressure" ? (
          <Legend
            title="Pressure"
            unit="kPa"
            ends={info.field.pressure}
            bar={GRADIENTS.pressure}
          />
        ) : (
          <Legend
            title="Air speed"
            unit="m/s"
            ends={[0, Math.round(info.maxSpeed)]}
            bar={GRADIENTS.speed}
          />
        )}
      </div>
      <div className="sim-controls">
        <div className="sim-row">
          <Button
            className="sim-button"
            aria-label={playing ? "Pause simulation" : "Play simulation"}
            onPress={() => change({ playing: !playing })}
          >
            {playing ? (
              <Pause size={18} fill="currentColor" aria-hidden="true" />
            ) : (
              <Play size={18} fill="currentColor" aria-hidden="true" />
            )}
          </Button>
          <Choice
            label="Cross section"
            value={cut}
            options={CUTS}
            onChange={chooseCut}
          />
        </div>
        <div className="sim-row">
          {range ? (
            <>
              <span className="sim-hint" aria-hidden="true">
                Cut
              </span>
              <Slider
                className="sim-slider"
                aria-label="Cut position"
                formatOptions={{ style: "unit", unit: "millimeter" }}
                value={settings.at}
                minValue={Math.ceil(range[0] * 10) / 10}
                maxValue={Math.floor(range[1] * 10) / 10}
                step={0.1}
                onChange={(at) => change({ at: at as number })}
              >
                <SliderTrack className="sim-track">
                  <SliderThumb className="sim-thumb" />
                </SliderTrack>
              </Slider>
              <Choice
                compact
                label="Color the cut by"
                value={face}
                options={FACES}
                onChange={(f) => change({ face: f })}
              />
            </>
          ) : (
            <p className="sim-hint">
              Drag to turn it, or pick a cut to look inside.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
