import { msg, useGT, useMessages } from "gt-react";

import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../../ui/select";
import { SettingResetButton, SettingsRow } from "../../settings/settingsLayout";
import {
  type AmbientBackdropMode,
  DEFAULT_AMBIENT_BACKDROP_MODE,
  parseAmbientBackdropMode,
} from "./ambientBackdrop.logic";
import { useAmbientBackdropStore } from "./ambientBackdropStore";

const MODE_LABELS: Record<AmbientBackdropMode, string> = {
  off: msg("Off"),
  snow: msg("Snow"),
  stars: msg("Stars"),
};

/** Settings → Appearance row for switching between Snow, Stars, or Off. */
export function AmbientBackdropSetting() {
  const gt = useGT();
  const m = useMessages();
  const mode = useAmbientBackdropStore((state) => state.mode);
  const setMode = useAmbientBackdropStore((state) => state.setMode);

  return (
    <SettingsRow
      devicePreference
      title={gt`Background animation`}
      description={gt`Render a gentle, low-power snow or starry sky layer across the window.`}
      resetAction={
        mode !== DEFAULT_AMBIENT_BACKDROP_MODE ? (
          <SettingResetButton
            ariaLabel={gt`Reset background animation to default`}
            onClick={() => setMode(DEFAULT_AMBIENT_BACKDROP_MODE)}
          />
        ) : null
      }
      control={
        <div className="w-full sm:w-40">
          <Select
            value={mode}
            onValueChange={(value) => {
              setMode(parseAmbientBackdropMode(value));
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-full min-w-0"
              aria-label={gt`Background animation`}
            >
              <SelectValue>{m(MODE_LABELS[mode])}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              <SelectItem value="snow">{gt`Snow (default)`}</SelectItem>
              <SelectItem value="stars">{m(MODE_LABELS.stars)}</SelectItem>
              <SelectItem value="off">{m(MODE_LABELS.off)}</SelectItem>
            </SelectPopup>
          </Select>
        </div>
      }
    />
  );
}
