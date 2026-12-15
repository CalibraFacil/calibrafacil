import { prepareClearanceValidation } from "./validation.testing";

export default async function setup(): Promise<void> {
  await prepareClearanceValidation();
}
