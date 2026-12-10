import type { Server as HttpServer } from "node:http";
import { and, eq, or } from "drizzle-orm";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { env } from "../config/env";
import { db } from "../db";
import { conversations } from "../db/schema";
import { logger, persistErrorLog } from "../lib/logger";
import { verifyAccessToken } from "../middleware/authenticate";
import { registerSocketServer } from "./emitter";

interface AuthenticatedSocket extends Socket {
  data: {
    userId: string;
    email: string;
  };
}

function guardSocketHandler(
  socket: AuthenticatedSocket,
  event: string,
  handler: (...args: unknown[]) => Promise<void> | void,
) {
  return async (...args: unknown[]) => {
    try {
      await handler(...args);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Socket event failed";
      logger.error({ err, event, userId: socket.data.userId, socketId: socket.id }, "Socket handler error");
      void persistErrorLog({
        userId: socket.data.userId,
        level: "error",
        source: "socket",
        errorCode: "SOCKET_HANDLER_ERROR",
        message: `${event}: ${msg}`,
        stackTrace: err instanceof Error ? err.stack : undefined,
      });
      socket.emit("error", { code: "SOCKET_ERROR", message: msg, event });
    }
  };
}

export function attachSocketIO(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGINS,
      credentials: false,
    },
    transports: ["websocket", "polling"],
  });

  io.use((socket, next) => {
    try {
      const rawToken =
        (socket.handshake.auth?.token as string | undefined) ||
        socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, "");

      if (!rawToken) {
        return next(new Error("Authentication token required"));
      }

      const decoded = verifyAccessToken(rawToken);
      (socket as AuthenticatedSocket).data = {
        userId: decoded.sub,
        email: decoded.email,
      };
      next();
    } catch (err) {
      logger.warn({ err, socketId: socket.id }, "Rejected unauthenticated Socket.IO handshake");
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (rawSocket) => {
    const socket = rawSocket as AuthenticatedSocket;
    const { userId } = socket.data;
    void socket.join(`user:${userId}`);
    logger.debug({ userId, socketId: socket.id }, "Socket connected");

    socket.on(
      "conversation:join",
      guardSocketHandler(socket, "conversation:join", async (conversationId) => {
        if (typeof conversationId !== "string") return;
        const [conv] = await db
          .select({ id: conversations.id })
          .from(conversations)
          .where(
            and(
              eq(conversations.id, conversationId),
              or(eq(conversations.posterId, userId), eq(conversations.workerId, userId)),
            ),
          )
          .limit(1);

        if (!conv) {
          socket.emit("error", { code: "FORBIDDEN", message: "Not a participant of this conversation" });
          return;
        }
        await socket.join(`conversation:${conversationId}`);
      }),
    );

    socket.on(
      "conversation:leave",
      guardSocketHandler(socket, "conversation:leave", async (conversationId) => {
        if (typeof conversationId === "string") {
          await socket.leave(`conversation:${conversationId}`);
        }
      }),
    );

    socket.on(
      "task:join",
      guardSocketHandler(socket, "task:join", async (taskId) => {
        if (typeof taskId === "string") {
          await socket.join(`task:${taskId}`);
        }
      }),
    );

    socket.on(
      "typing:start",
      guardSocketHandler(socket, "typing:start", (conversationId) => {
        if (typeof conversationId === "string") {
          socket.to(`conversation:${conversationId}`).emit("typing:start", { conversationId, userId });
        }
      }),
    );

    socket.on(
      "typing:stop",
      guardSocketHandler(socket, "typing:stop", (conversationId) => {
        if (typeof conversationId === "string") {
          socket.to(`conversation:${conversationId}`).emit("typing:stop", { conversationId, userId });
        }
      }),
    );

    socket.on("disconnect", (reason) => {
      logger.debug({ userId, socketId: socket.id, reason }, "Socket disconnected");
    });
  });

  registerSocketServer(io);
  return io;
}
