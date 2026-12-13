export interface PortalActor {
  owner: string;
  email: string;
  name: string;
  contactId: string;
  sessionId: string;
  key: string;
}

export interface PortalOrganization {
  _id: unknown;
  name: string;
  slug: string;
  logoUrl?: string;
  subscriptionStatus?: string;
  threadsEnabled?: boolean;
  threadsTitle?: string;
  threadsAccent?: string;
  threadsAiEnabled?: boolean;
  threadsLogoUrl?: string;
  threadsLogoKey?: string;
}

export interface ThreadRow {
  _id: unknown;
  subject?: string;
  status: string;
  updatedAt: Date;
  createdAt?: Date;
  metadata: Record<string, any>;
}
