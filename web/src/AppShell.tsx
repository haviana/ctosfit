import type { ReactNode } from "react";

export type ShellView = "today" | "program" | "library" | "account";

const views: { id: ShellView; label: string; coachOnly?: boolean }[] = [
  { id: "today", label: "Today" },
  { id: "program", label: "Program", coachOnly: true },
  { id: "library", label: "Library" },
  { id: "account", label: "Account" },
];

export default function AppShell({
  role, title, view, onView, children,
}: {
  role: "coach" | "athlete";
  title: string;
  view: ShellView;
  onView: (view: ShellView) => void;
  children: ReactNode;
}) {
  const items = views.filter(item => role === "coach" || !item.coachOnly);
  return <div className={`app-shell app-shell-${role}`} data-theme={role === "athlete" ? "dark" : "light"}>
    <a className="skip-link" href="#route-content">Skip to workspace</a>
    <aside className="app-shell-sidebar" aria-label="Workspace navigation">
      <a className="wordmark app-shell-brand" href="/" aria-label="Ctosfit home">
        <span className="brand-mark" aria-hidden="true">C</span><span>ctosfit</span>
      </a>
      <p className="app-shell-role">{role === "coach" ? "Coach" : "Athlete"}</p>
      <nav className="app-shell-nav" aria-label="Workspace">
        {items.map(item => <button
          key={item.id}
          type="button"
          aria-current={view === item.id ? "page" : undefined}
          onClick={() => onView(item.id)}
        >
          <span>{item.label}</span>
        </button>)}
      </nav>
    </aside>
    <div className="app-shell-stage">
      <header className="app-shell-header">
        <div><p>{role === "coach" ? "COACH DESK" : "TODAY"}</p><h1>{title}</h1></div>
      </header>
      <main id="route-content" className="app-shell-content" tabIndex={-1}>{children}</main>
    </div>
    <nav className="app-shell-tabbar" aria-label="Mobile">
      {items.map(item => <button key={item.id} type="button" aria-current={view === item.id ? "page" : undefined} onClick={() => onView(item.id)}>{item.label}</button>)}
    </nav>
  </div>;
}
