import { Router } from "express";
import {
  authenticate,
  authRateLimit,
  requireRole,
  resolveOrganization,
} from "@shared/security/middleware";
import {
  checkDomainAllow,
  handleThreadUnsubscribe,
  loadPortalContext,
  resolvePortalByHost,
  setNoStoreCache,
  threadsManageController,
  threadsPortalController,
} from "./threads.controller";

const router = Router();
router.use(setNoStoreCache);

// ─── TLS On-Demand Domain Check ──────────────────────────────────────────────

/**
 * @openapi
 * /threads/domain-allow:
 *   get:
 *     summary: Check whether a hostname is allowed for on-demand TLS
 *     description: Internal reverse-proxy ask endpoint verifying that a verified custom Threads domain belongs to an active enabled portal.
 *     tags:
 *       - Threads
 *     parameters:
 *       - in: query
 *         name: domain
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Hostname is allowed for TLS issuance
 *       403:
 *         description: Hostname is not allowed or on-demand TLS is disabled
 */
router.get("/domain-allow", checkDomainAllow);
router.get("/unsubscribe", handleThreadUnsubscribe);

// ─── Admin Management Routes ─────────────────────────────────────────────────

const manage = Router();
router.use(
  "/manage",
  authenticate,
  resolveOrganization,
  requireRole("admin"),
  manage,
);

/**
 * @openapi
 * /threads/manage:
 *   get:
 *     summary: Get Threads admin overview, settings, domains, threads, and releases
 *     description: Returns portal configuration, custom domains, overview stats, filtered threads, and release entries for the active organization.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *       - in: query
 *         name: visibility
 *         schema:
 *           type: string
 *       - in: query
 *         name: scope
 *         schema:
 *           type: string
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Management overview retrieved successfully
 */
manage.get("/", threadsManageController.getOverview);

/**
 * @openapi
 * /threads/manage:
 *   patch:
 *     summary: Update Threads portal settings
 *     description: Updates portal enabled state, AI support toggle, title, accent color, and logo settings for the active organization.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - enabled
 *               - aiEnabled
 *               - title
 *               - logoUrl
 *               - accent
 *             properties:
 *               enabled:
 *                 type: boolean
 *               aiEnabled:
 *                 type: boolean
 *               title:
 *                 type: string
 *               logoUrl:
 *                 type: string
 *               logoKey:
 *                 type: string
 *               accent:
 *                 type: string
 *     responses:
 *       200:
 *         description: Portal settings updated successfully
 *       400:
 *         description: Invalid settings payload
 */
manage.patch("/", threadsManageController.updateSettings);

/**
 * @openapi
 * /threads/manage/domains:
 *   post:
 *     summary: Connect a custom Threads portal domain
 *     description: Registers a custom hostname and returns required DNS TXT/CNAME verification records.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - hostname
 *             properties:
 *               hostname:
 *                 type: string
 *     responses:
 *       201:
 *         description: Custom domain created
 *       409:
 *         description: Hostname already connected or reserved
 */
manage.post("/domains", threadsManageController.createDomain);

/**
 * @openapi
 * /threads/manage/domains/{id}/verify:
 *   post:
 *     summary: Verify DNS and TLS for a custom Threads domain
 *     description: Checks TXT ownership, CNAME routing, and TLS certificate readiness for a custom portal domain.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Domain verification result returned
 *       404:
 *         description: Domain not found
 */
manage.post("/domains/:id/verify", threadsManageController.verifyDomain);

/**
 * @openapi
 * /threads/manage/domains/{id}:
 *   delete:
 *     summary: Delete a custom Threads domain
 *     description: Removes a connected custom domain from the active organization.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Domain deleted
 *       404:
 *         description: Domain not found
 */
manage.delete("/domains/:id", threadsManageController.deleteDomain);

/**
 * @openapi
 * /threads/manage/releases:
 *   get:
 *     summary: List all Threads changelog releases
 *     description: Returns both draft and published changelog release entries with linked public feature threads.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Releases retrieved successfully
 */
manage.get("/releases", threadsManageController.listReleases);

/**
 * @openapi
 * /threads/manage/linkable:
 *   get:
 *     summary: Search public feature threads linkable to releases
 *     description: Returns public feature request threads matching an optional search query for linking to changelog releases.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Linkable feature threads retrieved
 */
