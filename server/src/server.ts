import express from "express";
import cors from "cors";
import { Server, Socket } from "socket.io";
import { Participant, Poll, Vote } from "./types";
import {
  ClientToServerEvents,
  PollState,
  Results,
  RoomState,
  ServerToClientEvents,
  SocketData,
} from "./events";

type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.send("Serveur de sondages en ligne");
});

const PORT = Number(process.env.PORT) || 4000;
const server = app.listen(PORT, () => console.log(`http://localhost:${PORT}`));

const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(server, {
  cors: { origin: "*" },
});

const ROOMS = ["Amphi", "Salle A", "Salle B"];

const participants = new Map<string, Participant>();
const online = new Map<string, string>();
const polls: Poll[] = [];
const votes: Vote[] = [];
let nextPollId = 1;

const admin = io.of("/admin");

function members(room: string): string[] {
  return [...participants.values()]
    .filter((p) => p.room === room && online.has(p.pseudo))
    .map((p) => p.pseudo);
}

function lastPoll(room: string): Poll | undefined {
  return polls.filter((p) => p.room === room).at(-1);
}

function openPoll(room: string): Poll | undefined {
  return polls.find((p) => p.room === room && p.open);
}

function pollState(poll: Poll | undefined): PollState | null {
  if (!poll) return null;
  const results: Results = {};
  for (const choice of poll.choices) {
    results[choice] = votes.filter((v) => v.pollId === poll.id && v.choice === choice).length;
  }
  return { poll, results };
}

function sendAdmin() {
  const rooms: RoomState[] = ROOMS.map((room) => ({
    room,
    members: members(room),
    poll: pollState(lastPoll(room)),
  }));
  admin.emit("admin:rooms", rooms);
}

function sendMembers(room: string) {
  io.to(room).emit("room:members", members(room));
  sendAdmin();
}

function sendPoll(room: string) {
  io.to(room).emit("poll", pollState(lastPoll(room)));
  sendAdmin();
}

function leaveRoom(socket: AppSocket, participant: Participant) {
  const oldRoom = participant.room;
  if (!oldRoom) return;
  socket.leave(oldRoom);
  participant.room = null;
  sendMembers(oldRoom);
}

io.use((socket, next) => {
  const auth: Record<string, unknown> = socket.handshake.auth;
  const pseudo = typeof auth.pseudo === "string" ? auth.pseudo.trim() : "";

  if (pseudo === "") {
    return next(new Error("Le pseudo est obligatoire"));
  }
  if (pseudo.length > 20) {
    return next(new Error("Le pseudo ne doit pas dépasser 20 caractères"));
  }
  if (online.has(pseudo)) {
    return next(new Error("Ce pseudo est déjà pris"));
  }

  socket.data.pseudo = pseudo;
  next();
});

io.on("connection", (socket) => {
  const { pseudo } = socket.data;
  console.log("Connecté :", pseudo);
  online.set(pseudo, socket.id);

  let participant = participants.get(pseudo);
  if (!participant) {
    participant = { pseudo, room: null };
    participants.set(pseudo, participant);
  }
  const me = participant;

  socket.emit("rooms", ROOMS);
  socket.emit("room:current", me.room);
  if (me.room) {
    socket.join(me.room);
    sendMembers(me.room);
    socket.emit("poll", pollState(lastPoll(me.room)));
  }

  socket.on("room:join", (room, ack) => {
    if (!ROOMS.includes(room)) {
      return ack({ ok: false, error: "Salle inconnue" });
    }
    if (me.room === room) {
      return ack({ ok: false, error: "Vous êtes déjà dans cette salle" });
    }
    leaveRoom(socket, me);
    me.room = room;
    socket.join(room);
    socket.emit("room:current", room);
    socket.emit("poll", pollState(lastPoll(room)));
    sendMembers(room);
    ack({ ok: true });
  });

  socket.on("room:leave", () => {
    leaveRoom(socket, me);
    socket.emit("room:current", null);
    socket.emit("poll", null);
  });

  socket.on("disconnect", () => {
    console.log("Parti :", pseudo);
    online.delete(pseudo);
    if (me.room) sendMembers(me.room);
  });
});

admin.use((socket, next) => {
  const auth: Record<string, unknown> = socket.handshake.auth;
  if (!process.env.ADMIN_TOKEN || auth.token !== process.env.ADMIN_TOKEN) {
    return next(new Error("Token animateur invalide"));
  }
  next();
});

admin.on("connection", (socket) => {
  console.log("Animateur connecté");
  sendAdmin();

  socket.on("poll:open", ({ room, question, choices }, ack) => {
    const text = typeof question === "string" ? question.trim() : "";
    const list = Array.isArray(choices) ? choices.map((c) => String(c).trim()).filter((c) => c !== "") : [];

    if (!ROOMS.includes(room)) {
      return ack({ ok: false, error: "Salle inconnue" });
    }
    if (text === "") {
      return ack({ ok: false, error: "La question est obligatoire" });
    }
    if (list.length < 2 || list.length > 4) {
      return ack({ ok: false, error: "Il faut entre 2 et 4 choix" });
    }
    if (new Set(list).size !== list.length) {
      return ack({ ok: false, error: "Les choix doivent être différents" });
    }
    if (openPoll(room)) {
      return ack({ ok: false, error: "Un sondage est déjà ouvert dans cette salle" });
    }

    polls.push({ id: nextPollId++, room, question: text, choices: list, open: true });
    sendPoll(room);
    ack({ ok: true });
  });

  socket.on("poll:close", (room, ack) => {
    const poll = openPoll(room);
    if (!poll) {
      return ack({ ok: false, error: "Aucun sondage ouvert dans cette salle" });
    }
    poll.open = false;
    sendPoll(room);
    ack({ ok: true });
  });
});
