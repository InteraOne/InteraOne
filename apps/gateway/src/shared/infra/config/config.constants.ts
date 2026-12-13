export const DEFAULT_APP_PORT = 3002;
export const DEFAULT_APP_ENV = "development";
export const DEFAULT_SERVICE_NAME = "interaone-gateway";
export const DEFAULT_CLIENT_URL = "http://localhost:5173";
export const DEFAULT_PUBLIC_API_URL = "http://localhost:3002";

export const DEFAULT_REDIS_HOST = "localhost";
export const DEFAULT_REDIS_PORT = 6379;
export const DEFAULT_SILO_ENDPOINT = "localhost";
export const DEFAULT_SILO_PORT = 9000;
export const DEFAULT_AWS_REGION = "us-east-1";

export const DEFAULT_MAILHOG_HOST = "localhost";
export const DEFAULT_MAILHOG_PORT = 1025;

export const DEFAULT_RATE_LIMIT_WINDOW_MS = 900_000;
export const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 10_000;

export const DEFAULT_COMPOSIO_TIMEOUT_MS = 15_000;
export const DEFAULT_COMPOSIO_SESSION_TTL_MS = 15 * 60_000;
export const DEFAULT_COMPOSIO_APPROVAL_TTL_MS = 10 * 60_000;
export const DEFAULT_COMPOSIO_MAX_SESSION_EXECUTIONS = 50;
export const DEFAULT_COMPOSIO_AGENT_CHANNELS =
  "widget,email,whatsapp,telegram,slack,discord";

export const DEFAULT_SLACK_BOT_SCOPES =
  "app_mentions:read,channels:history,groups:history,im:history,mpim:history,chat:write,users:read,users:read.email";

// VIEW_CHANNEL (1<<10) | SEND_MESSAGES (1<<11) | EMBED_LINKS (1<<14) | READ_MESSAGE_HISTORY (1<<16) | SEND_MESSAGES_IN_THREADS (1<<38)
export const DEFAULT_DISCORD_PERMISSIONS = "274877991936";
export const DEFAULT_DISCORD_OAUTH_SCOPES = "bot identify";
// GUILDS (1<<0) | GUILD_MESSAGES (1<<9) | DIRECT_MESSAGES (1<<12) | MESSAGE_CONTENT (1<<15)
export const DEFAULT_DISCORD_GATEWAY_INTENTS = 37377;
