import { apiClient } from "@/shared/lib/api-client";
import type {
  CreateCrmRecordPayload,
  CrmRecord,
  CrmRecordColor,
  CrmRecordStage,
  SalesPipeline,
  UpdatePipelinePayload,
  UpdateCrmRecordPayload,
} from "../types/types";

interface CrmRecordsResponse {
  data: { deals?: CrmRecord[] };
}

interface PipelineResponse {
  data: { pipeline: SalesPipeline };
}

interface ActivityResponse {
  data: { activity: CrmRecord["activities"][number] };
}

export const crmRecordsApi = {
  async list(): Promise<CrmRecord[]> {
    const response = await apiClient.get<CrmRecordsResponse>("/deals");
    return response.data?.deals || [];
  },

  async getPipeline(): Promise<SalesPipeline> {
    const response = await apiClient.get<PipelineResponse>("/deals/pipeline");
    return response.data.pipeline;
  },

  async updatePipeline(payload: UpdatePipelinePayload): Promise<SalesPipeline> {
    const response = await apiClient.put<PipelineResponse>(
      "/deals/pipeline",
      payload,
    );
    return response.data.pipeline;
  },

  async create(payload: CreateCrmRecordPayload): Promise<{ _id: string }> {
    const response = await apiClient.post<{ data: { deal: { _id: string } } }>(
      "/deals",
      payload,
    );
    return response.data.deal;
  },

  async update(id: string, payload: UpdateCrmRecordPayload): Promise<void> {
    await apiClient.patch(`/deals/${id}`, payload);
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/deals/${id}`);
  },

  async updateStage(id: string, stage: CrmRecordStage): Promise<void> {
    await apiClient.patch(`/deals/${id}/stage`, { stage });
  },

  async updateColor(id: string, color: CrmRecordColor): Promise<void> {
    await apiClient.patch(`/deals/${id}/color`, { color });
  },

  async move(
    id: string,
    stage: CrmRecordStage,
    position: number,
  ): Promise<void> {
    await apiClient.patch(`/deals/${id}/move`, { stage, position });
  },

  async updateNextAction(id: string, nextAction: string): Promise<void> {
    await apiClient.patch(`/deals/${id}/next-action`, { nextAction });
  },

  async addActivity(
    id: string,
    content: string,
    dueAt?: string,
    category?: "todo" | "email" | "call" | "meeting" | "document",
    customFields?: Record<string, unknown>,
    durationMinutes?: number,
  ): Promise<CrmRecord["activities"][number]> {
    const response = await apiClient.post<ActivityResponse>(
      `/deals/${id}/activities`,
      {
        content,
        dueAt,
        category,
        customFields,
        durationMinutes,
      },
    );
    return response.data.activity;
  },

  async updatePriority(id: string, priority: 1 | 2 | 3): Promise<void> {
    await apiClient.patch(`/deals/${id}/priority`, { priority });
  },

  async completeActivity(id: string, activityId: string): Promise<void> {
    await apiClient.patch(`/deals/${id}/activities/${activityId}/complete`);
  },

  async updateActivity(
    id: string,
    activityId: string,
    payload: {
      content?: string;
      dueAt?: string | null;
      durationMinutes?: number;
      category?: "todo" | "email" | "call" | "meeting" | "document";
      customFields?: Record<string, unknown>;
    },
  ): Promise<void> {
    await apiClient.patch(
      `/deals/${id}/activities/${encodeURIComponent(activityId)}`,
      payload,
    );
  },

  async deleteActivity(id: string, activityId: string): Promise<void> {
    await apiClient.delete(
      `/deals/${id}/activities/${encodeURIComponent(activityId)}`,
    );
  },

  async updateNote(id: string, activityId: string, content: string) {
    return this.updateActivity(id, activityId, { content });
  },

  async deleteNote(id: string, activityId: string) {
    return this.deleteActivity(id, activityId);
  },
};
