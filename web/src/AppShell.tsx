import { useEffect, type ReactNode } from "react";

export type ShellView = "today" | "week" | "program" | "library" | "account";

const pages = [
  { id: "today", label: "Today" },
  { id: "week", label: "Week" },
  { id: "program", label: "Program" },
  { id: "library", label: "Library" },
  { id: "account", label: "Account" },
] as const;

export default function AppShell({
  role, view, onView, children,
}: {
  role: "coach" | "athlete";
  view: ShellView;
  onView: (view: ShellView) => void;
  children: ReactNode;
}) {
  const isCoach = role === "coach";
  const workspace = isCoach ? "Coach workspace" : "Athlete workspace";
  const pagesForRole = isCoach ? pages : pages.filter(page => page.id !== "program" && page.id !== "week");
  const title = pagesForRole.find(page => page.id === view)?.label ?? workspace;

  useEffect(() => {
    document.title = `${title} | ${workspace} | Ctosfit`;
  }, [title, workspace]);

  const brand = <a className="wordmark app-shell-brand" href="/" aria-label="Ctosfit home">
    <span className="brand-mark" aria-hidden="true">C</span><span>ctosfit</span>
  </a>;
  const navigation = <nav className={isCoach ? "app-shell-nav" : "app-shell-tabbar"} aria-label={workspace}>
    {pagesForRole.map(page => <button key={page.id} type="button"
      aria-current={view === page.id ? "page" : undefined} onClick={() => onView(page.id)}>
      {page.label}
    </button>)}
  </nav>;

  return <div className={`app-shell app-shell-${role}`} data-theme={isCoach ? "light" : "dark"}>
    <a className="skip-link" href="#route-content">Skip to workspace</a>
    {isCoach && <aside className="app-shell-sidebar">{brand}{navigation}</aside>}
    <div className="app-shell-stage">
      <header className="app-shell-header">
        {!isCoach && brand}
        <h1>{title}</h1>
      </header>
      <main id="route-content" className="app-shell-content" tabIndex={-1}>{children}</main>
    </div>
    {!isCoach && navigation}
  </div>;
}
