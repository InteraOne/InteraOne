import type { NextFunction, Request, Response } from "express";
import { AppError } from "@shared/core/errors";
import { getOrgId, getUserId } from "@shared/security/middleware";
import {
  challenge,
  login,
  logout,
  session,
} from "./services/threads-customer.service";
import {
  createDomain,
  deleteDomain,
  domainDto,
  isDomainAllowedForTls,  
  resolvePortalOrganization,
  verifyDomain,
} from "./services/threads-domain.service";
import { threadsManageService } from "./services/threads-manage.service";
import { renderThreadUnsubscribePage } from "./services/threads-email-templates";
import { unsubscribeFromThreadEmail } from "./services/threads-notifications.service";
import {
  formatPublicLogo,
  getReleaseDtos,
  threadsService,
} from "./services/threads.service";
import type { PortalActor, PortalOrganization } from "./threads.types";

function requirePortalActor(res: Response): PortalActor {
  const actor = res.locals.actor as PortalActor | undefined;
  if (!actor) throw new AppError("Sign in to continue", 401);
  return actor;
}

// ─── Middleware ──────────────────────────────────────────────────────────────

export function setNoStoreCache(_req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "private, no-store");
  next();
}

export async function resolvePortalByHost(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const org = await resolvePortalOrganization(req.get("host"));
  if (!org) throw new AppError("Portal not found", 404);
  res.locals.org = org;
  next();
}

export async function loadPortalContext(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const org: PortalOrganization | null =
    res.locals.org ||
    (await threadsService.resolvePortalBySlug(String(req.params.slug || "")));

  if (!org) throw new AppError("Portal not found", 404);
  if (!org.threadsEnabled) {
    throw new AppError(
      "This portal is unpublished. An organization admin can publish it in Threads settings.",
      404,
      "PORTAL_UNPUBLISHED",
    );
  }

  res.locals.org = org;
  res.locals.orgId = String(org._id);
  res.locals.actor = await session(res.locals.orgId, req.get("Authorization"));
  next();
}

// ─── TLS Domain Allow ────────────────────────────────────────────────────────

export async function checkDomainAllow(req: Request, res: Response) {
  const allowed = await isDomainAllowedForTls(req.query.domain);
  res.sendStatus(allowed ? 200 : 403);
}

export async function handleThreadUnsubscribe(req: Request, res: Response) {
  const ok = await unsubscribeFromThreadEmail(req.query.token);
  res
    .status(ok ? 200 : 400)
    .type("html")
    .send(renderThreadUnsubscribePage(ok));
}

// ─── Admin Management Controllers ────────────────────────────────────────────

export const threadsManageController = {
  async getOverview(req: Request, res: Response) {
    const result = await threadsManageService.getManagementOverview(
      getOrgId(req),
      req.query as Record<string, unknown>,
    );
    res.json(result);
  },

  async updateSettings(req: Request, res: Response) {
    const result = await threadsManageService.updateSettings(
      getOrgId(req),
      req.body,
    );
    res.json(result);
  },

  async createDomain(req: Request, res: Response) {
    const domain = await createDomain(getOrgId(req), req.body?.hostname);
    res.status(201).json(domainDto(domain));
  },

  async verifyDomain(req: Request, res: Response) {
    const domain = await verifyDomain(getOrgId(req), req.params.id);
    res.json(domainDto(domain));
  },

  async deleteDomain(req: Request, res: Response) {
    await deleteDomain(getOrgId(req), req.params.id);
    res.sendStatus(204);
  },

  async listReleases(req: Request, res: Response) {
    res.json(await getReleaseDtos(getOrgId(req), false));
  },

  async listLinkableFeatures(req: Request, res: Response) {
    res.json(
      await threadsManageService.listLinkableFeatures(
        getOrgId(req),
        req.query.q,
      ),
    );
  },

  async createRelease(req: Request, res: Response) {
    const result = await threadsManageService.createRelease(
      getOrgId(req),
      req.body,
    );
    res.status(201).json(result);
  },

  async updateRelease(req: Request, res: Response) {
    const result = await threadsManageService.updateRelease(
      getOrgId(req),
      req.params.id,
      req.body,
    );
    res.json(result);
  },

  async deleteRelease(req: Request, res: Response) {
    await threadsManageService.deleteRelease(getOrgId(req), req.params.id);
    res.sendStatus(204);
  },

  async reorderFeaturedThread(req: Request, res: Response) {
    const result = await threadsManageService.reorderFeaturedThread(
      getOrgId(req),
      req.params.id,
      req.body?.direction,
    );
    res.json(result);
  },

  async createAnnouncement(req: Request, res: Response) {
    const result = await threadsManageService.createAnnouncement(
      getOrgId(req),
      getUserId(req),
      req.body,
    );
    res.status(201).json(result);
  },

  async updateThread(req: Request, res: Response) {
    const result = await threadsManageService.updateThread(
      getOrgId(req),
      req.params.id,
      req.body || {},
    );
    res.json(result);
  },

  async listReportedReplies(req: Request, res: Response) {
    res.json(await threadsManageService.listReportedReplies(getOrgId(req)));
  },

  async resolveReportedReply(req: Request, res: Response) {
    res.json(
      await threadsManageService.resolveReportedReply(
        getOrgId(req),
        req.params.messageId,
        req.body?.action,
      ),
    );
  },

  async mergeThread(req: Request, res: Response) {
    res.json(
      await threadsManageService.mergeThread(
        getOrgId(req),
        req.params.id,
        req.body?.targetThreadId,
      ),
    );
  },

  async promoteThreadToKnowledge(req: Request, res: Response) {
    res.status(201).json(
      await threadsManageService.promoteThreadToKnowledge(
        getOrgId(req),
        getUserId(req),
        req.params.id,
        req.body || {},
      ),
    );
  },
};

