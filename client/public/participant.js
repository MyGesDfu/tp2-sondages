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
const key = Math.random().toString(36).slice(2);
let current = null;
let myVote = null;
let voteMsg = "";
let deadline = null;

loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  loginError.textContent = "";
  const pseudo = document.querySelector("#pseudo").value.trim();

  socket = io(SERVER_URL, { auth: { pseudo, key } });

  socket.on("connect", () => {
    loginSection.hidden = true;
    appSection.hidden = false;
    document.querySelector("#me").textContent = pseudo;
    status.textContent = "en ligne";
  });

  socket.on("connect_error", (err) => {
    if (socket.active) {
      status.textContent = "reconnexion...";
      return;
    }
    loginError.textContent = err.message;
    loginSection.hidden = false;
    appSection.hidden = true;
  });

  socket.on("disconnect", () => {
    status.textContent = "connexion perdue, reconnexion...";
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
    membersList.innerHTML = members.map((m) => `<li>${escapeHtml(m)}</li>`).join("");
  });

  socket.on("poll", (state) => {
    if (!state || !current || state.poll.id !== current.poll.id) {
      myVote = null;
      voteMsg = "";
    }
    current = state;
    deadline = state && state.remaining !== null ? Date.now() + state.remaining * 1000 : null;
    if (state && state.myVote) myVote = state.myVote;
    renderPoll();
  });

  socket.on("message", ({ text }) => {
    document.querySelector("#message").textContent = `Message de l'animateur : ${text}`;
  });

  socket.on("results", ({ pollId, results }) => {
    if (!current || current.poll.id !== pollId) return;
    current.results = results;
    renderPoll();
  });
});

function renderPoll() {
  if (!current) {
    pollDiv.innerHTML = "<p>Aucun sondage pour le moment.</p>";
    return;
  }
  const { poll, results } = current;
  pollDiv.innerHTML =
    `<p><strong>${escapeHtml(poll.question)}</strong> ${poll.open ? "" : "(clos, résultats finaux)"} <span id="timer"></span></p>` +
    "<ul>" + poll.choices.map((c) => `<li>${escapeHtml(c)} : ${results[c]}${c === myVote ? " (votre vote)" : ""}</li>`).join("") + "</ul>";

  if (poll.open) {
    for (const choice of poll.choices) {
      const btn = document.createElement("button");
      btn.textContent = choice;
      btn.onclick = () => vote(poll.id, choice);
      pollDiv.append(btn, " ");
    }
  }
  const p = document.createElement("p");
  p.textContent = voteMsg;
  pollDiv.append(p);
  showTimer();
}

function showTimer() {
  const timer = document.querySelector("#timer");
  if (!timer) return;
  if (!deadline || !current.poll.open) {
    timer.textContent = "";
    return;
  }
  const seconds = Math.max(0, Math.round((deadline - Date.now()) / 1000));
  timer.textContent = `- ${seconds} s restantes`;
}

setInterval(showTimer, 1000);

function vote(pollId, choice) {
  socket.emit("vote", { pollId, choice }, (reply) => {
    if (reply.ok) {
      myVote = choice;
      voteMsg = "Vote accepté";
    } else {
      voteMsg = reply.error;
    }
    renderPoll();
  });
}

leaveBtn.addEventListener("click", () => {
  socket.emit("room:leave");
});
