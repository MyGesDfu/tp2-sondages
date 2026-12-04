const loginSection = document.querySelector("#login");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const appSection = document.querySelector("#app");
const pollForm = document.querySelector("#poll-form");
const pollMsg = document.querySelector("#poll-msg");
const roomSelect = document.querySelector("#room");
const roomsDiv = document.querySelector("#rooms");
const roomsMsg = document.querySelector("#rooms-msg");
const messageForm = document.querySelector("#message-form");
const messageMsg = document.querySelector("#message-msg");
const targetSelect = document.querySelector("#target");

let socket = null;

function showMessage(el, reply, okText) {
  el.className = reply.ok ? "ok" : "error";
  el.textContent = reply.ok ? okText : reply.error;
}

loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  loginError.textContent = "";
  const token = document.querySelector("#token").value;

  socket = io(`${SERVER_URL}/admin`, { auth: { token } });

  socket.on("connect", () => {
    loginSection.hidden = true;
    appSection.hidden = false;
  });

  socket.on("connect_error", (err) => {
    if (socket.active) return;
    loginError.textContent = err.message;
    loginSection.hidden = false;
    appSection.hidden = true;
  });

  socket.on("admin:rooms", (rooms) => {
    if (roomSelect.options.length === 0) {
      roomSelect.innerHTML = rooms.map((r) => `<option>${r.room}</option>`).join("");
    }
    roomsDiv.innerHTML = "";
    for (const r of rooms) {
      roomsDiv.append(renderRoom(r));
    }
    const selected = targetSelect.value;
    targetSelect.innerHTML = "";
    for (const r of rooms) {
      for (const m of r.members) {
        targetSelect.innerHTML += `<option value="${escapeHtml(m)}">${escapeHtml(m)} (${r.room})</option>`;
      }
    }
    targetSelect.value = selected;
  });
});

function renderRoom(r) {
  const div = document.createElement("div");
  div.className = "card";
  let html = `<h3>${r.room}</h3>`;
  html += `<p>${r.members.length} présent(s) - ${r.voters} vote(s)</p>`;
  html += `<p>Présents : ${escapeHtml(r.members.join(", ")) || "personne"}</p>`;
  if (r.poll) {
    const { poll, results } = r.poll;
    html += `<p><strong>${escapeHtml(poll.question)}</strong> (${poll.open ? "ouvert" : "clos"})${r.poll.remaining !== null ? ` - ${r.poll.remaining} s restantes` : ""}</p>`;
    html += "<ul>" + poll.choices.map((c) => `<li>${escapeHtml(c)} : ${results[c]}</li>`).join("") + "</ul>";
  }
  div.innerHTML = html;

  if (r.poll && r.poll.poll.open) {
    const btn = document.createElement("button");
    btn.textContent = "Clore le sondage";
    btn.onclick = () => {
      socket.emit("poll:close", r.room, (reply) => showMessage(roomsMsg, reply, `Sondage clos dans ${r.room}`));
    };
    div.append(btn);
  }
  return div;
}

pollForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const choices = [];
  for (const input of document.querySelectorAll(".choice")) {
    if (input.value.trim() !== "") choices.push(input.value);
  }
  const data = {
    room: roomSelect.value,
    question: document.querySelector("#question").value,
    choices,
  };
  const duration = document.querySelector("#duration").value;
  if (duration !== "") data.duration = Number(duration);
  socket.emit("poll:open", data, (reply) => {
    showMessage(pollMsg, reply, `Sondage ouvert dans ${data.room}`);
    if (reply.ok) pollForm.reset();
  });
});

messageForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const pseudo = targetSelect.value;
  const text = document.querySelector("#text").value;
  socket.emit("message:send", { pseudo, text }, (reply) => {
    showMessage(messageMsg, reply, `Message envoyé à ${pseudo}`);
    if (reply.ok) document.querySelector("#text").value = "";
  });
});
