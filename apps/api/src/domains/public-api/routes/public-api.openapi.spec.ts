import { describe, expect, it } from "vitest";
import { buildPublicApiOpenApiDocument } from "./public-api.openapi";

const ORIGIN = "https://api.example.test";

describe("buildPublicApiOpenApiDocument", () => {
  it("returns a valid OpenAPI 3.1 document with info, servers, and paths", () => {
    const doc = buildPublicApiOpenApiDocument(ORIGIN);

    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info).toBeDefined();
    expect(doc.info.title).toBe("CalibraFácil Public API");
    expect(doc.info.version).toBe("1.0.0");
    expect(doc.paths).toBeDefined();
    expect(typeof doc.paths).toBe("object");
  });

  it("serves the single version at /api/v1 from the request origin", () => {
    const doc = buildPublicApiOpenApiDocument(ORIGIN);
    expect(doc.servers).toEqual([
      {
        url: `${ORIGIN}/api/v1`,
        description: "Current environment",
      },
    ]);
  });

  it("exposes the core resource collection paths", () => {
    const doc = buildPublicApiOpenApiDocument(ORIGIN);
    const paths = Object.keys(doc.paths);

    for (const expected of [
      "/customers",
      "/customers/{id}",
      "/assets",
      "/assets/{id}",
      "/services",
      "/units",
      "/certificates",
      "/certificates/{jobId}",
      "/certificates/{jobId}/download",
      "/requests",
      "/jobs",
      "/jobs/{id}",
      "/webhooks",
    ]) {
      expect(paths).toContain(expected);
    }
  });

  it("declares the expected HTTP operations on representative paths", () => {
    const doc = buildPublicApiOpenApiDocument(ORIGIN);

    expect(doc.paths["/customers"]).toHaveProperty("get");
    expect(doc.paths["/customers"]).toHaveProperty("post");

    expect(doc.paths["/jobs/{id}"]).toHaveProperty("get");
    expect(doc.paths["/jobs/{id}"]).toHaveProperty("patch");
    expect(doc.paths["/jobs/{id}"]).toHaveProperty("delete");

    expect(doc.paths["/certificates/{jobId}/download"]).toHaveProperty("get");
  });

  it("tags every operation with the security scheme and known tags", () => {
    const doc = buildPublicApiOpenApiDocument(ORIGIN);

    expect(doc.security).toEqual([{ ApiKeyAuth: [] }]);
    expect(doc.components.securitySchemes.ApiKeyAuth.type).toBe("apiKey");
    expect(doc.components.securitySchemes.ApiKeyAuth.name).toBe("x-api-key");

    const tagNames = doc.tags.map((tag) => tag.name);
    expect(tagNames).toContain("Customers");
    expect(tagNames).toContain("Jobs");
    expect(tagNames).toContain("Certificates");
  });

  it("documents what every list's query searches", () => {
    const doc = buildPublicApiOpenApiDocument(ORIGIN);
    const searched = {
      "/customers": "identificadores fiscais",
      "/assets": "fabricante e modelo",
      "/jobs": "nome do certificado",
      "/certificates": "nome do certificado",
      "/requests": "observações",
      "/services": "descrição",
    } as const;

    for (const [path, fields] of Object.entries(searched)) {
      const operation: unknown = Reflect.get(Object(doc.paths), path);
      const parameters: unknown = Reflect.get(
        Object(Reflect.get(Object(operation), "get")),
        "parameters",
      );
      const query = Array.isArray(parameters)
        ? parameters.find(
            (parameter: unknown) =>
              Reflect.get(Object(parameter), "name") === "query",
          )
        : undefined;
      expect(String(Reflect.get(Object(query), "description")), path).toContain(
        fields,
      );
    }
    expect(doc.info.description).toContain("/api/v1");
  });
});
