// The pdf.js worker as a URL of the app's own build (Vite `?url`). The apps
// get the generic `*?url` declaration from `vite/client`; this package's own
// type-check does not load Vite's types, so it declares just this one.
declare module "pdfjs-dist/build/pdf.worker.min.mjs?url" {
  const src: string;
  export default src;
}

// The text layer stylesheet the pdf.js chunk imports for its side effect.
declare module "*.css";
