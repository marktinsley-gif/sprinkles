# Sprinkles: A Game of Doughnuts and Minor Disasters
Play at https://marktinsley-gif.github.io/sprinkles/ on your own or with friends.

Plain HTML, CSS and JavaScript, no build step. Run: `python3 -m http.server 8124` here, then open http://localhost:8124
- js/rules.js: every price, wage, pay number and switch. Change the game here.
- js/customers.js: names, jokes, orders. js/engine.js: the rules. js/bots.js: computer shops (from /doughnut-sim).
- js/app.js, evening.js, guide.js (How to play), stats.js (the last page's numbers and awards), poster.js (the picture to share), bag.js (a look in your bag), art.js, sound.js: the screens.
- tools/sim.mjs 60 3 (averages, computer shops only), tools/fuzz.mjs 60 (random player, checks the rules hold).
- img/: made from /art-styles. Pictures are cropped above the text panel, so all words and numbers come from js/.

- js/authority.js runs the real game and sends each seat its own view. js/session.js: solo, hosting or joined. js/online.js: tables over PeerJS, one device hosts. Raise PROTOCOL there when rules or messages change, and list every new action in cleanAction.
- Local online test: `npx peerjs --port 9123 --host 127.0.0.1`, then ?peerserver=localhost:9123 (add &beat=250 to hurry the heartbeat).
- tools/online-test.cjs: a host and two friends in real browsers, with reloads and a drop-out.
- join/index.html: where table invitations point, so that they get their own preview picture (img/invite.jpg). It passes everyone on to the game.
- js/count.js: counts games started and finished at GoatCounter, with nothing about who played.
- js/pictures.js: fetches card pictures before they are needed, and tries again if one fails.
- js/tour.js: the tips in a first game. Each shows once, the first time it matters.
- tools/servable.mjs: checks that every customer who can be served is offered.
