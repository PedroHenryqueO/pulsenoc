import { Router } from "express";
import { register, login, me } from "../controllers/auth.js";
import { validateCredentials } from "../middlewares/validate.js";
import { authenticate } from "../middlewares/authenticate.js";
export const authRouter = Router();
authRouter.post("/register", validateCredentials, register);
authRouter.post("/login", validateCredentials, login);
authRouter.get("/me", authenticate, me);
