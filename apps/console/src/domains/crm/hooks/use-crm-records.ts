import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { crmRecordsApi } from "../api/crm-records.api";
import type {
  CreateCrmRecordPayload,
  CrmRecordColor,
  CrmRecordStage,
  UpdatePipelinePayload,
  UpdateCrmRecordPayload,
} from "../types/types";

export function useSalesPipeline() {
  return useQuery({
    queryKey: ["crm-records", "pipeline"],
    queryFn: crmRecordsApi.getPipeline,
  });
}

export function useCrmRecords() {
  return useQuery({
    queryKey: ["crm-records"],
    queryFn: () => crmRecordsApi.list(),
  });
}

export function useCreateCrmRecord() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCrmRecordPayload) =>
      crmRecordsApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useUpdateCrmRecord() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateCrmRecordPayload & { id: string }) =>
      crmRecordsApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
    },
  });
}

export function useDeleteCrmRecord() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => crmRecordsApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useUpdateCrmRecordStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: CrmRecordStage }) =>
      crmRecordsApi.updateStage(id, stage),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useUpdateCrmRecordColor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, color }: { id: string; color: CrmRecordColor }) =>
      crmRecordsApi.updateColor(id, color),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
    },
  });
}

export function useMoveCrmRecord() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      stage,
      position,
    }: {
      id: string;
      stage: CrmRecordStage;
      position: number;
    }) => crmRecordsApi.move(id, stage, position),
    onMutate: async ({ id, stage, position }) => {
      await queryClient.cancelQueries({
        queryKey: ["crm-records"],
        exact: true,
      });
      const previous = queryClient.getQueryData<
        import("../types/types").CrmRecord[]
      >(["crm-records"]);
      if (!previous) return { previous };
      const moving = previous.find((item) => item.id === id);
      if (!moving) return { previous };
      const withoutMoving = previous.filter((item) => item.id !== id);
      const targetItems = withoutMoving
        .filter((item) => item.stage === stage)
        .sort((a, b) => a.position - b.position);
      targetItems.splice(Math.min(position, targetItems.length), 0, {
        ...moving,
        stage,
      });
      const targetMap = new Map(
        targetItems.map((item, index) => [
          item.id,
          { ...item, position: index },
        ]),
      );
      queryClient.setQueryData(
        ["crm-records"],
        withoutMoving
          .filter((item) => item.stage !== stage)
          .concat(targetItems.map((item) => targetMap.get(item.id)!)),
      );
      return { previous };
    },
    onError: (_error, _payload, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["crm-records"], context.previous);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["crm-records"],
        exact: true,
      });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useUpdateCrmRecordNextAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, nextAction }: { id: string; nextAction: string }) =>
      crmRecordsApi.updateNextAction(id, nextAction),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
    },
  });
}

export function useAddCrmRecordActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      content,
      dueAt,
      category,
      customFields,
      durationMinutes,
    }: {
      id: string;
      content: string;
      dueAt?: string;
      category?: "todo" | "email" | "call" | "meeting" | "document";
      customFields?: Record<string, unknown>;
      durationMinutes?: number;
    }) =>
      crmRecordsApi.addActivity(
        id,
        content,
        dueAt,
        category,
        customFields,
        durationMinutes,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useUpdateCrmRecordPriority() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, priority }: { id: string; priority: 1 | 2 | 3 }) =>
      crmRecordsApi.updatePriority(id, priority),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["crm-records"] }),
  });
}

export function useCompleteCrmRecordActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, activityId }: { id: string; activityId: string }) =>
      crmRecordsApi.completeActivity(id, activityId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["crm-records"] }),
  });
}

export function useUpdateCrmRecordActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      activityId,
      payload,
    }: {
      id: string;
      activityId: string;
      payload: {
        content?: string;
        dueAt?: string | null;
        durationMinutes?: number;
        category?: "todo" | "email" | "call" | "meeting" | "document";
        customFields?: Record<string, unknown>;
      };
    }) => crmRecordsApi.updateActivity(id, activityId, payload),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["crm-records"] }),
  });
}

export function useDeleteCrmRecordActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, activityId }: { id: string; activityId: string }) =>
      crmRecordsApi.deleteActivity(id, activityId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["crm-records"] }),
  });
}

// Backward-compatible note helpers used by the deal workspace.
export function useUpdateCrmRecordNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      activityId,
      content,
    }: {
      id: string;
      activityId: string;
      content: string;
    }) => crmRecordsApi.updateNote(id, activityId, content),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["crm-records"] }),
  });
}

export function useDeleteCrmRecordNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, activityId }: { id: string; activityId: string }) =>
      crmRecordsApi.deleteNote(id, activityId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["crm-records"] }),
  });
}

export function useUpdateSalesPipeline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdatePipelinePayload) =>
      crmRecordsApi.updatePipeline(payload),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({
        queryKey: ["crm-records", "pipeline"],
      });
      const previous = queryClient.getQueryData(["crm-records", "pipeline"]);
      queryClient.setQueryData(
        ["crm-records", "pipeline"],
        (current: { isDefault?: boolean } | undefined) => ({
          ...current,
          ...payload,
          isDefault: false,
        }),
      );
      return { previous };
    },
    onError: (_error, _payload, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["crm-records", "pipeline"], context.previous);
      }
    },
    onSuccess: (pipeline) => {
      queryClient.setQueryData(["crm-records", "pipeline"], pipeline);
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
    },
  });
}
