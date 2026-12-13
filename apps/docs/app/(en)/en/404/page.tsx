import { NotFoundView, notFoundMetadata } from "@/components/docs-page";

// Exported as out/en/404.html: the project site's host serves the nearest
// 404.html for an unknown URL, so a missing /docs/en/... page answers in
// English. The pt-BR one is app/global-not-found.tsx (out/404.html).

export const metadata = notFoundMetadata("en");

export default function EnglishNotFound() {
  return <NotFoundView lang="en" />;
}
