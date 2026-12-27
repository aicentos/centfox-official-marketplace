import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { DEFAULT_REGION } from "../../../domain/constants";
import type { AliyunProfileInfo } from "../../../domain/connection";
import type { AliyunConnection } from "../../../shared/aliyun-runtime";
import { Button } from "../../../shared/components/button";
import { Field, controlClass } from "../../../shared/components/field";

export interface CliProfileFormProps {
  t: PluginTranslate;
  connection: AliyunConnection | null;
  submitting: boolean;
  onSubmit: (input: { profile: string; region: string }) => Promise<boolean>;
}

const EMPTY_PROFILES: AliyunProfileInfo[] = [];

export function CliProfileForm({ t, connection, submitting, onSubmit }: CliProfileFormProps) {
  const allProfiles = connection?.profiles ?? EMPTY_PROFILES;
  const profiles = useMemo(() => allProfiles.filter((profile) => profile.valid), [allProfiles]);
  const installed = Boolean(connection?.installed);
  const [selected, setSelected] = useState("");
  const [region, setRegion] = useState(DEFAULT_REGION);
  const [touchedRegion, setTouchedRegion] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (profiles.length === 0) {
      setSelected("");
      return;
    }
    if (profiles.some((profile) => profile.profile === selected)) return;
    const preferred = profiles.find((profile) => profile.current) ?? profiles.find((profile) => profile.valid) ?? profiles[0];
    setSelected(preferred.profile);
  }, [profiles, selected]);

  const selectedProfile = profiles.find((profile) => profile.profile === selected) ?? null;
  const profileRegion = selectedProfile?.region?.trim() || DEFAULT_REGION;

  useEffect(() => {
    if (touchedRegion) return;
    setRegion(profileRegion);
  }, [profileRegion, touchedRegion]);

  function handleSelect(profile: AliyunProfileInfo) {
    setSelected(profile.profile);
    setTouchedRegion(false);
    setRegion(profile.region?.trim() || DEFAULT_REGION);
    setLocalError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (!installed) {
      setLocalError(t("auth.cli.notInstalled"));
      return;
    }
    if (!selected) {
      setLocalError(t("auth.cli.missingProfile"));
      return;
    }
    if (!region.trim()) {
      setLocalError(t("auth.regionRequired"));
      return;
    }
    setLocalError(null);
    await onSubmit({ profile: selected, region: region.trim() });
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => void handleSubmit(event)}>
      <div className="min-w-0">
        <h3 className="text-[12px] font-semibold text-foreground">{t("auth.cli.heading")}</h3>
        <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{t("auth.cli.description")}</p>
      </div>

      {profiles.length > 0 ? (
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-[11px] font-medium text-muted-foreground">{t("auth.cli.profiles")}</legend>
          <div className="flex flex-col gap-1.5">
            {profiles.map((profile) => {
              const checked = profile.profile === selected;
              return (
                <label
                  key={profile.profile}
                  className={`flex cursor-pointer flex-wrap items-center gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors ${
                    checked ? "border-brand/40 bg-brand-soft" : "border-border bg-background hover:bg-muted/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="acw-cli-profile"
                    value={profile.profile}
                    checked={checked}
                    onChange={() => handleSelect(profile)}
                    className="h-3.5 w-3.5 accent-[var(--color-brand-solid)]"
                  />
                  <span className="font-mono font-medium text-foreground">{profile.profile}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{profile.region ?? "—"}</span>
                  <span
                    className="rounded-full border border-border bg-card px-1.5 py-px text-[10px] leading-4 text-muted-foreground"
                    data-testid={`cli-profile-credential-${profile.profile}`}
                  >
                    {profile.credentialType
                      ? t(`auth.credential.${profile.credentialType}`)
                      : t("auth.credential.unknown")}
                  </span>
                  <span
                    className={`ml-auto rounded-full px-1.5 py-px text-[10px] font-medium leading-4 ${
                      profile.valid
                        ? "bg-brand-soft text-brand-strong"
                        : "border border-border bg-muted text-muted-foreground"
                    }`}
                  >
                    {profile.valid ? t("auth.cli.profileValid") : t("auth.cli.profileInvalid")}
                  </span>
                  {profile.current ? (
                    <span className="rounded-full border border-border bg-card px-1.5 py-px text-[10px] leading-4 text-muted-foreground">
                      {t("auth.cli.profileCurrent")}
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 px-3 py-3 text-[11px] leading-4 text-muted-foreground">
          <p className="font-medium text-foreground">{t("auth.cli.noProfiles")}</p>
          <p className="mt-1">{t("auth.cli.noProfilesBody")}</p>
          <code className="mt-2 inline-block rounded-md border border-border bg-background px-2 py-1 font-mono text-[11px] text-foreground">
            aliyun configure --mode OAuth --profile astravia-aiops
          </code>
        </div>
      )}

      <Field label={t("common.region")} htmlFor="acw-cli-region" hint={t("common.regionHint")}>
        <input
          id="acw-cli-region"
          type="text"
          value={region}
          onChange={(event) => {
            setTouchedRegion(true);
            setRegion(event.target.value);
          }}
          placeholder={DEFAULT_REGION}
          autoComplete="off"
          spellCheck={false}
          className={controlClass}
        />
      </Field>

      {localError ? (
        <p role="alert" className="text-[11px] leading-4 text-destructive">
          {localError}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={submitting} onClick={() => setLocalError(null)}>
          {t("auth.cli.submit")}
        </Button>
      </div>
    </form>
  );
}
