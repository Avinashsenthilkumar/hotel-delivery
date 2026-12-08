"use client";
import { io, Socket } from "socket.io-client";
import { API_URL, freshToken } from "./api";

let socket: Socket | null = null;

/**
 * One shared connection per tab. The auth callback runs on every (re)connect,
 * so refreshed access tokens are picked up without replacing the socket
 * (replacing it would orphan listeners registered by pages).
 * closeSocket() is called on login/logout to start a new identity.
 */
export async function getSocket(): Promise<Socket | null> {
  const token = await freshToken();
  if (!token) return null;
  if (socket) return socket;
  socket = io(API_URL, {
    auth: async (cb) => cb({ token: (await freshToken()) ?? "" }),
    transports: ["websocket", "polling"],
    reconnectionDelayMax: 5000,
  });
  return socket;
}

export function closeSocket() {
  socket?.disconnect();
  socket = null;
}
