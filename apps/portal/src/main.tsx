import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { activateLocale, initialLocale } from "@calibra-facil/i18n/activate";
import { catalogLoaders } from "./lib/i18n";
import { getRouter } from "./router";
import "./styles.css";

void activateLocale(initialLocale(), catalogLoaders).then(() => {
  const router = getRouter();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
});
