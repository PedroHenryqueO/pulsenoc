import { Router } from "express";
import * as controller from "../controllers/alerts.js";
import {
  validId,
  validateAlert,
  validateFollowUp,
} from "../middlewares/validate.js";
export const alertsRouter = Router();
alertsRouter.get("/", controller.list);
alertsRouter.get("/:id", validId, controller.read);
alertsRouter.post("/", validateAlert, controller.create);
alertsRouter.patch("/:id", validId, validateAlert, controller.update);
alertsRouter.patch(
  "/:id/follow-up",
  validId,
  validateFollowUp,
  controller.followUp,
);
alertsRouter.delete("/:id", validId, controller.remove);
