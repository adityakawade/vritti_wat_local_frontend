const stages = ["Upload", "Review", "Processing", "Result"];

export default function ImportSteps({ stage }) {
  return <ol aria-label="Import steps" className="mb-3 grid grid-cols-2 border-b border-slate-700 sm:grid-cols-4">
    {stages.map((label, index) => <li key={label} aria-current={index === stage ? "step" : undefined}
      className="view-tab">{index + 1}. {label}</li>)}
  </ol>;
}
