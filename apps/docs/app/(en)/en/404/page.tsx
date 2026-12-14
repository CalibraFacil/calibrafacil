import { NotFoundView, notFoundMetadata } from "@/components/docs-page";

export const metadata = notFoundMetadata("en");

export default function EnglishNotFound() {
  return <NotFoundView lang="en" />;
}
