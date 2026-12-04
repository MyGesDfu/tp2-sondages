import express from "express";
import cors from "cors";
import { Server } from "socket.io";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.send("Serveur de sondages en ligne");
});

const PORT = Number(process.env.PORT) || 4000;
const server = app.listen(PORT, () => console.log(`http://localhost:${PORT}`));

const io = new Server(server, {
  cors: { origin: "*" },
});

io.on("connection", (socket) => {
  console.log("Connecté :", socket.id);
  socket.on("disconnect", () => {
    console.log("Parti :", socket.id);
  });
});
