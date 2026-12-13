import type { Server, Socket } from "socket.io";
import { handleWidgetMessage } from "./widget.handler";
import { handleAgentMessage } from "./agent.handler";
import { registerRoomHandlers } from "./common";

export function registerConnectionHandlers({ socket, io }: { socket: Socket; io: Server }) {
  // Register shared room handlers
  registerRoomHandlers(socket);

  if (socket.data.user.isWidget) {
    handleWidgetMessage({ socket, io });
  } else {
    handleAgentMessage({ socket, io });
  }
}