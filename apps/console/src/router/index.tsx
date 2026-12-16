import { createBrowserRouter, Navigate } from "react-router";
import {
  CustomDomainPortalPage,
  LegacyThreadRedirect,
  PortalPage,
} from "@/domains/threads/pages/portal-page";
import { ManageThreads } from "@/domains/threads/pages/manage-threads-page";
import LoginPage from "../domains/auth/pages/login/page";
import SetupPage from "../domains/auth/pages/setup/page";
import PasswordRecoveryPage from "../domains/auth/pages/password-recovery/page";
import { SelectOrgPage } from "../domains/auth/pages/select-org/page";
import { DashboardHomePage } from "@/domains/dashboard/pages/page";
import { TicketsPage } from "@/domains/tickets/pages/tickets-page";
import { TicketDetailPage } from "@/domains/tickets/pages/ticket-detail-page";
import { MembersPage } from "@/domains/member/pages/members-page";
import { ContactsPage } from "@/domains/contacts/pages/contacts-page";
import { ContactDetailsPage } from "@/domains/contacts/pages/contact-details-page";
import { AgentsPage } from "@/domains/agent/pages/page";
import { WidgetPage } from "@/domains/widget/pages/page";
import { ConversationLayout } from "@/domains/conversation/components/conversation-layout";
import { ConversationsInboxPage } from "@/domains/conversation/pages/inbox-page";
import { ConversationChatPage } from "@/domains/conversation/pages/chat-page";
import { KnowledgeStaticPage } from "@/domains/knowledge/pages/static-page";
import { KnowledgeRealtimePage } from "@/domains/knowledge/pages/realtime-page";
import { GeneralSettingsPage } from "@/domains/settings/pages/general-page";
import { DangerZonePage } from "@/domains/settings/pages/danger-zone-page";
import { PlansPage } from "@/domains/billing/pages/plans-page";
import { UsagePage } from "@/domains/billing/pages/usage-page";
import { BillingSuccessPage } from "@/domains/billing/pages/billing-success-page";
import { BillingFailedPage } from "@/domains/billing/pages/billing-failed-page";
import { CreateOrganizationPage } from "@/domains/auth/pages/create-organization/page";
import { DashboardLayout } from "@/shared/layouts/dashboard-layout";
import { ProtectedRoute } from "@/shared/components/protected-route";
import QRCodeGeneratorPage from "@/domains/widget/pages/qr-generator-page";
import QRScannerLandingPage from "@/domains/widget/pages/qr-scanner-landing-page";
import { ChannelsPage } from "@/domains/channels/pages/channels-page";
import { IntegrationsPage } from "@/domains/integrations/pages/integrations-page";
import { ComposioToolkitPage } from "@/domains/integrations/pages/composio-toolkit-page";
import { CustomActionsPage } from "@/domains/custom-actions/pages/custom-actions-page";
import { CustomActionEditorPage } from "@/domains/custom-actions/pages/custom-action-editor-page";
import { EmailChannelSetupPage } from "@/domains/channels/pages/email-channel-setup";
import { WhatsAppChannelSetupPage } from "@/domains/channels/pages/whatsapp-channel-setup";
import { TelegramChannelSetupPage } from "@/domains/channels/pages/telegram-channel-setup";
import { SlackChannelSetupPage } from "@/domains/channels/pages/slack-channel-setup";
import { DiscordChannelSetupPage } from "@/domains/channels/pages/discord-channel-setup";
import { AcceptInvitePage } from "@/domains/auth/pages/accept-invite/page";
import { PipelinePage } from "@/domains/crm/pages/pipeline-page";
import { DealDetailsPage } from "@/domains/crm/pages/deal-details-page";
import { AccountsPage } from "@/domains/accounts/pages/accounts-page";
import { AccountDetailsPage } from "@/domains/accounts/pages/account-details-page";

