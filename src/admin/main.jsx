import React from "react";
import ReactDOM from "react-dom/client";
import AdminApp from "./AdminApp";
import "./admin.css";

/* THE ADMIN PANEL'S PAGE (admin.html, served at /admin). Nothing of the app
   runs here: no splash, no service worker of its own, no native shell — the
   App Store and Google Play bundle carries none of this (vite.config.js). */
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AdminApp />
  </React.StrictMode>
);
