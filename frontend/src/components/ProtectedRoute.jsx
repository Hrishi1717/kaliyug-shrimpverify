import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export function ProtectedRoute({ children, role }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (user === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[color:var(--text-2)]" data-testid="auth-loading">
        <div className="font-mono text-sm">Authenticating…</div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  if (role && user.role !== role) {
    return <Navigate to={user.role === "manager" ? "/dashboard" : "/capture"} replace />;
  }
  return children;
}
