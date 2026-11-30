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

- The real campus from OpenStreetMap: every building footprint and height, roads, footpaths, parking lots full of cars,
  fields, the Reflection Pools, Love Jack, Temoc, the Plinth, Northside and the surrounding Richardson streets.
- Textured, lit buildings (brick, concrete, panel and glass that reflects the sky), leafy instanced trees, soft clouds,
  shadows, and a sky that follows live Dallas time with lit windows and street lamps at night.
- Five ways to get around: walk, bike, scooter, skateboard or fly a drone, with a speed readout and +/−.
- 134 places to discover. Walk up to a building or landmark to collect it; the map tracks what you've found.
- A full-screen map you can pan and zoom, with search, Landmarks / Not visited filters, distances, and "Go here".
- What's new on campus: Comets LANding (esports), the Student Success Center / Student Union, JSOM 3, the Performance
  Hall under a crane, and the DART Silver Line with a train that stops at UT Dallas Station (`OVERRIDES` in
  `tools/build_campus.py`).
- Comet Dash (a five-landmark speedrun), tag against campus bots, chat, multiplayer over the bundled relay, and touch
  controls on phones.

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| W A S D | Move | M | Map, search and teleport |
| Mouse | Look | 1 – 5 | Walk, bike, scooter, skateboard, fly |
| Shift | Sprint | + / − | Faster or slower |
| Space | Jump · climb when flying | Q | Descend when flying |
| E | Hop on / off your last ride | H | Comet Dash |
| V | First / third person | T | Challenge to tag |
| Enter | Chat | Esc | Settings |

![The Mall](screenshots/mall.png)
![Flying over campus](screenshots/fly.png)
![Search and teleport](screenshots/map.png)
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

- `src/textures.js` draws every texture (facades, ground, leaves, bark, clouds) on canvases at load, so there are no image files.
- `src/world.js` turns that into meshes, colliders, the walking graph and the 2D map. `src/sky.js` is time of day.
- `src/entities.js` is the player, the crowd and remote players. `src/main.js` is the loop, HUD and mini-games.
- `server.mjs` serves the files and relays multiplayer. `vendor/` is three.js r170 (MIT).

Footprints, positions and heights are real; walls, roofs and landmark sculptures are stylised stand-ins.

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
A fan project. Not affiliated with or endorsed by The University of Texas at Dallas.
