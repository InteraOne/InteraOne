import { Channel, ChannelPromptConfig } from "../types";
import { widgetConfig } from "./widget";
import { emailConfig } from "./email";
import { chatMessengerConfig } from "../visitor-info/chatMessenger";

const channelConfigs: Record<Channel, ChannelPromptConfig> = {
    widget: widgetConfig,
    email: emailConfig,
    whatsapp: chatMessengerConfig,
    telegram: chatMessengerConfig,
    threads: {
        style: `Write concise, helpful replies in plain text. Use short paragraphs or bullets.
Call escalate_to_human when the customer asks for the team or available information cannot resolve the issue.`,
        idVerification: `The customer is already signed in to the portal according to runtime identity.
Do not infer authorization for unrelated resources.`,
        getVisitorInfoInstructions: () => "",
    },
};

/** Widget is the default: it's the richest/most common surface and a safe fallback when `channel` is omitted. */
export function getChannelConfig(channel?: Channel): ChannelPromptConfig {
    return (channel && channelConfigs[channel]) || widgetConfig;
}
