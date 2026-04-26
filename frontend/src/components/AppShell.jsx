import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Camera, LayoutDashboard, Users, FileText, ClipboardList, Building2, Waves, Menu, X, ListChecks } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  const role = user?.role;
  let items = [];
  if (role === "field_agent") {
    items = [
      { to: "/tasks", label: "Tasks", icon: ListChecks },
      { to: "/capture", label: "Capture", icon: Camera },
      { to: "/records", label: "My Records", icon: FileText },
    ];
  } else if (role === "manager") {
    items = [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/allocations", label: "Allocations", icon: ClipboardList },
      { to: "/farms", label: "Farms", icon: Waves },
      { to: "/records", label: "Records", icon: FileText },
      { to: "/capture", label: "Capture", icon: Camera },
    ];
  } else if (role === "admin") {
    items = [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/users", label: "Users", icon: Users },
      { to: "/allocations", label: "Allocations", icon: ClipboardList },
      { to: "/farms", label: "Farms", icon: Waves },
      { to: "/records", label: "Records", icon: FileText },
    ];
  } else if (role === "superadmin") {
    items = [
      { to: "/orgs", label: "Orgs", icon: Building2 },
      { to: "/users", label: "Users", icon: Users },
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/records", label: "Records", icon: FileText },
    ];
  }

  const onLogout = async () => { await logout(); nav("/login", { replace: true }); };

  const NavLink = ({ to, label, Icon, active }) => (
    <Link
      to={to}
      onClick={() => setOpen(false)}
      data-testid={`nav-${label.toLowerCase().replace(/\s/g, "-")}`}
      className="px-3 py-2 rounded-md flex items-center gap-2 text-sm transition-colors"
      style={{
        color: active ? "var(--text)" : "var(--text-2)",
        background: active ? "var(--surface-2)" : "transparent",
        border: `1px solid ${active ? "var(--border)" : "transparent"}`,
      }}
    >
      <Icon size={16} /> <span>{label}</span>
    </Link>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <header
        className="sticky top-0 z-50 border-b"
        style={{ borderColor: "var(--border)", background: "rgba(2,11,20,0.7)", backdropFilter: "blur(18px)" }}
        data-testid="app-header"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3" data-testid="brand-link">
            <div className="w-8 h-8 grid place-items-center" style={{ background: "var(--primary)", color: "var(--bg)" }}>
              <span className="font-display font-black text-lg leading-none">K</span>
            </div>
            <div className="leading-tight">
              <div className="font-display font-black text-lg tracking-tight">KALIYUG</div>
              <div className="overline" style={{ fontSize: "0.55rem" }}>Shrimp Verify</div>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-1" data-testid="nav-desktop">
            {items.map((it) => {
              const active = loc.pathname.startsWith(it.to);
              return <NavLink key={it.to} to={it.to} label={it.label} Icon={it.icon} active={active} />;
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="text-right hidden md:block">
              <div className="text-sm font-semibold" data-testid="user-name">{user?.name}</div>
              <div className="overline" style={{ fontSize: "0.55rem" }} data-testid="user-role">
                {user?.role?.replace("_", " ")}{user?.org_name ? ` · ${user.org_name}` : ""}
              </div>
            </div>
            <button onClick={onLogout} className="btn btn-secondary" data-testid="logout-btn">
              <LogOut size={16} /> <span className="hidden sm:inline">Logout</span>
            </button>
            <button
              onClick={() => setOpen((v) => !v)}
              className="btn btn-ghost lg:hidden px-2"
              data-testid="mobile-menu-toggle"
              aria-label="Toggle menu"
            >
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {/* Mobile nav drawer */}
        {open && (
          <nav className="lg:hidden border-t px-4 py-3 flex flex-col gap-1" style={{ borderColor: "var(--border)", background: "var(--surface)" }} data-testid="nav-mobile">
            {items.map((it) => {
              const active = loc.pathname.startsWith(it.to);
              return <NavLink key={it.to} to={it.to} label={it.label} Icon={it.icon} active={active} />;
            })}
          </nav>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t mt-12" style={{ borderColor: "var(--border)" }}>
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between text-xs" style={{ color: "var(--text-mute)" }}>
          <span className="font-mono">KALIYUG // SHRIMPVERIFY v1.0</span>
          <span className="overline hidden sm:inline" style={{ fontSize: "0.55rem" }}>Field Operations Console</span>
        </div>
      </footer>
    </div>
  );
}
