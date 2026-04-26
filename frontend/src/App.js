import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import AppShell from "@/components/AppShell";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import Capture from "@/pages/Capture";
import Records from "@/pages/Records";
import RecordDetail from "@/pages/RecordDetail";
import Users from "@/pages/Users";
import Tasks from "@/pages/Tasks";
import Allocations from "@/pages/Allocations";
import Farms from "@/pages/Farms";
import Orgs from "@/pages/Orgs";
import PondDetail from "@/pages/PondDetail";

function HomeRedirect() {
  const { user } = useAuth();
  if (user === undefined) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "field_agent") return <Navigate to="/tasks" replace />;
  if (user.role === "superadmin") return <Navigate to="/orgs" replace />;
  return <Navigate to="/dashboard" replace />;
}

function Shell({ children }) { return <AppShell>{children}</AppShell>; }

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/dashboard" element={
              <ProtectedRoute roles={["manager","admin","superadmin"]}><Shell><Dashboard /></Shell></ProtectedRoute>
            } />
            <Route path="/tasks" element={
              <ProtectedRoute roles={["field_agent"]}><Shell><Tasks /></Shell></ProtectedRoute>
            } />
            <Route path="/allocations" element={
              <ProtectedRoute roles={["manager","admin","superadmin"]}><Shell><Allocations /></Shell></ProtectedRoute>
            } />
            <Route path="/farms" element={
              <ProtectedRoute roles={["manager","admin","superadmin"]}><Shell><Farms /></Shell></ProtectedRoute>
            } />
            <Route path="/farms/ponds/:pid" element={
              <ProtectedRoute roles={["manager","admin","superadmin"]}><Shell><PondDetail /></Shell></ProtectedRoute>
            } />
            <Route path="/orgs" element={
              <ProtectedRoute roles={["superadmin"]}><Shell><Orgs /></Shell></ProtectedRoute>
            } />
            <Route path="/capture" element={
              <ProtectedRoute><Shell><Capture /></Shell></ProtectedRoute>
            } />
            <Route path="/records" element={
              <ProtectedRoute><Shell><Records /></Shell></ProtectedRoute>
            } />
            <Route path="/records/:id" element={
              <ProtectedRoute><Shell><RecordDetail /></Shell></ProtectedRoute>
            } />
            <Route path="/users" element={
              <ProtectedRoute roles={["admin","superadmin"]}><Shell><Users /></Shell></ProtectedRoute>
            } />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
