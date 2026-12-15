import { describe, expect, it } from "vitest";
import { labelAccreditationMark } from "./label-mark";

function input(
  accreditations: unknown[],
  accredited = true,
): Record<string, unknown> {
  return { seal: { accredited }, job: { lab: { accreditations } } };
}

const cofrac = {
  bodyCode: "cofrac",
  bodyName: null,
  number: "2-5904",
  markImage: "data:image/png;base64,AAAA",
  markOnLabels: true,
};

describe("the accreditation mark on a calibration label", () => {
  it("is printed when the certificate carries the seal and the lab chose it", () => {
    expect(labelAccreditationMark(input([cofrac]))).toEqual({
      text: "COFRAC 2-5904",
      imageDataUrl: "data:image/png;base64,AAAA",
    });
    expect(
      labelAccreditationMark(
        input([{ bodyCode: "cgcre", number: "123", markOnLabels: true }]),
      ),
    ).toEqual({ text: "Cgcre CAL 123", imageDataUrl: null });
  });

  it("is not printed on a certificate issued without the seal", () => {
    expect(labelAccreditationMark(input([cofrac], false))).toBeNull();
  });

  it("is not printed when the lab left it off", () => {
    expect(
      labelAccreditationMark(input([{ ...cofrac, markOnLabels: false }])),
    ).toBeNull();
  });

  it("is never printed for a body that forbids it on labels", () => {
    expect(
      labelAccreditationMark(
        input([{ ...cofrac, bodyCode: "aa", number: "0612" }]),
      ),
    ).toBeNull();
  });

  it("is not printed for an input frozen before accreditation rows existed", () => {
    expect(
      labelAccreditationMark({ seal: { accredited: true }, job: { lab: {} } }),
    ).toBeNull();
    expect(labelAccreditationMark(null)).toBeNull();
  });
});
