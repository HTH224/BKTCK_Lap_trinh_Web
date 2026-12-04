import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import AppErrorBoundary from "./AppErrorBoundary";
import { AuthProvider } from "./AuthContext";
import "./style.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AppErrorBoundary><AuthProvider><App /></AuthProvider></AppErrorBoundary>
  </React.StrictMode>
);
