import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import { ClientToServerEvents, ServerToClientEvents, SocketData } from "./events";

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

const online = new Map<string, string>();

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

  socket.on("disconnect", () => {
    console.log("Parti :", pseudo);
    online.delete(pseudo);
  });
});
