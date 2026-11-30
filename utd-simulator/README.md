# UT Dallas Simulator

A walkable, stylised UT Dallas campus in the browser, inspired by [stanfordsimulator.com](https://stanfordsimulator.com/).
Stroll the Mall, wade the Reflection Pools, find Love Jack and Temoc, bike to Northside.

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
- The real campus from OpenStreetMap: every building footprint (ECSS, JSOM, ATEC, SU, McDermott Library…), the Mall and
  Reflection Pools, the Plinth, Chess Plaza, Love Jack, Temoc, residence halls, Northside, parking lots full of cars,
  fields, the surrounding Richardson streets, plus Tobor delivery robots.
- What's new since the map data: Comets LANding (esports, with its neon front), the Student Success Center / Student
  Union, the Charles and Nancy Davidson Building (JSOM 3), the Performance Hall still under a crane, and the DART Silver
  Line with a train that stops at UT Dallas Station. These live in `OVERRIDES` in `tools/build_campus.py`.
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
![Comets LANding at night](screenshots/esports-night.png)
![The Silver Line at UT Dallas Station](screenshots/silver-line.png)

## Layout

- `data/campus.json` is the real campus: building footprints and heights, roads, footpaths, parking, fields, water,
  trees, lamps and landmarks, converted from OpenStreetMap by `tools/build_campus.py`. To refresh it:

  ```bash
  curl -o map.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-96.764,32.975,-96.740,32.998"
  python3 tools/build_campus.py map.osm data/campus.json
  ```

- `src/world.js` turns that into meshes, colliders, the walking graph and the 2D map. `src/sky.js` is time of day.
- `src/entities.js` is the player, the crowd and remote players. `src/main.js` is the loop, HUD and mini-games.
- `server.mjs` serves the files and relays multiplayer. `vendor/` is three.js r170 (MIT).

Footprints, positions and heights are real; walls, roofs and landmark sculptures are stylised stand-ins.

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
A fan project. Not affiliated with or endorsed by The University of Texas at Dallas.