manage.get("/linkable", threadsManageController.listLinkableFeatures);

/**
 * @openapi
 * /threads/manage/releases:
 *   post:
 *     summary: Create a changelog release entry
 *     description: Creates a draft or published release linked to public feature threads and notifies followers on publish.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - description
 *               - kind
 *               - published
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               kind:
 *                 type: string
 *                 enum: [release, improvement, fix]
 *               linkedThreadIds:
 *                 type: array
 *                 items:
 *                   type: string
 *               published:
 *                 type: boolean
 *     responses:
 *       201:
 *         description: Release created
 */
manage.post("/releases", threadsManageController.createRelease);

/**
 * @openapi
 * /threads/manage/releases/{id}:
 *   patch:
 *     summary: Update a changelog release entry
 *     description: Edits an existing release entry, linked feature threads, or publication status.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Release updated
 *       404:
 *         description: Release not found
 */
manage.patch("/releases/:id", threadsManageController.updateRelease);

/**
 * @openapi
 * /threads/manage/releases/{id}:
 *   delete:
 *     summary: Delete a changelog release entry
 *     description: Permanently removes a draft or published changelog release entry for the active organization.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Release deleted
 *       404:
 *         description: Release not found
 */
manage.delete("/releases/:id", threadsManageController.deleteRelease);

/**
 * @openapi
 * /threads/manage/{id}/order:
 *   patch:
 *     summary: Reorder a featured thread
 *     description: Moves a featured public thread up or down in the featured order list.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - direction
 *             properties:
 *               direction:
 *                 type: string
 *                 enum: [up, down]
 *     responses:
 *       200:
 *         description: Featured thread reordered
 */
manage.patch("/:id/order", threadsManageController.reorderFeaturedThread);

/**
 * @openapi
 * /threads/manage/announcements:
 *   post:
 *     summary: Publish a staff announcement thread
 *     description: Creates a featured, public staff announcement thread with an opening team message.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - text
 *             properties:
 *               title:
 *                 type: string
 *               text:
 *                 type: string
 *     responses:
 *       201:
 *         description: Announcement created
 */
manage.post("/announcements", threadsManageController.createAnnouncement);

/**
 * @openapi
 * /threads/manage/{id}:
 *   patch:
 *     summary: Moderate or update a thread
 *     description: Updates visibility, status, roadmap progress, featured flag, or featured kind on a thread and notifies followers.
 *     tags:
 *       - Threads Management
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               public:
 *                 type: boolean
 *               status:
 *                 type: string
 *                 enum: [open, resolved, closed]
 *               progress:
 *                 type: string
 *                 enum: [under_review, planned, in_progress, shipped]
 *               featured:
 *                 type: boolean
 *               featuredKind:
 *                 type: string
 *                 enum: [featured, pinned, announcement]
 *     responses:
 *       200:
 *         description: Thread updated
 *       404:
 *         description: Thread not found
 */
manage.get("/reports", threadsManageController.listReportedReplies);
manage.post(
  "/reports/:messageId/resolve",
  threadsManageController.resolveReportedReply,
);
manage.post("/:id/merge", threadsManageController.mergeThread);
manage.post("/:id/promote-kb", threadsManageController.promoteThreadToKnowledge);
manage.patch("/:id", threadsManageController.updateThread);

// ─── Customer Portal Routes (Custom Host & Hosted Slug) ──────────────────────

const portal = Router({ mergeParams: true });
router.use("/host", resolvePortalByHost, portal);
router.use("/p/:slug", portal);

portal.use(loadPortalContext);

/**
 * @openapi
 * /threads/p/{slug}:
 *   get:
 *     summary: Get public Threads portal branding and metadata
 *     description: Returns portal name, slug, logo, title, and accent color. Also served on custom domains under /threads/host.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Portal metadata retrieved
 *       404:
 *         description: Portal not found or unpublished
 */
portal.get("/", threadsPortalController.getPortal);

/**
 * @openapi
 * /threads/p/{slug}/releases:
 *   get:
 *     summary: List published portal changelog releases
 *     description: Returns published changelog entries with linked public feature threads for the portal. Also served under /threads/host/releases.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Published releases retrieved
 */
