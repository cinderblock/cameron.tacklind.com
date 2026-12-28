import { Pause, Play } from "lucide-react";
import {
  Button,
  Slider,
  SliderThumb,
  SliderTrack,
  ToggleButton,
  ToggleButtonGroup,
} from "react-aria-components";

export function PlayButton(props: {
  what: string;
  playing: boolean;
  onChange: (playing: boolean) => void;
}) {
  const Icon = props.playing ? Pause : Play;
  return (
    <Button
      className="sim-button"
      aria-label={`${props.playing ? "Pause" : "Play"} ${props.what}`}
      onPress={() => props.onChange(!props.playing)}
    >
      <Icon size={18} fill="currentColor" aria-hidden="true" />
    </Button>
  );
}

export function Choice<T extends string>(props: {
  label: string;
  value: T;
  /** Each option's value, the name shown, and a longer name to read out if that one is short for something. */
  options: [value: T, name: string, spoken?: string][];
  onChange: (value: T) => void;
}) {
  return (
    <ToggleButtonGroup
      className="sim-choice"
      aria-label={props.label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[props.value]}
      onSelectionChange={(keys) => props.onChange([...keys][0] as T)}
    >
      {props.options.map(([id, name, spoken]) => (
        <ToggleButton
          key={id}
          id={id}
          className="sim-button"
          aria-label={spoken}
        >
          {name}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/** A slider from `-most` to `most`, with zero marked in the middle. */
export function CenteredSlider(props: {
  name: string;
  label: string;
  value: number;
  most: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <>
      <span className="sim-hint" aria-hidden="true">
        {props.name}
      </span>
      <Slider
        className="sim-slider sim-centered"
        aria-label={props.label}
        value={props.value}
        minValue={-props.most}
        maxValue={props.most}
        step={props.step}
        onChange={(value) => props.onChange(value as number)}
      >
        <SliderTrack className="sim-track">
          <SliderThumb className="sim-thumb" />
        </SliderTrack>
      </Slider>
    </>
  );
}
