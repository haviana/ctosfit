import { useId, type ComponentProps, type ReactNode } from "react";

type ButtonProps = Omit<ComponentProps<"button">, "className"> & { variant?: "primary" | "outline" };

export function Button({ variant = "primary", type = "button", ...props }: ButtonProps) {
  return <button {...props} type={type} className={variant === "primary" ? "button button-dark" : "button button-outline"} />;
}

type TextFieldProps = ComponentProps<"input"> & { label: string; labelClassName?: string };

export function TextField({ label, labelClassName, ...input }: TextFieldProps) {
  return <label className={labelClassName}>{label}<input {...input} /></label>;
}

export function SegmentedControl<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return <fieldset className="workspace-segmented">
    <legend>{label}</legend>
    {options.map(option => <label key={option.value}>
      <input type="radio" name={name} value={option.value} checked={value === option.value}
        onChange={() => onChange(option.value)} />
      <span>{option.label}</span>
    </label>)}
  </fieldset>;
}

export function StatusPill({ tone, children }: { tone: "draft" | "live" | "private"; children: ReactNode }) {
  return <span className={`workspace-status workspace-status-${tone}`}>{children}</span>;
}

export function SectionCard({ children }: { children: ReactNode }) {
  return <section className="publication-block workspace-section-card">{children}</section>;
}

export function ScoreField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="workspace-score-field">{label}{children}</label>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="workspace-empty">{children}</div>;
}

export function Toast({ tone = "status", children }: { tone?: "status" | "error"; children: ReactNode }) {
  return <div className={`workspace-toast workspace-toast-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}
