export function ListingPage({ children, scrollable = true, className = "", ...props }) {
  return <section {...props} className={`@container relative flex min-h-0 min-w-0 flex-col gap-2 ${scrollable ? "template-workspace" : ""} ${className}`}>
    {children}
  </section>;
}

export function ListingHeading({ title, action }) {
  return <header className="listing-heading">
    <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
    {action && <div className="shrink-0">{action}</div>}
  </header>;
}

export function ListingToolbar({ search, children, formRef, onSubmit }) {
  const Root = onSubmit ? "form" : "div";
  return <Root className="listing-toolbar" ref={formRef} onSubmit={onSubmit} noValidate={onSubmit ? true : undefined}>
    <div className="min-w-0">{search}</div>
    {children && <div className="listing-controls">{children}</div>}
  </Root>;
}

export function ListingMeta({ children, actions, count }) {
  if (!children && !actions && count == null) return null;
  return <div className="listing-meta">
    {children}
    {(actions || count != null) && <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2 text-xs text-muted">
      {actions}
      {count != null && <span role="status" className="tabular-nums">{count}</span>}
    </div>}
  </div>;
}
