import dotenv from "dotenv";
import {
  DEFAULT_APP_ENV,
  DEFAULT_APP_PORT,
  DEFAULT_AWS_REGION,
  DEFAULT_CLIENT_URL,
  DEFAULT_COMPOSIO_AGENT_CHANNELS,
  DEFAULT_COMPOSIO_APPROVAL_TTL_MS,
  DEFAULT_COMPOSIO_MAX_SESSION_EXECUTIONS,
  DEFAULT_COMPOSIO_SESSION_TTL_MS,
  DEFAULT_COMPOSIO_TIMEOUT_MS,
  DEFAULT_DISCORD_GATEWAY_INTENTS,
  DEFAULT_DISCORD_OAUTH_SCOPES,
  DEFAULT_DISCORD_PERMISSIONS,
  DEFAULT_MAILHOG_HOST,
  DEFAULT_MAILHOG_PORT,
  DEFAULT_PUBLIC_API_URL,
  DEFAULT_RATE_LIMIT_MAX_REQUESTS,
  DEFAULT_RATE_LIMIT_WINDOW_MS,
  DEFAULT_REDIS_HOST,
  DEFAULT_REDIS_PORT,
  DEFAULT_SERVICE_NAME,
  DEFAULT_SILO_ENDPOINT,
  DEFAULT_SILO_PORT,
  DEFAULT_SLACK_BOT_SCOPES,
} from "./config.constants";

dotenv.config();

interface Config {
  app: {
    port: number;
    env: string;
    serviceName: string;
    clientUrl: string;
    mode: "cloud" | "self-host";
    apiUrl: string;
    allowedDomains: string[];
    threads: {
      tlsMode: "on-demand" | "external" | "disabled";
    };
  };
  logging: {
    level: string;
  };
  security: {
    readonly aiToolSecret?: string;
  };
  database: {
    mongoUri: string;
  };
  redis: {
    redisUri?: string;
    host: string;
    port: number;
    password?: string;
  };
  jwt: {
    secret: string;
    expiresIn: string | number;
    refreshSecret: string;
    refreshExpiresIn: string | number;
  };
  email: {
    provider: "mailhog" | "smtp" | "ses" | "resend" | "disabled";
    from: {
      name: string;
      email: string;
    };
    resendApiKey: string;
    mailhog: {
      host: string;
      port: number;
    };
  };
  rateLimit: {
    windowMs: number;
    maxRequests: number;
  };
  cors: {
    allowedOrigins: string[];
  };
  silo: {
    bucketName: string;
    silo_uri: string;
    silo_public_url: string;
    endpoint: string;
    port: number;
    useSSL: boolean;
    accessKey?: string;
    secretKey?: string;
    publicUrl: string;
  };
  aws: {
    region: string;
    accessKeyId?: string;
    secretAccessKey?: string;
  };
  composio: {
    enabled: boolean;
    apiKey?: string;
    redirectUrl?: string;
    environment: string;
    timeoutMs: number;
    sessionTtlMs: number;
    approvalTtlMs: number;
    maxSessionExecutions: number;
    agentChannels: string[];
  };
  customActions: {
    encryptionKey?: string;
  };
  slack: {
    clientId?: string;
    clientSecret?: string;
    signingSecret?: string;
    redirectUri?: string;
    scopes: string[];
    tokenEncryptionKey?: string;
  };
  discord: {
    clientId?: string;
    clientSecret?: string;
    botToken?: string;
    redirectUri?: string;
    permissions: string;
    scopes: string[];
    gatewayIntents: number;
    tokenEncryptionKey?: string;
  };
}

function parseEmailProvider(value?: string): Config["email"]["provider"] {
  const normalized = (value || "").toLowerCase();
  if (
    normalized === "mailhog" ||
    normalized === "smtp" ||
    normalized === "ses" ||
    normalized === "resend" ||
    normalized === "disabled"
  ) {
    return normalized;
  }
  return process.env.NODE_ENV === "development" ? "mailhog" : "disabled";
}

