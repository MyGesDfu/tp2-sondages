import { Poll } from "./types";

export type Ack = { ok: boolean; error?: string };

export type Results = Record<string, number>;

export type PollState = {
  poll: Poll;
  results: Results;
};

export type RoomState = {
  room: string;
  members: string[];
  poll: PollState | null;
};

export type OpenPoll = {
  room: string;
  question: string;
  choices: string[];
};

export interface ClientToServerEvents {
  "room:join": (room: string, ack: (reply: Ack) => void) => void;
  "room:leave": () => void;
  "poll:open": (data: OpenPoll, ack: (reply: Ack) => void) => void;
  "poll:close": (room: string, ack: (reply: Ack) => void) => void;
}

export interface ServerToClientEvents {
  rooms: (rooms: string[]) => void;
  "room:current": (room: string | null) => void;
  "room:members": (members: string[]) => void;
  poll: (state: PollState | null) => void;
  "admin:rooms": (rooms: RoomState[]) => void;
}

export interface SocketData {
  pseudo: string;
}
