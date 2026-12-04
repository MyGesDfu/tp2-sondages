const loginSection = document.querySelector("#login");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const appSection = document.querySelector("#app");
const status = document.querySelector("#status");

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
});