function parseRedisConfig(): Config["redis"] {
  const redisUri = process.env.REDIS_URI;
  if (redisUri) {
    const url = new URL(redisUri);
    return {
      redisUri,
      host: url.hostname,
      port: url.port ? parseInt(url.port, 10) : DEFAULT_REDIS_PORT,
      password: url.password || undefined,
    };
  }

  return {
    redisUri,
    host: process.env.REDIS_HOST || DEFAULT_REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT || String(DEFAULT_REDIS_PORT), 10),
    password: process.env.REDIS_PASSWORD,
  };
}

function parseSiloConfig(): Config["silo"] {
  const siloUri = process.env.SILO_URI;
  const siloPublicUrl = process.env.SILO_PUBLIC_URL || "";

  if (siloUri) {
    const url = new URL(siloUri);
    const useSSL = url.protocol === "https:";
    const port = url.port ? parseInt(url.port, 10) : useSSL ? 443 : 80;

    return {
      bucketName: process.env.SILO_BUCKET_NAME!,
      silo_uri: siloUri,
      silo_public_url: siloPublicUrl,
      endpoint: url.hostname,
      port,
      useSSL,
      accessKey: url.username || process.env.SILO_ACCESS_KEY,
      secretKey: url.password || process.env.SILO_SECRET_KEY,
      publicUrl: siloPublicUrl,
    };
  }

  return {
    bucketName: process.env.SILO_BUCKET_NAME!,
    silo_uri: siloUri || "",
    silo_public_url: siloPublicUrl,
    endpoint: process.env.SILO_ENDPOINT || DEFAULT_SILO_ENDPOINT,
    port: parseInt(process.env.SILO_PORT || String(DEFAULT_SILO_PORT), 10),
    useSSL: process.env.SILO_USE_SSL === "true",
    accessKey: process.env.SILO_ACCESS_KEY,
    secretKey: process.env.SILO_SECRET_KEY,
    publicUrl: siloPublicUrl,
  };
}

const env = process.env.NODE_ENV || DEFAULT_APP_ENV;

