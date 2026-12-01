import { authApi } from "@/domains/auth/api/auth.api";

export const contactLabelColorStorageKey = () =>
  `contact-label-colors:${authApi.getActiveOrgId() || "none"}`;
