import { Router } from "express";
import {
  authenticate,
  authRateLimit,
  requireRole,
  resolveOrganization,
} from "@shared/security/middleware";
import {
  checkDomainAllow,
  loadPortalContext,
  resolvePortalByHost,
  setNoStoreCache,
  threadsManageController,
  threadsPortalController,
} from "./threads.controller";

const router = Router();
router.use(setNoStoreCache);

// ─── TLS On-Demand Domain Check ──────────────────────────────────────────────

router.get("/domain-allow", checkDomainAllow);

// ─── Admin Management Routes ─────────────────────────────────────────────────

const manage = Router();
router.use(
  "/manage",
  authenticate,
  resolveOrganization,
  requireRole("admin"),
  manage,
);

manage.get("/", threadsManageController.getOverview);
manage.patch("/", threadsManageController.updateSettings);
manage.post("/domains", threadsManageController.createDomain);
manage.post("/domains/:id/verify", threadsManageController.verifyDomain);
manage.delete("/domains/:id", threadsManageController.deleteDomain);
manage.get("/releases", threadsManageController.listReleases);
manage.get("/linkable", threadsManageController.listLinkableFeatures);
manage.post("/releases", threadsManageController.createRelease);
manage.patch("/releases/:id", threadsManageController.updateRelease);
manage.patch("/:id/order", threadsManageController.reorderFeaturedThread);
manage.post("/announcements", threadsManageController.createAnnouncement);
manage.patch("/:id", threadsManageController.updateThread);

// ─── Customer Portal Routes (Custom Host & Hosted Slug) ──────────────────────

const portal = Router({ mergeParams: true });
router.use("/host", resolvePortalByHost, portal);
router.use("/p/:slug", portal);

portal.use(loadPortalContext);

portal.get("/", threadsPortalController.getPortal);
portal.get("/releases", threadsPortalController.listReleases);
portal.post("/code", authRateLimit, threadsPortalController.requestCode);
portal.post("/session", authRateLimit, threadsPortalController.createSession);
portal.delete("/session", threadsPortalController.deleteSession);
portal.get("/threads", threadsPortalController.listThreads);
portal.get("/similar", threadsPortalController.findSimilar);
portal.get("/updates", threadsPortalController.getUpdates);
portal.put("/threads/:id/read", threadsPortalController.markRead);
portal.get("/threads/:id", threadsPortalController.getThreadDetail);
portal.post("/attachments", threadsPortalController.createAttachmentUpload);
portal.get(
  "/threads/:id/attachments",
  threadsPortalController.getAttachmentDownloadUrl,
);
portal.put("/threads/:id/solution", threadsPortalController.acceptSolution);
portal.put("/threads/:id/follow", threadsPortalController.updateFollow);
portal.patch(
  "/threads/:id/replies/:replyId",
  threadsPortalController.editReply,
);
portal.delete(
  "/threads/:id/replies/:replyId",
  threadsPortalController.deleteReply,
);
portal.post(
  "/threads/:id/replies/:replyId/report",
  threadsPortalController.reportReply,
);
portal.put(
  "/threads/:id/messages/:messageId/reactions",
  threadsPortalController.setReaction,
);
portal.put("/threads/:id/vote", threadsPortalController.setVote);
portal.post("/threads", threadsPortalController.createThread);
portal.post("/threads/:id/replies", threadsPortalController.createReply);
portal.post("/threads/:id/escalate", threadsPortalController.escalateThread);
portal.patch("/threads/:id/status", threadsPortalController.updateStatus);

export default router;
