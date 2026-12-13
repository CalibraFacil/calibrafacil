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
  // The build prerenders every page (scripts/prerender.mjs), so production
  // hydrates existing markup; the dev server serves an empty root.
  if (container.firstElementChild) {
    hydrateRoot(container, page);
  } else {
    createRoot(container).render(page);
  }
}

// The page's language is the one it was published in (<html lang>), never
// the browser's. A promise, not a top-level await, keeps the entry chunk in
// one piece.
void activateSiteLocale(documentLocale()).then(start);
