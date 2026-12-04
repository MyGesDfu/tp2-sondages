import express from "express";
import cors from "cors";
import { Server, Socket } from "socket.io";
import { Participant } from "./types";
import { ClientToServerEvents, ServerToClientEvents, SocketData } from "./events";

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

function members(room: string): string[] {
  return [...participants.values()]
    .filter((p) => p.room === room && online.has(p.pseudo))
    .map((p) => p.pseudo);
}

function sendMembers(room: string) {
  io.to(room).emit("room:members", members(room));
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
    sendMembers(room);
    ack({ ok: true });
  });

  socket.on("room:leave", () => {
    leaveRoom(socket, me);
    socket.emit("room:current", null);
  });

  socket.on("disconnect", () => {
    console.log("Parti :", pseudo);
    online.delete(pseudo);
    if (me.room) sendMembers(me.room);
  });
});