const config: Config = {
  app: {
    port: parseInt(process.env.PORT || String(DEFAULT_APP_PORT), 10),
    env,
    serviceName: process.env.SERVICE_NAME || DEFAULT_SERVICE_NAME,
    clientUrl:
      process.env.CLIENT_URL ||
      (env === "production"
        ? (() => {
          throw new Error(
            "CLIENT_URL environment variable is required in production",
          );
        })()
        : DEFAULT_CLIENT_URL),
    mode:
      (process.env.INTERAONE_MODE || "self-host").toLowerCase() === "cloud"
        ? "cloud"
        : "self-host",
    apiUrl: process.env.PUBLIC_API_URL || DEFAULT_PUBLIC_API_URL,
    allowedDomains: (
      process.env.ALLOWED_DOMAINS ||
      process.env.ALLOWED_DOMAIN ||
      ""
    )
      .split(",")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean),
    threads: {
      tlsMode:
        process.env.THREADS_TLS_MODE === "on-demand" ||
          process.env.THREADS_TLS_MODE === "external"
          ? process.env.THREADS_TLS_MODE
          : "disabled",
    },
  },
  logging: {
    level: process.env.LOG_LEVEL || (env === "production" ? "info" : "debug"),
  },
  security: {
    get aiToolSecret() {
      return process.env.AI_TOOL_SECRET;
    },
  },
  database: {
    mongoUri: process.env.MONGODB_URI!,
  },
  redis: parseRedisConfig(),
  jwt: {
    secret: process.env.JWT_SECRET!,
    expiresIn: process.env.JWT_EXPIRES_IN!,
    refreshSecret: process.env.JWT_REFRESH_SECRET!,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN!,
  },
  email: {
    provider: parseEmailProvider(process.env.EMAIL_PROVIDER),
    from: {
      name: process.env.EMAIL_FROM_NAME!,
      email: process.env.EMAIL_FROM_EMAIL!,
    },
    resendApiKey: process.env.RESEND_API_KEY || "",
    mailhog: {
      host: process.env.MAILHOG_HOST || DEFAULT_MAILHOG_HOST,
      port: parseInt(
        process.env.MAILHOG_PORT || String(DEFAULT_MAILHOG_PORT),
        10,
      ),
    },
  },
  rateLimit: {
    windowMs: parseInt(
      process.env.RATE_LIMIT_WINDOW_MS || String(DEFAULT_RATE_LIMIT_WINDOW_MS),
      10,
    ),
    maxRequests: parseInt(
      process.env.RATE_LIMIT_MAX_REQUESTS ||
        String(DEFAULT_RATE_LIMIT_MAX_REQUESTS),
      10,
    ),
  },
  cors: {
    allowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  },
  silo: parseSiloConfig(),
  aws: {
    region: process.env.AWS_REGION || DEFAULT_AWS_REGION,
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
  composio: {
    enabled: process.env.COMPOSIO_ENABLED === "true",
    apiKey: process.env.COMPOSIO_API_KEY,
    redirectUrl: process.env.COMPOSIO_REDIRECT_URL,
    environment: process.env.COMPOSIO_ENVIRONMENT || env,
    timeoutMs: parseInt(
      process.env.COMPOSIO_TIMEOUT_MS || String(DEFAULT_COMPOSIO_TIMEOUT_MS),
      10,
    ),
    sessionTtlMs: Math.max(
      60_000,
      Number(
        process.env.COMPOSIO_SESSION_TTL_MS || DEFAULT_COMPOSIO_SESSION_TTL_MS,
      ),
    ),
    approvalTtlMs: Math.max(
      60_000,
      Number(
        process.env.COMPOSIO_APPROVAL_TTL_MS || DEFAULT_COMPOSIO_APPROVAL_TTL_MS,
      ),
    ),
    maxSessionExecutions: Math.max(
      1,
      Number(
        process.env.COMPOSIO_MAX_SESSION_EXECUTIONS ||
          DEFAULT_COMPOSIO_MAX_SESSION_EXECUTIONS,
      ),
    ),
    agentChannels: (
      process.env.COMPOSIO_AGENT_CHANNELS || DEFAULT_COMPOSIO_AGENT_CHANNELS
    )
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  },
  customActions: {
    // Keep the existing key as a compatibility fallback while deployments
    // migrate to the integration-neutral setting.
    encryptionKey:
      process.env.CUSTOM_ACTION_ENCRYPTION_KEY ||
      process.env.LEAD_SOURCE_ENCRYPTION_KEY,
  },
  slack: {
    clientId: process.env.SLACK_CLIENT_ID,
    clientSecret: process.env.SLACK_CLIENT_SECRET,
    signingSecret: process.env.SLACK_SIGNING_SECRET,
    redirectUri: process.env.SLACK_REDIRECT_URI,
    scopes: (process.env.SLACK_BOT_SCOPES || DEFAULT_SLACK_BOT_SCOPES)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    tokenEncryptionKey:
      process.env.SLACK_TOKEN_ENCRYPTION_KEY ||
      process.env.CUSTOM_ACTION_ENCRYPTION_KEY ||
      process.env.LEAD_SOURCE_ENCRYPTION_KEY,
  },
  discord: {
    clientId: process.env.DISCORD_CLIENT_ID,
    clientSecret: process.env.DISCORD_CLIENT_SECRET,
    botToken: process.env.DISCORD_BOT_TOKEN,
    redirectUri: process.env.DISCORD_REDIRECT_URI,
    permissions: process.env.DISCORD_PERMISSIONS || DEFAULT_DISCORD_PERMISSIONS,
    scopes: (process.env.DISCORD_OAUTH_SCOPES || DEFAULT_DISCORD_OAUTH_SCOPES)
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean),
    gatewayIntents: Number(
      process.env.DISCORD_GATEWAY_INTENTS || DEFAULT_DISCORD_GATEWAY_INTENTS,
    ),
    tokenEncryptionKey:
      process.env.DISCORD_TOKEN_ENCRYPTION_KEY ||
      process.env.CUSTOM_ACTION_ENCRYPTION_KEY ||
      process.env.LEAD_SOURCE_ENCRYPTION_KEY,
  },
};

export { config };
export default config;
