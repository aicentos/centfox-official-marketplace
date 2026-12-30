import { useTranslation } from "@astravia-org/plugin-sdk";
import { Button, Input } from "@astravia-org/ui";
import { useState, type ReactElement } from "react";
import type { DriveCenter } from "../../../domain/drive-center";

/** Takes the address Google redirected to (or just the code the user copied) and finishes the sign-in. */
export function CodePasteForm({ center, onDone }: { center: DriveCenter; onDone?: () => void }): ReactElement {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  const finish = async (): Promise<void> => {
    if (!value.trim() || busy) return;
    setBusy(true);
    try {
      await center.completeSignIn(value);
      onDone?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex w-full flex-col items-stretch gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void finish();
      }}
    >
      <label className="flex flex-col gap-1 text-[12px] text-muted-foreground">
        {t("connect.pasteLabel")}
        <Input
          type="text"
          value={value}
          placeholder={t("connect.pastePlaceholder")}
          aria-label={t("connect.pasteLabel")}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <Button type="submit" variant="primary" size="sm" className="self-start" disabled={!value.trim() || busy}>
        {t("connect.finish")}
      </Button>
    </form>
  );
}
