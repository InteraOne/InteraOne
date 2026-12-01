import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { contactsApi } from "../api/contacts.api";
import type { ContactListQuery } from "../api/contacts.api";
import type {
  ContactListItem,
  ContactConflictItem,
  ContactWritePayload,
} from "../types/types";
import { useAuthStore } from "@/domains/auth/store/auth.store";

export function useContacts() {
  const organizationId = useAuthStore((state) => state.organization?._id);
  return useQuery<ContactListItem[], Error>({
    queryKey: ["contacts", organizationId],
    queryFn: () => contactsApi.getContacts(),
    enabled: Boolean(organizationId),
  });
}

export function useContact(id?: string) {
  const organizationId = useAuthStore((state) => state.organization?._id);
  return useQuery({
    queryKey: ["contacts", "detail", organizationId, id],
    queryFn: () => contactsApi.getContact(id!),
    enabled: Boolean(organizationId && id),
  });
}

export function useContactsPage(
  query: ContactListQuery,
  options?: { enabled?: boolean },
) {
  const organizationId = useAuthStore((state) => state.organization?._id);
  return useQuery({
    queryKey: ["contacts", "page", organizationId, query],
    queryFn: () => contactsApi.getContactsPage(query),
    enabled: Boolean(organizationId) && (options?.enabled ?? true),
  });
}

export function useContactOwners() {
  const organizationId = useAuthStore((state) => state.organization?._id);
  return useQuery({
    queryKey: ["contacts", "owners", organizationId],
    queryFn: () => contactsApi.getContactOwners(),
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(organizationId),
  });
}

export function useContactTags() {
  const organizationId = useAuthStore((state) => state.organization?._id);
  return useQuery({
    queryKey: ["contacts", "tags", organizationId],
    queryFn: () => contactsApi.getTags(),
    enabled: Boolean(organizationId),
  });
}

export function useContactFieldDefinitions() {
  const organizationId = useAuthStore((state) => state.organization?._id);
  return useQuery({
    queryKey: ["contacts", "field-definitions", organizationId],
    queryFn: () => contactsApi.getFieldDefinitions(),
    enabled: Boolean(organizationId),
  });
}

export function usePendingConflicts() {
  const organizationId = useAuthStore((state) => state.organization?._id);
  return useQuery<ContactConflictItem[], Error>({
    queryKey: ["contacts", "conflicts", organizationId],
    queryFn: () => contactsApi.getPendingConflicts(),
    enabled: Boolean(organizationId),
  });
}

export function useResolveConflict() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conflictId,
      action,
    }: {
      conflictId: string;
      action: "apply" | "dismiss";
    }) => contactsApi.resolveConflict(conflictId, action),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["contacts", "conflicts"] });
    },
  });
}

export function useDeleteContacts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => contactsApi.deleteContacts(ids),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useCreateContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ContactWritePayload & { name: string }) =>
      contactsApi.createContact(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useBulkAddTags() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, tags }: { ids: string[]; tags: string[] }) =>
      contactsApi.bulkAddTags(ids, tags),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useUpdateContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: ContactWritePayload & { id: string }) =>
      contactsApi.updateContact(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["conversation"] });
      queryClient.invalidateQueries({ queryKey: ["crm-records"] });
    },
  });
}
