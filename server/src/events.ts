export type Ack = { ok: boolean; error?: string };

export interface ClientToServerEvents {
  "room:join": (room: string, ack: (reply: Ack) => void) => void;
  "room:leave": () => void;
}

export interface ServerToClientEvents {
  rooms: (rooms: string[]) => void;
  "room:current": (room: string | null) => void;
  "room:members": (members: string[]) => void;
}

export interface SocketData {
  pseudo: string;
}
