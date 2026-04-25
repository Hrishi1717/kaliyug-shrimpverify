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

function HomeRedirect() {
  const { user } = useAuth();
  if (user === undefined) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "manager" ? "/dashboard" : "/capture"} replace />;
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
              <ProtectedRoute role="manager"><Shell><Dashboard /></Shell></ProtectedRoute>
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
              <ProtectedRoute role="manager"><Shell><Users /></Shell></ProtectedRoute>
            } />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
