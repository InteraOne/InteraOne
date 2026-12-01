export interface ListContactsOptions {
  contactId?: string;
  search?: string;
  page?: number;
  limit?: number;
  lifecycleStage?: string;
  acquisitionSource?: string;
  ownerId?: string;
  organization?: string;
  customFieldKey?: string;
  customFieldValue?: string;
  interactionRange?: "7d" | "30d" | "90d" | "never";
  followUp?: "overdue" | "upcoming";
  tags?: string[];
  activityRange?: "24h" | "7d" | "30d" | "90d";
  conversationRange?: "1-2" | "3-10" | "10+";
  sort?: "name" | "recent" | "conversations" | "created";
}

export interface ContactWriteInput {
  name?: string;
  email?: string;
  phone?: string;
  emails?: Array<{ value: string; type: "work" | "home" | "mobile" | "other" }>;
  phones?: Array<{ value: string; type: "work" | "home" | "mobile" | "other" }>;
  company?: string;
  accountId?: string | null;
  tags?: string[];
  lifecycleStage?: string;
  ownerId?: string | null;
  acquisitionSource?: string;
  preferredChannel?: string | null;
  nextFollowUpAt?: string | null;
  lastContactedAt?: string | null;
  customFields?: Record<string, unknown>;
}

export interface UpsertFromAIInput {
  organizationId: string;
  conversationId: string;
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  tags?: string[];
  note?: string;
  sentiment?: "positive" | "neutral" | "negative";
  summary?: string;
  topics?: string[];
}
