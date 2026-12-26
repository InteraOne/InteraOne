export type ThreadCategory =
  "discussion" | "support" | "question" | "bug" | "feature";

export type ThreadStatus = "open" | "resolved" | "closed";

export type ThreadProgress =
  "under_review" | "planned" | "in_progress" | "shipped";

export type ThreadAttachment = {
  key: string;
  name: string;
};

export type Thread = {
  id: string;
  title: string;
  category: ThreadCategory;
  public: boolean;
  featured: boolean;
  featuredOrder?: number;
  featuredKind?: "featured" | "pinned" | "announcement";
  official?: boolean;
  unreadCount?: number;
  status: ThreadStatus;
  humanSupport: boolean;
  votes?: number;
  voted?: boolean;
  replyCount?: number;
  participantCount?: number;
  participantProfiles?: Array<{
    id: string;
    name: string;
    initials: string;
    source: string;
  }>;
  progress?: ThreadProgress;
  acceptedReplyId?: string;
  mergedIntoId?: string;
  mergedIntoTitle?: string;
  promotedKnowledgeId?: string;
  updatedAt: string;
};

export type ReportedReply = {
  id: string;
  threadId: string;
  threadTitle: string;
  threadCategory: ThreadCategory;
  content: string;
  author: string;
  reportCount: number;
  createdAt: string;
};

export type PortalBrand = {
  name: string;
  slug: string;
  title: string;
  accent: string;
  logoUrl?: string;
};

export type Reaction = {
  emoji: string;
  count: number;
  reacted: boolean;
};

export type ThreadMessage = {
  id: string;
  at: string;
  text: string;
  author: string;
  own?: boolean;
  deleted?: boolean;
  edited?: boolean;
  reactions?: Reaction[];
  replyTo?: {
    id: string;
    text: string;
    author: string;
    deleted?: boolean;
  };
  attachments?: ThreadAttachment[];
};

export type ThreadDetail = Thread & {
  more: boolean;
  following?: boolean;
  canManage?: boolean;
  votes: number;
  voted: boolean;
  opening?: ThreadMessage | null;
  messages: ThreadMessage[];
};

export type PortalView =
  | "community"
  | "feature"
  | "roadmap"
  | "changelog"
  | "mine"
  | "upvoted"
  | "following"
  | "updates";

export type ThreadPage = {
  items: Thread[];
  page: number;
  pageSize: number;
  total: number;
  hasNextPage: boolean;
};

export type ThreadUpdateEvent = {
  id: string;
  type: "reply" | "solution" | "roadmap" | "status" | "release";
  at: string;
  messageId?: string;
  progress?: ThreadProgress;
  status?: ThreadStatus;
  author?: string;
  releaseId?: string;
  releaseTitle?: string;
  read: boolean;
  thread: Thread;
};

export type ThreadRelease = {
  id: string;
  title: string;
  description: string;
  kind: "release" | "improvement" | "fix";
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  linkedThreads: Array<{ id: string; title: string }>;
};

export type ThreadSettings = {
  enabled: boolean;
  aiEnabled: boolean;
  title: string;
  logoUrl: string;
  logoKey: string;
  accent: string;
};

export type ThreadDnsRecord = {
  type: "CNAME" | "TXT";
  name: string;
  value: string;
  purpose: string;
};

export type ThreadDomain = {
  id: string;
  hostname: string;
  status: "pending_dns" | "verified" | "provisioning" | "active" | "error";
  tlsStatus: "pending" | "provisioning" | "active" | "disabled" | "error";
  url?: string;
  ownershipVerifiedAt?: string;
  routingVerifiedAt?: string;
  tlsVerifiedAt?: string;
  lastError?: string;
  ownershipCheckStatus?:
    "verified" | "missing" | "mismatch" | "timeout" | "resolver_error";
  routingCheckStatus?:
    "verified" | "missing" | "mismatch" | "timeout" | "resolver_error";
  lastCheckedAt?: string;
  dnsRecords: ThreadDnsRecord[];
};

export type ThreadDailyActivity = {
  date: string;
  created: number;
  active: number;
};

export type ThreadCategoryCounts = Record<ThreadCategory, number>;

export type ThreadOverview = {
  total: number;
  open: number;
  openSupport: number;
  resolved: number;
  closed?: number;
  escalations: number;
  communityActivity: number;
  hidden: number;
  featured?: number;
  featureVotes: number;
  reportedReplies?: number;
  categoryCounts?: ThreadCategoryCounts;
  dailyActivity?: ThreadDailyActivity[];
};

export type ThreadManagement = ThreadSettings & {
  name: string;
  slug: string;
  organizationLogoUrl?: string;
  emailAvailable: boolean;
  hostedUrl: string;
  domains: ThreadDomain[];
  overview: ThreadOverview;
  resultCount: number;
  recentThreads: Thread[];
  threads: Thread[];
  releases: ThreadRelease[];
  domainConfiguration: {
    available: boolean;
    target?: string;
    tlsMode: "on-demand" | "external" | "disabled";
    mode: "cloud" | "self-host";
  };
};

export type ManageThreadsSection =
  | "overview"
  | "discussions"
  | "moderation"
  | "featured"
  | "changelog"
  | "branding"
  | "domains"
  | "settings";

export type ManageThreadsFilters = {
  section: ManageThreadsSection;
  page: number;
  search: string;
  category: string;
  status: string;
  visibility: string;
  progress?: string;
  escalated?: boolean;
};

export type ThreadsHttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
