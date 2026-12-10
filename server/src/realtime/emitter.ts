import type { Server as SocketIOServer } from "socket.io";

let ioInstance: SocketIOServer | null = null;

export function registerSocketServer(io: SocketIOServer): void {
  ioInstance = io;
}

export const realtimeEmitter = {
  toUser(userId: string, event: string, payload: unknown): void {
    ioInstance?.to(`user:${userId}`).emit(event, payload);
  },
  toConversation(conversationId: string, event: string, payload: unknown): void {
    ioInstance?.to(`conversation:${conversationId}`).emit(event, payload);
  },
  toTask(taskId: string, event: string, payload: unknown): void {
    ioInstance?.to(`task:${taskId}`).emit(event, payload);
  },
};
