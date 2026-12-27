import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import App from "./App";
import ParentPortal from "./components/parent/ParentPortal";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/parent/:token" element={<ParentPortal />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
