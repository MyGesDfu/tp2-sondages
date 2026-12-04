const express = require("express");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.static(path.join(__dirname, "public")));
app.use("/lib", express.static(path.join(__dirname, "node_modules/socket.io-client/dist")));

app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