// ─── Customer Portal Controllers ─────────────────────────────────────────────

export const threadsPortalController = {
  getPortal(_req: Request, res: Response) {
    res.json(threadsService.getPortalInfo(res.locals.org));
  },

  async listReleases(_req: Request, res: Response) {
    res.json(await getReleaseDtos(res.locals.orgId, true));
  },

  async requestCode(req: Request, res: Response) {
    await challenge(
      res.locals.orgId,
      res.locals.org.threadsTitle || res.locals.org.name,
      req.body?.email,
      {
        accent: res.locals.org.threadsAccent,
        logoUrl: formatPublicLogo(res.locals.org),
      },
    );
    res.sendStatus(204);
  },

  async createSession(req: Request, res: Response) {
    res.json({
      token: await login(res.locals.orgId, req.body?.email, req.body?.code),
    });
  },

  async deleteSession(_req: Request, res: Response) {
    await logout(res.locals.actor);
    res.sendStatus(204);
  },

  async listThreads(req: Request, res: Response) {
    const result = await threadsService.listPortalThreads(
      res.locals.orgId,
      req.query as Record<string, unknown>,
      res.locals.actor,
    );
    res.json(result);
  },

  async findSimilar(req: Request, res: Response) {
    const result = await threadsService.findSimilarThreads(
      res.locals.orgId,
      req.query.title,
      res.locals.actor?.owner,
    );
    res.json(result);
  },

  async getUpdates(_req: Request, res: Response) {
    const actor = requirePortalActor(res);
    res.json(await threadsService.getUpdatesFeed(res.locals.orgId, actor));
  },

  async markRead(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.markThreadRead(res.locals.orgId, req.params.id, actor);
    res.sendStatus(204);
  },

  async getThreadDetail(req: Request, res: Response) {
    const result = await threadsService.getThreadDetail(
      res.locals.orgId,
      req.params.id,
      { before: req.query.before, focus: req.query.focus },
      res.locals.actor,
    );
    res.json(result);
  },

  async createAttachmentUpload(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    res.json(
      await threadsService.createAttachmentUpload(
        res.locals.orgId,
        actor,
        req.body,
      ),
    );
  },

  async getAttachmentDownloadUrl(req: Request, res: Response) {
    res.json(
      await threadsService.getAttachmentDownloadUrl(
        res.locals.orgId,
        req.params.id,
        req.query.key,
        res.locals.actor?.owner,
      ),
    );
  },

  async acceptSolution(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.acceptSolution(
      res.locals.orgId,
      req.params.id,
      req.body?.replyId,
      actor,
    );
    res.sendStatus(204);
  },

  async updateFollow(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.updateFollowPreference(
      res.locals.orgId,
      req.params.id,
      req.body?.following,
      actor,
    );
    res.sendStatus(204);
  },

  async editReply(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.editReply(
      res.locals.orgId,
      req.params.id,
      req.params.replyId,
      req.body,
      actor,
    );
    res.sendStatus(204);
  },

  async deleteReply(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.deleteReply(
      res.locals.orgId,
      req.params.id,
      req.params.replyId,
      actor,
    );
    res.sendStatus(204);
  },

  async reportReply(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.reportReply(
      res.locals.orgId,
      req.params.id,
      req.params.replyId,
      actor,
    );
    res.sendStatus(204);
  },

  async setReaction(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.setMessageReaction(
      res.locals.orgId,
      req.params.id,
      req.params.messageId,
      req.body,
      actor,
    );
    res.sendStatus(204);
  },

  async setVote(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.setFeatureVote(
      res.locals.orgId,
      req.params.id,
      req.body?.voted,
      actor,
    );
    res.sendStatus(204);
  },

  async createThread(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    const result = await threadsService.publishPost(
      res.locals.org,
      res.locals.orgId,
      actor,
      req.body,
      true,
    );
    res.status(201).json(result);
  },

  async createReply(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    const result = await threadsService.publishPost(
      res.locals.org,
      res.locals.orgId,
      actor,
      req.body,
      false,
      req.params.id,
    );
    res.status(201).json(result);
  },

  async escalateThread(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.escalateSupportThread(
      res.locals.orgId,
      req.params.id,
      actor,
    );
    res.sendStatus(204);
  },

  async updateStatus(req: Request, res: Response) {
    const actor = requirePortalActor(res);
    await threadsService.updateSupportThreadStatus(
      res.locals.orgId,
      req.params.id,
      req.body?.status,
      actor,
    );
    res.sendStatus(204);
  },
};
