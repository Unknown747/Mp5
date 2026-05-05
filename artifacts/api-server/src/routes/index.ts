import { Router, type IRouter } from "express";
import healthRouter from "./health";
import eaRouter from "./ea";
import signalsRouter from "./signals";
import positionsRouter from "./positions";
import historyRouter from "./history";
import configRouter from "./config";
import statsRouter from "./stats";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(eaRouter);
router.use(signalsRouter);
router.use(positionsRouter);
router.use(historyRouter);
router.use(configRouter);
router.use(statsRouter);
router.use(adminRouter);

export default router;
