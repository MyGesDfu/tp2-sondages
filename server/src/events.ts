import { Poll } from "./types";

export type Ack = { ok: boolean; error?: string };

export type Results = Record<string, number>;

export type PollState = {
  poll: Poll;
  results: Results;
  remaining: number | null;
  myVote?: string;
};

export type RoomState = {
  room: string;
  members: string[];
  voters: number;
  poll: PollState | null;
};

export type OpenPoll = {
  room: string;
  question: string;
  choices: string[];
  duration?: number;
};

export interface ClientToServerEvents {
  "room:join": (room: string, ack: (reply: Ack) => void) => void;
  "room:leave": () => void;
  "poll:open": (data: OpenPoll, ack: (reply: Ack) => void) => void;
  "poll:close": (room: string, ack: (reply: Ack) => void) => void;
  vote: (data: { pollId: number; choice: string }, ack: (reply: Ack) => void) => void;
  "message:send": (data: { pseudo: string; text: string }, ack: (reply: Ack) => void) => void;
}

export interface ServerToClientEvents {
  rooms: (rooms: string[]) => void;
  "room:current": (room: string | null) => void;
  "room:members": (members: string[]) => void;
  poll: (state: PollState | null) => void;
  results: (data: { pollId: number; results: Results }) => void;
  "admin:rooms": (rooms: RoomState[]) => void;
  message: (data: { text: string }) => void;
}

export interface InterServerEvents {}

export interface SocketData {
  pseudo: string;
  key: string;
}
