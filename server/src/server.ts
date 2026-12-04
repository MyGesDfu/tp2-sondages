import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import { Participant, Poll, Vote } from "./types";
import {
  ClientToServerEvents,
  InterServerEvents,
  PollState,
  Results,
  RoomState,
  ServerToClientEvents,
  SocketData,
} from "./events";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.send("Serveur de sondages en ligne");
});

const PORT = Number(process.env.PORT) || 4000;
const server = app.listen(PORT, () => console.log(`http://localhost:${PORT}`));

const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(server, {
  cors: { origin: "*" },
});

const ROOMS = ["Amphi", "Salle A", "Salle B"];

const participants = new Map<string, Participant>();
const online = new Map<string, { socketId: string; key: string }>();
const polls: Poll[] = [];
const votes: Vote[] = [];
let nextPollId = 1;
const deadlines = new Map<number, number>();

const admin = io.of("/admin");

function members(room: string): string[] {
  const list: string[] = [];
  for (const p of participants.values()) {
    if (p.room === room && online.has(p.pseudo)) list.push(p.pseudo);
  }
  return list;
}

function lastPoll(room: string): Poll | undefined {
  const list = polls.filter((p) => p.room === room);
  return list[list.length - 1];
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
  const end = deadlines.get(poll.id);
  const remaining = poll.open && end ? Math.max(0, Math.round((end - Date.now()) / 1000)) : null;
  return { poll, results, remaining };
}

function pollFor(pseudo: string, room: string): PollState | null {
  const state = pollState(lastPoll(room));
  if (!state) return null;
  const vote = votes.find((v) => v.pollId === state.poll.id && v.pseudo === pseudo);
  if (vote) state.myVote = vote.choice;
  return state;
}

function sendAdmin() {
  const rooms: RoomState[] = ROOMS.map((room) => {
    const poll = lastPoll(room);
    return {
      room,
      members: members(room),
      voters: poll ? votes.filter((v) => v.pollId === poll.id).length : 0,
      poll: pollState(poll),
    };
  });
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

function closePoll(poll: Poll) {
  poll.open = false;
  deadlines.delete(poll.id);
  sendPoll(poll.room);
}

io.use((socket, next) => {
  const pseudo = String(socket.handshake.auth.pseudo || "").trim();

  if (pseudo === "") {
    return next(new Error("Le pseudo est obligatoire"));
  }
  if (pseudo.length > 20) {
    return next(new Error("Le pseudo ne doit pas dépasser 20 caractères"));
  }
  const key = String(socket.handshake.auth.key || "");
  const old = online.get(pseudo);
  if (old && old.key !== key) {
    return next(new Error("Ce pseudo est déjà pris"));
  }
  if (old) {
    const oldSocket = io.sockets.sockets.get(old.socketId);
    if (oldSocket) oldSocket.disconnect(true);
  }

  socket.data.pseudo = pseudo;
  socket.data.key = key;
  next();
});

io.on("connection", (socket) => {
  const { pseudo, key } = socket.data;
  console.log("Connecté :", pseudo);
  online.set(pseudo, { socketId: socket.id, key });

  const participant: Participant = participants.get(pseudo) || { pseudo, room: null };
  participants.set(pseudo, participant);

  function leaveRoom() {
    const oldRoom = participant.room;
    if (!oldRoom) return;
    socket.leave(oldRoom);
    participant.room = null;
    sendMembers(oldRoom);
  }

  socket.emit("rooms", ROOMS);
  socket.emit("room:current", participant.room);
  if (participant.room) {
    socket.join(participant.room);
    sendMembers(participant.room);
    socket.emit("poll", pollFor(pseudo, participant.room));
  }

  socket.on("room:join", (room, ack) => {
    if (!ROOMS.includes(room)) {
      return ack({ ok: false, error: "Salle inconnue" });
    }
    if (participant.room === room) {
      return ack({ ok: false, error: "Vous êtes déjà dans cette salle" });
    }
    leaveRoom();
    participant.room = room;
    socket.join(room);
    socket.emit("room:current", room);
    socket.emit("poll", pollFor(pseudo, room));
    sendMembers(room);
    ack({ ok: true });
  });

  socket.on("room:leave", () => {
    leaveRoom();
    socket.emit("room:current", null);
    socket.emit("poll", null);
  });

  socket.on("vote", ({ pollId, choice }, ack) => {
    const poll = polls.find((p) => p.id === pollId);
    if (!poll) {
      return ack({ ok: false, error: "Sondage inconnu" });
    }
    if (!poll.open) {
      return ack({ ok: false, error: "Le sondage est clos" });
    }
    if (participant.room !== poll.room) {
      return ack({ ok: false, error: "Vous n'êtes pas dans la salle de ce sondage" });
    }
    if (!poll.choices.includes(choice)) {
      return ack({ ok: false, error: "Choix inconnu" });
    }
    if (votes.some((v) => v.pollId === poll.id && v.pseudo === pseudo)) {
      return ack({ ok: false, error: "Vous avez déjà voté" });
    }

    votes.push({ pollId: poll.id, pseudo, choice });
    ack({ ok: true });
    const state = pollState(poll);
    if (state) io.to(poll.room).emit("results", { pollId: poll.id, results: state.results });
    sendAdmin();
  });

  socket.on("disconnect", () => {
    console.log("Parti :", pseudo);
    const entry = online.get(pseudo);
    if (!entry || entry.socketId !== socket.id) return;
    online.delete(pseudo);
    if (participant.room) sendMembers(participant.room);
  });
});

admin.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) {
    return next(new Error("Token animateur invalide"));
  }
  next();
});

