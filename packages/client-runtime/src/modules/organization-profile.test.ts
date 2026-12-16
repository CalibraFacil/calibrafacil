import { describe, expect, it } from "vitest";

import {
  createCloudEndpointTransport,
  endpointClient,
} from "../transport/endpoint-client";
import { CalibraApiError } from "../transport/errors";
import { organizationProfileEndpoints } from "@calibra-facil/contracts";

const storedProfile = {
  accreditationNumber: "0123",
  accreditationBodyCode: null,
  accreditationBody: null,
  accreditationActive: true,
  accreditationValidFrom: null,
  accreditationValidUntil: null,
  street: null,
  number: null,
  complement: null,
  city: null,
  postalCode: null,
  subdivision: null,
  locality: null,
  cityCode: null,
  unitDetail: null,
  identifiers: [],
  phone: null,
  email: null,
  website: null,
  technicalManagerName: null,
  technicalManagerTitle: null,
};

function apiReplying(response: Response) {
  const requests: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    return response;
  };
  const api = endpointClient(
    organizationProfileEndpoints,
    createCloudEndpointTransport({
      baseUrl: "https://api.example.test",
      fetch: fetchImpl,
    }),
    {},
  );
  return { api, requests };
}

describe("organizationProfile.update", () => {
  it("patches the profile to /api/organization/profile and returns the stored profile", async () => {
    const { api, requests } = apiReplying(Response.json(storedProfile));

    const result = await api.update({
      body: {
        postalCode: "80010-000",
        accreditationActive: true,
        accreditationNumber: "0123",
      },
    });

    expect(requests[0]?.url).toBe(
      "https://api.example.test/api/organization/profile",
    );
    expect(requests[0]?.init?.method).toBe("PATCH");
    expect(JSON.parse(String(requests[0]?.init?.body))).toEqual({
      postalCode: "80010-000",
      accreditationActive: true,
      accreditationNumber: "0123",
    });
    expect(result).toMatchObject({
      accreditationActive: true,
      accreditationNumber: "0123",
    });
  });

  it("a refusal surfaces the status and the message", async () => {
    const { api } = apiReplying(
      Response.json({ error: "Insufficient role privileges" }, { status: 403 }),
    );

    const failure = await api
      .update({ body: { accreditationActive: true } })
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(CalibraApiError);
    expect(failure).toMatchObject({
      message: "Insufficient role privileges",
      status: 403,
    });
  });
});
