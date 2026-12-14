import { afterAll, beforeEach, vi } from "vitest";
import { checkEndpointResponses } from "../src/lib/endpoint-response-check";

checkEndpointResponses();

beforeEach(() => {
  vi.clearAllMocks();
});

afterAll(() => {
  vi.restoreAllMocks();
});