admin.on("connection", (socket) => {
  console.log("Animateur connecté");
  sendAdmin();

  socket.on("poll:open", ({ room, question, choices, duration }, ack) => {
    const text = question.trim();
    const list = choices.map((c) => c.trim()).filter((c) => c !== "");

    if (!ROOMS.includes(room)) {
      return ack({ ok: false, error: "Salle inconnue" });
    }
    if (text === "") {
      return ack({ ok: false, error: "La question est obligatoire" });
    }
    if (list.length < 2 || list.length > 4) {
      return ack({ ok: false, error: "Il faut entre 2 et 4 choix" });
    }
    if (list.some((c, i) => list.indexOf(c) !== i)) {
      return ack({ ok: false, error: "Les choix doivent être différents" });
    }
    if (openPoll(room)) {
      return ack({ ok: false, error: "Un sondage est déjà ouvert dans cette salle" });
    }

    if (duration !== undefined && duration <= 0) {
      return ack({ ok: false, error: "La durée doit être un nombre de secondes positif" });
    }

    const poll: Poll = { id: nextPollId++, room, question: text, choices: list, open: true };
    polls.push(poll);
    if (duration) {
      deadlines.set(poll.id, Date.now() + duration * 1000);
      setTimeout(() => {
        if (poll.open) closePoll(poll);
      }, duration * 1000);
    }
    sendPoll(room);
    ack({ ok: true });
  });

  socket.on("message:send", ({ pseudo, text }, ack) => {
    const target = online.get(pseudo);
    const p = participants.get(pseudo);
    if (!target || !p || !p.room) {
      return ack({ ok: false, error: "Ce participant n'est présent dans aucune salle" });
    }
    if (text.trim() === "") {
      return ack({ ok: false, error: "Le message est vide" });
    }
    io.to(target.socketId).emit("message", { text: text.trim() });
    ack({ ok: true });
  });

  socket.on("poll:close", (room, ack) => {
    const poll = openPoll(room);
    if (!poll) {
      return ack({ ok: false, error: "Aucun sondage ouvert dans cette salle" });
    }
    closePoll(poll);
    ack({ ok: true });
  });
});