const router = createBrowserRouter([
  { path: "/threads/:slug", element: <PortalPage /> },
  { path: "/threads/:slug/thread/:threadId", element: <PortalPage /> },
  { path: "/threads/:slug/:threadId", element: <LegacyThreadRedirect /> },
  {
    path: "/dashboard/threads",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout><ManageThreads /></DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/",
    element: <CustomDomainPortalPage />,
  },
  { path: "/thread/:threadId", element: <CustomDomainPortalPage /> },
  {
    path: "/auth/login",
    element: <LoginPage />,
  },
  {
    path: "/auth/signup",
    element: <SetupPage />,
  },
  {
    path: "/auth/password-recovery",
    element: <PasswordRecoveryPage />,
  },
  {
    path: "/auth/accept-invite",
    element: <AcceptInvitePage />,
  },
  {
    path: "/select-org",
    element: <SelectOrgPage />,
  },
  {
    path: "/organizations/create",
    element: <CreateOrganizationPage />,
  },
  {
    path: "/dashboard",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <DashboardHomePage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },

  {
    path: "/dashboard/conversations",
    element: <Navigate to="/dashboard/conversations/inbox/open" replace />,
  },
  {
    path: "/dashboard/conversations/inbox",
    element: <Navigate to="/dashboard/conversations/inbox/open" replace />,
  },
  {
    path: "/dashboard/conversations/inbox/open",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <ConversationLayout>
            <ConversationsInboxPage mode="all" />
          </ConversationLayout>
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/conversations/inbox/assigned",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <ConversationLayout>
            <ConversationsInboxPage mode="mine" />
          </ConversationLayout>
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/conversations/inbox/ai",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <ConversationLayout>
            <ConversationsInboxPage mode="ai" />
          </ConversationLayout>
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/conversations/inbox/chat/:conversationId",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <ConversationLayout>
            <ConversationChatPage />
          </ConversationLayout>
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/agents",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <AgentsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/members",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <MembersPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/tickets",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <TicketsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/tickets/:ticketId",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <TicketDetailPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/contacts",
    element: <Navigate to="/dashboard/crm/contacts" replace />,
  },
  {
    path: "/dashboard/contacts/all-contacts",
    element: <Navigate to="/dashboard/crm/contacts" replace />,
  },
  {
    path: "/dashboard/crm",
    element: <Navigate to="/dashboard/crm/contacts" replace />,
  },
  {
    path: "/dashboard/crm/contacts/:contactId",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <ContactDetailsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/crm/contacts",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <ContactsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/crm/organizations",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <AccountsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/crm/organizations/:accountId",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <AccountDetailsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/crm/companies/*",
    element: <Navigate to="/dashboard/crm/organizations" replace />,
  },
  {
    path: "/dashboard/crm/pipeline",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <PipelinePage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/crm/pipeline/:dealId",
    element: (
      <ProtectedRoute requiredRole="agent">
        <DashboardLayout>
          <DealDetailsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/widget",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <WidgetPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/widget/qr",
    element: (
      <ProtectedRoute requiredRole="owner">
        <DashboardLayout>
          <QRCodeGeneratorPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/c/:publicKey",
    element: <QRScannerLandingPage />,
  },
  {
    path: "/dashboard/channels",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <ChannelsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/integrations",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <IntegrationsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/integrations/composio/:toolkitSlug",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <ComposioToolkitPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/custom-actions",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout><CustomActionsPage /></DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/custom-actions/new",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout><CustomActionEditorPage /></DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/custom-actions/:actionId",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout><CustomActionEditorPage /></DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/channels/email",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <EmailChannelSetupPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/channels/whatsapp",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <WhatsAppChannelSetupPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/channels/telegram",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <TelegramChannelSetupPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/channels/slack",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <SlackChannelSetupPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/channels/discord",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <DiscordChannelSetupPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/knowledge",
    element: (
      <DashboardLayout>
        <Navigate to="/dashboard/knowledge/static" replace />
      </DashboardLayout>
    ),
  },
  {
    path: "/dashboard/knowledge/static",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <KnowledgeStaticPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/knowledge/realtime",
    element: (
      <ProtectedRoute requiredRole="admin">
        <DashboardLayout>
          <KnowledgeRealtimePage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/settings",
    element: <Navigate to="/dashboard/settings/general" replace />,
  },
  {
    path: "/dashboard/settings/general",
    element: (
      <ProtectedRoute requiredRole="owner">
        <DashboardLayout>
          <GeneralSettingsPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/settings/billing",
    element: <Navigate to="/dashboard/settings/billing/plans" replace />,
  },
  {
    path: "/dashboard/settings/billing/plans",
    element: (
      <ProtectedRoute requiredRole="owner">
        <DashboardLayout>
          <PlansPage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/settings/billing/usage",
    element: (
      <ProtectedRoute requiredRole="owner">
        <DashboardLayout>
          <UsagePage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/settings/billing/success",
    element: (
      <DashboardLayout>
        <BillingSuccessPage />
      </DashboardLayout>
    ),
  },
  {
    path: "/dashboard/settings/billing/failed",
    element: (
      <DashboardLayout>
        <BillingFailedPage />
      </DashboardLayout>
    ),
  },

  {
    path: "/dashboard/settings/danger-zone",
    element: (
      <ProtectedRoute requiredRole="owner">
        <DashboardLayout>
          <DangerZonePage />
        </DashboardLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/dashboard/organizations/create",
    element: <Navigate to="/organizations/create" replace />,
  },
  {
    path: "/dashboard/*",
    element: (
      <DashboardLayout>
        <div className="flex h-screen w-full items-center justify-center">
          <h1 className="text-2xl font-bold">404 - Page Not Found</h1>
        </div>
      </DashboardLayout>
    ),
  },
  {
    path: "*",
    element: (
      <div className="flex h-screen w-full items-center justify-center">
        <h1 className="text-2xl font-bold">404 - Page Not Found</h1>
      </div>
    ),
  },
]);

export default router;
