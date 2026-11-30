# UT Dallas Simulator

A walkable, stylised UT Dallas campus in the browser, inspired by [stanfordsimulator.com](https://stanfordsimulator.com/).
Stroll the Mall, wade the reflecting pools, climb the Plinth, bike to the Spirit Rocks.

![Title screen](screenshots/title.png)

## Run it

```bash
cd utd-simulator
npm install
npm start          # http://localhost:3000
```

Open the page in two tabs (or on two machines on the same network) and you will see each other and share campus chat.
It also works as plain static files (any static host, or `/utd-simulator/` on this site): multiplayer just switches off.

## What's in it

- Title screen with a live flyover, then **Play** or **Customize character** (name, body, top, skin, hair, clothing).
- Third-person walking, sprinting, jumping and a bike, with collision against every building, tree and step.
- About 45 buildings by name and code (ECSS, JSOM, ATC, SU, MC…), the Mall and its magnolias and pools, the Plinth,
  Trellis, Chess Plaza, Love Jack, Spirit Rocks, residence halls, Northside, parking, fields and Tobor delivery robots.
- Sky and lighting follow the real time in Dallas; windows and lamps come on at night. Override it in Settings.
- Minimap, full map with tap-to-teleport, and place names as you move.
- **Comet Dash**: a five-checkpoint speedrun with splits and a saved best time.
- **Tag**: challenge any student for two minutes; least time "it" wins.
- Campus chat, students who chatter back, and real multiplayer through the bundled WebSocket relay.
- Touch controls on phones.

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| W A S D | Move | M | Map and teleport |
| Mouse | Look | H | Comet Dash |
| Shift | Sprint | T | Challenge to tag |
| Space | Jump | G | Whoosh |
| E | Ride / park bike | Enter | Chat |
| V | Camera view | Esc | Settings |

![The Mall at noon](screenshots/mall.png)
![North campus at night](screenshots/night.png)

## Layout

- `src/data.js` holds the whole campus: buildings, roads, walkways, plazas, checkpoints. Edit it to move things.
- `src/world.js` turns that into meshes, colliders and the 2D map. `src/sky.js` is time of day.
- `src/entities.js` is the player, the crowd and remote players. `src/main.js` is the loop, HUD and mini-games.
- `server.mjs` serves the files and relays multiplayer. `vendor/` is three.js r170 (MIT).

The campus is hand-placed from memory rather than built from survey or OpenStreetMap data, so positions and
footprints are approximate.

A fan project. Not affiliated with or endorsed by The University of Texas at Dallas.