portal.get("/releases", threadsPortalController.listReleases);

/**
 * @openapi
 * /threads/p/{slug}/code:
 *   post:
 *     summary: Request a customer portal email OTP sign-in code
 *     description: Sends a 6-digit verification code to the customer's email address (rate-limited).
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       204:
 *         description: Sign-in code sent
 *       429:
 *         description: Cooldown or rate limit exceeded
 */
portal.post("/code", authRateLimit, threadsPortalController.requestCode);

/**
 * @openapi
 * /threads/p/{slug}/session:
 *   post:
 *     summary: Exchange an email OTP code for a customer portal session token
 *     description: Verifies the 6-digit OTP code, upserts the customer contact, and issues a bearer session token.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - code
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               code:
 *                 type: string
 *     responses:
 *       200:
 *         description: Portal session token issued
 *       401:
 *         description: Invalid or expired OTP code
 */
portal.post("/session", authRateLimit, threadsPortalController.createSession);

/**
 * @openapi
 * /threads/p/{slug}/session:
 *   delete:
 *     summary: Sign out of the customer portal
 *     description: Revokes the active customer portal bearer session token in Redis.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Session revoked
 */
portal.delete("/session", threadsPortalController.deleteSession);

/**
 * @openapi
 * /threads/p/{slug}/threads:
 *   get:
 *     summary: List portal threads
 *     description: Lists public community threads (and the signed-in customer's own threads) with filtering, search, sorting, vote counts, and unread counts.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [latest, unanswered, trending, solved]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *       - in: query
 *         name: progress
 *         schema:
 *           type: string
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Paginated threads list retrieved
 */
portal.get("/threads", threadsPortalController.listThreads);

/**
 * @openapi
 * /threads/p/{slug}/similar:
 *   get:
 *     summary: Find similar existing threads by title
 *     description: Suggests up to 4 existing visible threads matching keywords from a draft thread title.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: title
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Similar threads returned
 */
portal.get("/similar", threadsPortalController.findSimilar);

/**
 * @openapi
 * /threads/p/{slug}/updates:
 *   get:
 *     summary: Get activity updates feed for the signed-in customer
 *     description: Returns recent replies, status changes, roadmap updates, accepted solutions, and releases for threads the customer owns or follows.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Updates feed retrieved
 *       401:
 *         description: Customer sign-in required
 */
portal.get("/updates", threadsPortalController.getUpdates);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/read:
 *   put:
 *     summary: Mark a thread as read
 *     description: Advances the signed-in customer's last-seen timestamp for the specified thread.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Thread marked as read
 */
portal.put("/threads/:id/read", threadsPortalController.markRead);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}:
 *   get:
 *     summary: Get thread detail and paginated messages
 *     description: Retrieves thread metadata, opening post, reactions, reply references, and paginated messages.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: before
 *         schema:
 *           type: string
 *       - in: query
 *         name: focus
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Thread details retrieved
 *       404:
 *         description: Thread not found
 */
portal.get("/threads/:id", threadsPortalController.getThreadDetail);

/**
 * @openapi
 * /threads/p/{slug}/attachments:
 *   post:
 *     summary: Request a presigned upload URL for a thread attachment
 *     description: Generates a short-lived upload grant and presigned URL for PNG, JPEG, WebP, PDF, TXT, or ZIP files up to 10 MB.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - fileName
 *               - mimeType
 *               - size
 *             properties:
 *               fileName:
 *                 type: string
 *               mimeType:
 *                 type: string
 *               size:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Attachment upload URL generated
 */
portal.post("/attachments", threadsPortalController.createAttachmentUpload);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/attachments:
 *   get:
 *     summary: Get a presigned download URL for a thread attachment
 *     description: Verifies the attachment belongs to a readable thread and returns a short-lived download URL.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: key
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Presigned attachment download URL returned
 *       404:
 *         description: Thread or attachment not found
 */
portal.get(
  "/threads/:id/attachments",
  threadsPortalController.getAttachmentDownloadUrl,
);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/solution:
 *   put:
 *     summary: Accept a reply as the thread solution
 *     description: Marks a non-author reply as the accepted solution and resolves the thread (author only).
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - replyId
 *             properties:
 *               replyId:
 *                 type: string
 *     responses:
 *       204:
 *         description: Solution accepted
 *       403:
 *         description: Only the thread author can accept a solution
 */
