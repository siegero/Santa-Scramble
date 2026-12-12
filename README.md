# Santa Scramble

A retro pixel-art arcade platformer. Help Santa collect every gift on the level while dodging reindeer and snowmen. Climb ladders, jump over enemies and clear level after level. Every level is randomly generated.

Built with React, TypeScript, Three.js and Vite.

## Playing

| Action | Keys |
|---|---|
| Run | Left / Right arrows, or A / D |
| Jump | Space, Up arrow or W |
| Climb ladders | Up / Down arrows, or W / S |

- Collect all the gifts on a level (100 points each) to move on to the next level (1000 bonus points).
- Touching a reindeer or snowman costs a life. You have 3 lives.
- You can jump over enemies. If you land behind one, it takes a moment to turn round, so keep running.

## Running locally

**Prerequisites:** Node.js

```bash
npm install
npm run dev
```

Then open http://localhost:3000/.

To build for production, run `npm run build`. The output goes in `dist/`, and `npm run preview` serves it.

To publish the game on a website with nginx, see [docs/hosting.md](docs/hosting.md).

## Performance readout

Add `?debug` to the address (for example http://localhost:3000/?debug) to show frames per second, draw calls, scene objects and loaded textures in the bottom-left corner. It works in every build and stays hidden without the parameter.

## Tuning

Gameplay values are in `constants.ts`, including:

| Setting | What it does |
|---|---|
| `GAME_SPEED` | Overall game speed (1 = normal) |
| `ENEMY_HITBOX_HEIGHT` | How much of an enemy's height is deadly, measured from its feet |
| `ENEMY_LADDER_DROP_CHANCE` | Chance an enemy drops down a ladder hole instead of walking across it |
| `ENEMY_TURN_DELAY` | Seconds an enemy keeps going before turning round when Santa gets behind it |

## Project structure

| Path | Contents |
|---|---|
| `App.tsx` | The page: HUD (lives, level, score), loading screen and game over screen |
| `components/GameCanvas.tsx` | Connects the React app to the game engine |
| `game/GameEngine.ts` | Game loop, physics, enemies, level setup and rendering |
| `game/LevelGenerator.ts` | Random level layouts, checked so every spot is reachable |
| `game/InputManager.ts` | Keyboard input |
| `utils/*Sprites.ts` | Pixel-art characters (Santa, snowman, reindeer) and generators for trees, gifts, ladders and floors |
| `utils/pixelArt.ts`, `utils/assetGenerator.ts` | Turn character-art sprites into textures |
