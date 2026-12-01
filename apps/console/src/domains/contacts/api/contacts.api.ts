import { apiClient } from "@/shared/lib/api-client";
import type {
  ContactListItem,
  ContactConflictItem,
  ContactInsight,
  ContactNote,
  ContactOwner,
  ContactTimelineItem,
  ContactWritePayload,
  ContactFieldDefinition,
} from "../types/types";

interface ApiDataResponse<T> {
  data: T;
}

export interface AiTaggingLimits {
  maxWorkspaceTags: number;
  maxTagsPerContact: number;
  maxNewTagsPerConversation: number;
}

export interface AiTaggingSettings {
  limits: AiTaggingLimits;
  aiCreatedTagCount: number;
}

interface CreatedContact {
  _id: string;
  id?: string;
}

interface ContactsResponse {
  success: boolean;
  message: string;
  data: {
    contacts: ContactListItem[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ContactListQuery {
  search?: string;
  page?: number;
  limit?: number;
  lifecycleStage?: string;
  organization?: string;
  ownerId?: string;
  customFieldKey?: string;
  customFieldValue?: string;
  interactionRange?: "7d" | "30d" | "90d" | "never";
  acquisitionSource?: string;
  tags?: string[];
  activityRange?: string;
  conversationRange?: string;
  sort?: string;
}

export interface ContactListPage {
  contacts: ContactListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface ConflictsResponse {
  success: boolean;
  message: string;
  data: ContactConflictItem[];
}

class ContactsApi {
  async getContacts(): Promise<ContactListItem[]> {
    const response = await apiClient.get<ContactsResponse>(
      "/contacts?limit=300",
    );
    return response.data?.contacts || [];
  }

  async getContact(id: string): Promise<ContactListItem> {
    const res = await apiClient.get<ApiDataResponse<{ contact: ContactListItem }>>(`/contacts/${encodeURIComponent(id)}`);
    return res.data.contact;
  }

  async getContactsPage(query: ContactListQuery): Promise<ContactListPage> {
    const params = new URLSearchParams();
    if (query.search?.trim()) params.set("q", query.search.trim());
    if (query.page) params.set("page", String(query.page));
    if (query.limit) params.set("limit", String(query.limit));
    if (query.lifecycleStage && query.lifecycleStage !== "all") {
      params.set("lifecycleStage", query.lifecycleStage);
    }
    if (query.organization?.trim()) params.set("organization", query.organization.trim());
    if (query.ownerId && query.ownerId !== "all") params.set("ownerId", query.ownerId);
    if (query.customFieldKey && query.customFieldValue !== undefined && query.customFieldValue !== "") {
      params.set("customFieldKey", query.customFieldKey);
      params.set("customFieldValue", query.customFieldValue);
    }
    if (query.interactionRange) params.set("interactionRange", query.interactionRange);
    if (query.acquisitionSource && query.acquisitionSource !== "all") {
      params.set("acquisitionSource", query.acquisitionSource);
    }
    if (query.tags?.length) params.set("tags", query.tags.join(","));
    if (query.activityRange && query.activityRange !== "all") {
      params.set("activityRange", query.activityRange);
    }
    if (query.conversationRange && query.conversationRange !== "all") {
      params.set("conversationRange", query.conversationRange);
    }
    if (query.sort) params.set("sort", query.sort);

    const response = await apiClient.get<ContactsResponse>(
      `/contacts?${params.toString()}`,
    );
    return {
      contacts: response.data?.contacts || [],
      total: response.data?.total || 0,
      page: response.data?.page || query.page || 1,
      limit: response.data?.limit || query.limit || 10,
      totalPages: response.data?.totalPages || 1,
    };
  }

  async createContact(
    payload: ContactWritePayload & { name: string },
  ): Promise<CreatedContact> {
    const res = await apiClient.post<
      ApiDataResponse<{ contact: CreatedContact }>
    >("/contacts", payload);
    return res.data?.contact;
  }

  async getContactOwners(): Promise<ContactOwner[]> {
    const res =
      await apiClient.get<ApiDataResponse<{ owners: ContactOwner[] }>>(
        "/contacts/owners",
      );
    return res.data?.owners || [];
  }

  async getTags(): Promise<string[]> {
    const res = await apiClient.get<ApiDataResponse<{ tags: string[] }>>("/contacts/tag-catalog");
    return res.data?.tags || [];
  }

  async getAiTaggingSettings(): Promise<AiTaggingSettings> {
    const res = await apiClient.get<ApiDataResponse<AiTaggingSettings>>("/contacts/tag-catalog/ai-settings");
    return res.data;
  }

  async updateAiTaggingLimits(limits: AiTaggingLimits): Promise<AiTaggingSettings> {
    const res = await apiClient.patch<ApiDataResponse<AiTaggingSettings>>("/contacts/tag-catalog/ai-settings", limits);
    return res.data;
  }

  async createTag(name: string): Promise<void> {
    await apiClient.post("/contacts/tag-catalog", { name });
  }

  async renameTag(name: string, nextName: string): Promise<void> {
    await apiClient.patch(`/contacts/tag-catalog/${encodeURIComponent(name)}`, { name: nextName });
  }

  async deleteTag(name: string): Promise<void> {
    await apiClient.delete(`/contacts/tag-catalog/${encodeURIComponent(name)}`);
  }

  async getFieldDefinitions(): Promise<ContactFieldDefinition[]> {
    const res = await apiClient.get<ApiDataResponse<{ fields: ContactFieldDefinition[] }>>("/contacts/field-definitions");
    return res.data?.fields || [];
  }

  async createFieldDefinition(field: ContactFieldDefinition): Promise<void> {
    await apiClient.post("/contacts/field-definitions", field);
  }

  async updateFieldDefinition(key: string, payload: Partial<Pick<ContactFieldDefinition, "label" | "required" | "options">>): Promise<void> {
    await apiClient.patch(`/contacts/field-definitions/${encodeURIComponent(key)}`, payload);
  }

  async deleteFieldDefinition(key: string): Promise<void> {
    await apiClient.delete(`/contacts/field-definitions/${encodeURIComponent(key)}`);
  }

  async deleteContacts(ids: string[]): Promise<void> {
    await apiClient.delete("/contacts", { ids });
  }

  async bulkAddTags(ids: string[], tags: string[]): Promise<void> {
    await apiClient.post("/contacts/tags", { ids, tags });
  }

  async addNote(id: string, content: string): Promise<ContactNote> {
    const res = await apiClient.post<ApiDataResponse<ContactNote>>(
      `/contacts/${id}/notes`,
      { content },
    );
    return res.data;
  }

  async updateNote(
    id: string,
    noteId: string,
    updates: string | { content?: string; pinned?: boolean },
  ): Promise<ContactNote> {
    const res = await apiClient.patch<ApiDataResponse<ContactNote>>(
      `/contacts/${id}/notes/${encodeURIComponent(noteId)}`,
      typeof updates === "string" ? { content: updates } : updates,
    );
    return res.data;
  }

  async deleteNote(id: string, noteId: string): Promise<void> {
    await apiClient.delete(
      `/contacts/${id}/notes/${encodeURIComponent(noteId)}`,
    );
  }

  async addTimelineItem(
    id: string,
    payload: Pick<ContactTimelineItem, "type" | "title" | "fileName" | "fileKey" | "mimeType" | "size">,
  ): Promise<ContactTimelineItem> {
    const res = await apiClient.post<ApiDataResponse<ContactTimelineItem>>(
      `/contacts/${id}/timeline`,
      payload,
    );
    return res.data;
  }

  async addActivity(
    id: string,
    payload: {
      title: string;
      content?: string;
      activityType: "call" | "meeting" | "task" | "deadline" | "lunch";
      startAt: string;
      endAt: string;
      priority: "none" | "low" | "medium" | "normal" | "high";
      status: "scheduled" | "done";
      location?: string;
      videoCallUrl?: string;
    },
  ): Promise<ContactTimelineItem> {
    const res = await apiClient.post<ApiDataResponse<ContactTimelineItem>>(
      `/contacts/${id}/activities`,
      payload,
    );
    return res.data;
  }

  async updateActivityStatus(
    id: string,
    activityId: string,
    status: "scheduled" | "done",
  ): Promise<ContactTimelineItem> {
    const res = await apiClient.patch<ApiDataResponse<ContactTimelineItem>>(
      `/contacts/${id}/activities/${encodeURIComponent(activityId)}/status`,
      { status },
    );
    return res.data;
  }

  async updateActivity(
    id: string,
    activityId: string,
    payload: Parameters<typeof contactsApi.addActivity>[1],
  ): Promise<ContactTimelineItem> {
    const res = await apiClient.patch<ApiDataResponse<ContactTimelineItem>>(
      `/contacts/${id}/activities/${encodeURIComponent(activityId)}`,
      payload,
    );
    return res.data;
  }

  async deleteActivity(id: string, activityId: string): Promise<void> {
    await apiClient.delete(`/contacts/${id}/activities/${encodeURIComponent(activityId)}`);
  }

  async updateTimelineItem(id: string, itemId: string, content: string): Promise<ContactTimelineItem> {
    const res = await apiClient.patch<ApiDataResponse<ContactTimelineItem>>(
      `/contacts/${id}/timeline/${encodeURIComponent(itemId)}`,
      { content },
    );
    return res.data;
  }

  async deleteTimelineItem(id: string, itemId: string): Promise<void> {
    await apiClient.delete(`/contacts/${id}/timeline/${encodeURIComponent(itemId)}`);
  }

  async updateInsights(id: string, insights: ContactInsight): Promise<ContactInsight> {
    const res = await apiClient.patch<ApiDataResponse<ContactInsight>>(
      `/contacts/${id}/insights`,
      insights,
    );
    return res.data;
  }

  async sendEmail(
    id: string,
    payload: { subject: string; body: string; html?: string; from?: string },
  ): Promise<ContactTimelineItem> {
    const res = await apiClient.post<ApiDataResponse<ContactTimelineItem>>(
      `/contacts/${id}/email`,
      payload,
    );
    return res.data;
  }

  async addTag(id: string, tag: string): Promise<string> {
    const res = await apiClient.post<ApiDataResponse<{ tag: string }>>(
      `/contacts/${id}/tags`,
      { tag },
    );
    return res.data?.tag || tag;
  }

  async removeTag(id: string, tag: string): Promise<void> {
    await apiClient.delete(`/contacts/${id}/tags/${encodeURIComponent(tag)}`);
  }

  async getPendingConflicts(): Promise<ContactConflictItem[]> {
    const res = await apiClient.get<ConflictsResponse>("/contacts/conflicts");
    return res.data || [];
  }

  async resolveConflict(
    id: string,
    action: "apply" | "dismiss",
  ): Promise<void> {
    await apiClient.post(`/contacts/conflicts/${id}/resolve`, { action });
  }

  async updateContact(
    id: string,
    payload: ContactWritePayload,
  ): Promise<unknown> {
    const res = await apiClient.patch<ApiDataResponse<{ contact: unknown }>>(
      `/contacts/${id}`,
      payload,
    );
    return res.data;
  }
}

export const contactsApi = new ContactsApi();