portal.put("/threads/:id/solution", threadsPortalController.acceptSolution);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/follow:
 *   put:
 *     summary: Follow or unfollow a thread
 *     description: Updates email and feed notification follow preference for the signed-in customer on a thread.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - following
 *             properties:
 *               following:
 *                 type: boolean
 *     responses:
 *       204:
 *         description: Follow preference updated
 */
portal.put("/threads/:id/follow", threadsPortalController.updateFollow);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/replies/{replyId}:
 *   patch:
 *     summary: Edit a customer reply
 *     description: Updates the text of a reply authored by the signed-in customer and marks it as edited.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: replyId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - text
 *             properties:
 *               text:
 *                 type: string
 *     responses:
 *       204:
 *         description: Reply updated
 */
portal.patch(
  "/threads/:id/replies/:replyId",
  threadsPortalController.editReply,
);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/replies/{replyId}:
 *   delete:
 *     summary: Soft-delete a customer reply
 *     description: Replaces a reply authored by the signed-in customer with a deleted placeholder (opening post cannot be deleted here).
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: replyId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Reply deleted
 */
portal.delete(
  "/threads/:id/replies/:replyId",
  threadsPortalController.deleteReply,
);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/replies/{replyId}/report:
 *   post:
 *     summary: Report a thread reply
 *     description: Records a moderation report from the signed-in customer on a reply message.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: replyId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Reply reported
 */
portal.post(
  "/threads/:id/replies/:replyId/report",
  threadsPortalController.reportReply,
);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/messages/{messageId}/reactions:
 *   put:
 *     summary: Toggle an emoji reaction on a thread message
 *     description: Adds or removes a supported emoji reaction by the signed-in customer on a thread message.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: messageId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - emoji
 *               - reacted
 *             properties:
 *               emoji:
 *                 type: string
 *               reacted:
 *                 type: boolean
 *     responses:
 *       204:
 *         description: Reaction updated
 */
portal.put(
  "/threads/:id/messages/:messageId/reactions",
  threadsPortalController.setReaction,
);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/vote:
 *   put:
 *     summary: Vote or unvote a public feature thread
 *     description: Records or removes the signed-in customer's upvote on a public feature request thread.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - voted
 *             properties:
 *               voted:
 *                 type: boolean
 *     responses:
 *       204:
 *         description: Feature vote updated
 */
portal.put("/threads/:id/vote", threadsPortalController.setVote);

/**
 * @openapi
 * /threads/p/{slug}/threads:
 *   post:
 *     summary: Create a new thread
 *     description: Publishes a new support or community thread with opening message and optional attachments, triggering AI support if enabled.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - category
 *               - text
 *             properties:
 *               title:
 *                 type: string
 *               category:
 *                 type: string
 *                 enum: [support, question, discussion, bug, feature]
 *               text:
 *                 type: string
 *               attachments:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Thread created
 */
portal.post("/threads", threadsPortalController.createThread);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/replies:
 *   post:
 *     summary: Post a reply to a thread
 *     description: Appends a customer reply with optional attachments or reply-to quote, notifies followers, and queues AI support if applicable.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - text
 *             properties:
 *               text:
 *                 type: string
 *               replyToId:
 *                 type: string
 *               attachments:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Reply posted
 */
portal.post("/threads/:id/replies", threadsPortalController.createReply);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/escalate:
 *   post:
 *     summary: Escalate a support thread to human support
 *     description: Hands an open private support thread authored by the signed-in customer to the human support team.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Thread escalated to human support
 */
portal.post("/threads/:id/escalate", threadsPortalController.escalateThread);

/**
 * @openapi
 * /threads/p/{slug}/threads/{id}/status:
 *   patch:
 *     summary: Reopen or resolve a support thread
 *     description: Allows the author of a support thread (unless closed by staff) to toggle its status between open and resolved.
 *     tags:
 *       - Threads Portal
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [open, resolved]
 *     responses:
 *       204:
 *         description: Thread status updated
 */
portal.patch("/threads/:id/status", threadsPortalController.updateStatus);

export default router;
