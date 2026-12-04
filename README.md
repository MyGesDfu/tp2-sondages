# TP 2 - Sondages en direct

Dépôt : https://github.com/MyGesDfu/tp2-sondages

## Lancer le projet

```
docker compose up --build -d
```

Page participant : http://localhost:3000
Page animateur : http://localhost:3000/admin.html
Le serveur socket.io tourne sur le port 4000.

Token animateur pour tester : `animateur123` (variable ADMIN_TOKEN, voir .env.example)

## Ce qui est fait

Toutes les exigences F1 à F10 sont faites.
Bonus faits : B1, B2, B3 et B4.

## Événements

Participants (namespace `/`), le pseudo est envoyé dans auth au moment de la connexion. S'il est refusé, le client reçoit l'erreur dans connect_error.

- `rooms` : serveur vers client, la liste des salles
- `room:join` : client vers serveur, le nom de la salle. Le serveur répond avec un ack { ok, error }
- `room:leave` : client vers serveur, pas de données
- `room:current` : serveur vers client, la salle où on est (ou null)
- `room:members` : serveur vers la salle, la liste des pseudos présents
- `poll` : serveur vers la salle (ou un seul client quand il arrive), { poll, results, remaining, myVote } ou null s'il n'y a pas de sondage
- `results` : serveur vers la salle, { pollId, results } à chaque nouveau vote
- `vote` : client vers serveur, { pollId, choice }. Ack { ok, error }
- `message` : serveur vers un seul participant, { text } envoyé par l'animateur

Animateur (namespace `/admin`), le token est envoyé dans auth.

- `admin:rooms` : serveur vers animateur, pour chaque salle { room, members, voters, poll }
- `poll:open` : animateur vers serveur, { room, question, choices, duration }. duration est en secondes et pas obligatoire. Ack { ok, error }
- `poll:close` : animateur vers serveur, le nom de la salle. Ack { ok, error }
- `message:send` : animateur vers serveur, { pseudo, text }. Ack { ok, error }

results c'est un objet avec le nombre de votes par choix, remaining c'est le temps restant en secondes (null si pas de durée).
