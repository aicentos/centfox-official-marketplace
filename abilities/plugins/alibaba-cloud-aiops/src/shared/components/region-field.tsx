import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { Field, controlClass } from "./field";

export interface RegionFieldProps {
  t: PluginTranslate;
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function RegionField({ t, id, value, onChange, disabled = false }: RegionFieldProps) {
  return (
    <Field label={t("common.region")} htmlFor={id} hint={t("common.regionHint")} className="w-full @[360px]/workbench:max-w-[220px]">
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="cn-hangzhou"
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        className={controlClass}
      />
    </Field>
  );
}
