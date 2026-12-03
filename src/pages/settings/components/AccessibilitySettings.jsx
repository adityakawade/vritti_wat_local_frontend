import { useId } from "react";
import ToggleSwitch from "../../../components/ui/ToggleSwitch.jsx";
import { compactButton, compactField, compactPrimary } from "../../../components/ui/controlStyles.js";
import CampaignStatus from "../../campaigns/components/CampaignStatus.jsx";
import { defaults } from "../../../services/accessibilityPreferences.js";

const sizes = [["default", "Default"], ["large", "Large"], ["extra-large", "Extra large"]];

function Preference({ label, detail, detailId, children }) {
  return <div className={"flex items-center justify-between gap-x-4 gap-y-1 border-b border-slate-700 py-2" + (detailId ? "" : " flex-wrap")}>
    <div className={"min-w-0 flex-1" + (detailId ? "" : " basis-52")}>
      <p className="text-sm font-semibold">{label}</p>
      <p id={detailId} className="text-xs text-muted">{detail}</p>
    </div>
    {children}
  </div>;
}

function Toggle({ label, detail, checked, onChange }) {
  const detailId = useId();
  return <Preference label={label} detail={detail} detailId={detailId}>
    <ToggleSwitch label={label} describedBy={detailId} checked={checked} onChange={onChange} />
  </Preference>;
}

export default function AccessibilitySettings({ preferences, onChange }) {
  const set = key => value => onChange({ ...preferences, [key]: value });
  return <div className="listing-results accessibility-settings">
    <div className="section-panel grid gap-3">
      <section aria-labelledby="interaction-preferences">
        <h2 id="interaction-preferences" className="section-heading">Navigation &amp; Interaction</h2>
        <Preference label="Keyboard Navigation" detail="Move between controls and activate them with the keyboard.">
          <span className="text-xs font-medium text-primary">Always on</span>
        </Preference>
        <Toggle label="Keyboard Shortcuts" detail="Use the existing Shift shortcuts for quick actions."
          checked={preferences.shortcuts} onChange={set("shortcuts")} />
        <Toggle label="Enhanced Focus Indicator" detail="Use a stronger outline around keyboard-focused controls."
          checked={preferences.focus} onChange={set("focus")} />
      </section>
      <section aria-labelledby="display-preferences">
        <h2 id="display-preferences" className="section-heading">Display &amp; Appearance</h2>
        <Toggle label="High Contrast" detail="Increase contrast for text, borders and controls."
          checked={preferences.highContrast} onChange={set("highContrast")} />
        <Toggle label="Reduce Motion" detail="Reduce transitions and animations. Your system setting is also respected."
          checked={preferences.reducedMotion} onChange={set("reducedMotion")} />
        <Preference label="Text Size" detail="Change the text size across the application.">
          <div role="group" aria-label="Text size" className="flex flex-wrap gap-0.5 rounded-md border border-slate-600 p-0.5">
            {sizes.map(([id, label]) => <button key={id} type="button" aria-pressed={preferences.textSize === id}
              className={compactButton + (preferences.textSize === id ? " border-primary bg-field text-primary" : " border-transparent")}
              onClick={() => set("textSize")(id)}>{label}</button>)}
          </div>
        </Preference>
      </section>
      <section aria-labelledby="accessibility-preview" className="inset-panel grid gap-2">
        <div>
          <h2 id="accessibility-preview" className="section-heading">Live Preview</h2>
          <p className="text-xs text-muted">Preview text, controls and campaign status with your settings.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Sample dropdown" className={compactField}><option>Campaigns</option><option>Contacts</option></select>
          <button type="button" className={compactPrimary}>Sample button</button>
          <CampaignStatus status="completed" />
          <span className="text-xs text-muted">Campaign delivered</span>
        </div>
      </section>
      <div><button type="button" className={compactButton} onClick={() => onChange(defaults)}>Reset to Defaults</button></div>
    </div>
  </div>;
}
