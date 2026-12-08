import { io, type Socket } from "socket.io-client";
import { API_URL } from "./config";
import { freshToken } from "./api";

let socket: Socket | null = null;

/** One shared connection; the auth callback runs on every reconnect so refreshed tokens are used. */
export async function getSocket(): Promise<Socket | null> {
  const token = await freshToken();
  if (!token) return null;
  if (socket) return socket;
  socket = io(API_URL, {
    auth: (cb) => { freshToken().then((tk) => cb({ token: tk ?? "" })); },
    transports: ["websocket"],
    reconnectionDelayMax: 5000,
  });
  return socket;
}

export function closeSocket() {
  socket?.disconnect();
  socket = null;
}
