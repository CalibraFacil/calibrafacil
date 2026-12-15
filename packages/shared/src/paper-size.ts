export type PaperSize = "A4" | "Letter";

export const PAPER_SIZES: readonly PaperSize[] = ["A4", "Letter"];

export function isPaperSize(value: unknown): value is PaperSize {
  return PAPER_SIZES.some((size) => size === value);
}

export function gotenbergPaper(paper: PaperSize | null | undefined): {
  paperWidth: string;
  paperHeight: string;
} {
  return paper === "Letter"
    ? { paperWidth: "8.5", paperHeight: "11" }
    : { paperWidth: "8.27", paperHeight: "11.69" };
}
