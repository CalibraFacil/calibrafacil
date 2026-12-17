import { afterAll, expect } from "vitest";
import { flush } from "./recorder.js";

afterAll(() => {
  flush(expect.getState().testPath);
});
