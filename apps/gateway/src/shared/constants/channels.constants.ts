export const USER_MESSAGE_CHANNELS = [
  "widget",
  "email_channel",
  "whatsapp_channel",
  "telegram_channel",
  "slack_channel",
  "discord_channel",
] as const;

export const USER_MESSAGE_SOURCES = [
  ...USER_MESSAGE_CHANNELS,
  "threads",
] as const;
