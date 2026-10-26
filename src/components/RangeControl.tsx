import { useId } from "react";
import type { CSSProperties } from "react";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}
export function RangeControl({
  label,
  value,
  min,
  max,
  suffix = "",
  disabled = false,
  onChange,
}: Props) {
  const id = useId();
  const style = {
    "--fill": `${((value - min) / (max - min)) * 100}%`,
  } as CSSProperties;
  return (
    <div className={`range-control ${disabled ? "is-disabled" : ""}`}>
      <div className="range-label">
        <label htmlFor={id}>{label}</label>
        <span className="range-value" aria-hidden="true">
          {value}
          {suffix}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        aria-valuetext={`${value}${suffix}`}
        disabled={disabled}
        style={style}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
