import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import {
  redisClient,
  redisPublisher,
  redisSubscriber,
} from "@shared/infra/redis";
import logger from "@shared/core/logger";
import config from "@shared/infra/config";
import { authMiddleware } from "./middleware/auth";
import { subscriptionMiddleware } from "./middleware/subscription";
import { registerConnectionHandlers } from "./handlers";
import { socketService } from "./services/socket.service";
import { updateUserStatus } from "./utils/status";

export class SocketManager {
  private io: Server;

  constructor(server: HttpServer) {
    const allowedOrigins = config.cors?.allowedOrigins || [];
    this.io = new Server(server, {
      cors: {
        origin: allowedOrigins.length > 0 ? allowedOrigins : true,
        methods: ["GET", "POST"],
        credentials: true,
      },
      transports: ["websocket", "polling"],
    });

    this.setupMiddleware();
    this.setupEventHandlers();
    this.setupThreadsNamespace();

    // Initialize the broadcasting socketService instance
    socketService.init(this.io);
  }

  private setupThreadsNamespace(): void {
    const threadsNs = this.io.of("/threads");
    threadsNs.on("connection", (socket) => {
      socket.on("join_thread", (payload: { threadId?: unknown }) => {
        if (
          typeof payload?.threadId === "string" &&
          /^[a-f\d]{24}$/i.test(payload.threadId)
        ) {
          void socket.join(`thread:${payload.threadId}`);
        }
      });

      socket.on("leave_thread", (payload: { threadId?: unknown }) => {
        if (
          typeof payload?.threadId === "string" &&
          /^[a-f\d]{24}$/i.test(payload.threadId)
        ) {
          void socket.leave(`thread:${payload.threadId}`);
        }
      });
    });
  }

  public get ioInstance() {
    return this.io;
  }

  public async attachRedisAdapter(): Promise<void> {
    try {
      const adapter = createAdapter(redisPublisher, redisSubscriber);
      this.io.adapter(adapter);
      logger.info("Socket.IO Redis adapter configured");
    } catch (error) {
      logger.error("Failed to setup Redis adapter:", error);
    }
  }

  private setupMiddleware(): void {
    this.io.use(authMiddleware);
    this.io.use(subscriptionMiddleware);
  }

  private setupEventHandlers(): void {
    const MAX_TIMEOUT_MS = 2_147_483_647;

    this.io.on("connection", (socket) => {
      const { userId, orgId, isWidget, sessionExpiresAt } = socket.data.user;
      if (
        typeof sessionExpiresAt === "number" &&
        Date.now() >= sessionExpiresAt
      ) {
        socket.emit("session_expired");
        socket.disconnect(true);
        return;
      }

      logger.info(
        `${isWidget ? "Widget" : "User"} connected: ${userId} (org: ${orgId})`,
      );

      let expiryTimer: ReturnType<typeof setTimeout> | null = null;
      const scheduleExpiryDisconnect = () => {
        if (typeof sessionExpiresAt !== "number") return;
        const remainingMs = sessionExpiresAt - Date.now();
        if (remainingMs <= 0) {
          logger.info(
            `Disconnecting expired ${isWidget ? "widget" : "user"} socket: ${userId}`,
          );
          socket.emit("session_expired");
          socket.disconnect(true);
          return;
        }
        expiryTimer = setTimeout(
          scheduleExpiryDisconnect,
          Math.min(remainingMs, MAX_TIMEOUT_MS),
        );
      };
      scheduleExpiryDisconnect();

      // Store connection in Redis (org-scoped key)
      const userSocketKey = `org:${orgId}:socket:user:${userId}`;
      redisClient
        .set(userSocketKey, socket.id, { EX: 86400 })
        .catch(() => {});

      // Join rooms
      if (!isWidget) socket.join(`org:${orgId}`);
      socket.join(`user:${userId}`);

      // Register connection message/room handlers (each protected handler authorizes independently)
      registerConnectionHandlers({ socket, io: this.io });

      // Handle custom user connection updates
      if (!isWidget) {
        updateUserStatus(userId, "online");
      }

      socket.on("disconnect", () => {
        if (expiryTimer) {
          clearTimeout(expiryTimer);
          expiryTimer = null;
        }
        logger.info(`${isWidget ? "Widget" : "User"} disconnected: ${userId}`);
        redisClient
          .get(userSocketKey)
          .then((activeSocketId) => {
            if (activeSocketId === socket.id) {
              return redisClient.del(userSocketKey);
            }
          })
          .catch(() => {});
        if (!isWidget) {
          updateUserStatus(userId, "offline");
        }
      });

      socket.on("update_status", async (status: string) => {
        if (!isWidget) {
          await updateUserStatus(userId, status);
          this.io.to(`org:${orgId}`).emit("user_status_update", {
            userId,
            status,
            timestamp: new Date(),
          });
        }
      });
    });
  }
}

export default SocketManager;
