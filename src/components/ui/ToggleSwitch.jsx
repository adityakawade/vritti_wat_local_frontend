export default function ToggleSwitch({ label, checked, onChange, describedBy }) {
  return <button type="button" role="switch" aria-label={label} aria-describedby={describedBy} aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="relative h-[20px] w-[36px] shrink-0 rounded-full bg-slate-500 transition-colors duration-175 aria-checked:bg-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
    <span aria-hidden="true" className={"absolute top-[2px] left-[2px] size-[16px] rounded-full bg-white shadow-sm transition-transform duration-175 motion-reduce:transition-none " +
      (checked ? "translate-x-[16px]" : "translate-x-0")} />
  </button>;
}
