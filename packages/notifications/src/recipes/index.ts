import type { NotificationRecipes } from "./types";
import { calibrationRequestRecipes } from "./calibration-request";
import { competenceRecipes } from "./competence";
import { complianceRecipes } from "./compliance";
import { jobRecipes } from "./job";
import { ncRecipes } from "./nc";
import { portalRecipes } from "./portal";
import { serviceOrderRecipes } from "./service-order";
import { visitRecipes } from "./visit";

export const NOTIFICATION_RECIPES: NotificationRecipes = {
  ...calibrationRequestRecipes,
  ...competenceRecipes,
  ...complianceRecipes,
  ...jobRecipes,
  ...ncRecipes,
  ...portalRecipes,
  ...serviceOrderRecipes,
  ...visitRecipes,
};

export type { NotificationPayloads, NotificationRecipes } from "./types";
