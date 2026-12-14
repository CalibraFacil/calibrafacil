import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";

import { HomePage, NotFoundPage } from "./app";
import { activateSiteLocale, documentLocale } from "./i18n";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");
const container = root;

function start() {
  const page = (
    <StrictMode>
      {container.dataset.page === "not-found" ? <NotFoundPage /> : <HomePage />}
    </StrictMode>
  );
  if (container.firstElementChild) {
    hydrateRoot(container, page);
  } else {
    createRoot(container).render(page);
  }
}

void activateSiteLocale(documentLocale()).then(start);
