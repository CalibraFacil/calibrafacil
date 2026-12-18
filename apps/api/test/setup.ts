import { afterAll, beforeEach, vi } from "vitest";
import { checkEndpointResponses } from "../src/lib/endpoint-response-check";
import "./method-engine";

checkEndpointResponses();

beforeEach(() => {
  vi.clearAllMocks();
});

afterAll(() => {
  vi.restoreAllMocks();
});
