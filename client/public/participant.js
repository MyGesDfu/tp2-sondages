const loginSection = document.querySelector("#login");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const appSection = document.querySelector("#app");
const status = document.querySelector("#status");
const roomsDiv = document.querySelector("#rooms");
const currentRoom = document.querySelector("#current-room");
const leaveBtn = document.querySelector("#leave");
const roomError = document.querySelector("#room-error");
const roomSection = document.querySelector("#room");
const membersList = document.querySelector("#members");
const pollDiv = document.querySelector("#poll");

let socket = null;

loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  loginError.textContent = "";
  const pseudo = document.querySelector("#pseudo").value.trim();

  socket = io(SERVER_URL, { auth: { pseudo } });

  socket.on("connect", () => {
    loginSection.hidden = true;
    appSection.hidden = false;
    document.querySelector("#me").textContent = pseudo;
    status.textContent = "en ligne";
  });

  socket.on("connect_error", (err) => {
    if (socket.active) {
      status.textContent = "reconnexion…";
      return;
    }
    loginError.textContent = err.message;
    loginSection.hidden = false;
    appSection.hidden = true;
  });

  socket.on("disconnect", () => {
    status.textContent = "connexion perdue, reconnexion…";
  });

  socket.on("rooms", (rooms) => {
    roomsDiv.innerHTML = "";
    for (const room of rooms) {
      const btn = document.createElement("button");
      btn.textContent = room;
      btn.onclick = () => {
        roomError.textContent = "";
        socket.emit("room:join", room, (reply) => {
          if (!reply.ok) roomError.textContent = reply.error;
        });
      };
      roomsDiv.append(btn, " ");
    }
  });

  socket.on("room:current", (room) => {
    currentRoom.textContent = room || "aucune";
    leaveBtn.hidden = !room;
    roomSection.hidden = !room;
  });

  socket.on("room:members", (members) => {
    membersList.innerHTML = members.map((m) => `<li>${m}</li>`).join("");
  });

  socket.on("poll", (state) => {
    renderPoll(state);
  });
});

function renderPoll(state) {
  if (!state) {
    pollDiv.innerHTML = "<p>Aucun sondage pour le moment.</p>";
    return;
  }
  const { poll, results } = state;
  pollDiv.innerHTML =
    `<p><strong>${poll.question}</strong> ${poll.open ? "" : "(clos, résultats finaux)"}</p>` +
    "<ul>" + poll.choices.map((c) => `<li>${c} : ${results[c]}</li>`).join("") + "</ul>";
}

leaveBtn.addEventListener("click", () => {
  socket.emit("room:leave");
});
