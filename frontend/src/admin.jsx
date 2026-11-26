import React from "react";
import ReactDOM from "react-dom/client";
import AdminApp from "./AdminApp.jsx";
import "./styles/global.css";
import "./styles/admin.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AdminApp />
  </React.StrictMode>
);
