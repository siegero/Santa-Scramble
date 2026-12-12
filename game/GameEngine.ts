
import * as THREE from 'three';
import { InputManager } from './InputManager';
import { createTextures } from '../utils/assetGenerator';
import { 
  TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT, GRAVITY, JUMP_FORCE, 
  MOVE_SPEED, COLORS, CLIMB_SPEED, ENEMY_SPEED, GAME_SPEED,
  ENEMY_HITBOX_HEIGHT, ENEMY_LADDER_DROP_CHANCE, ENEMY_TURN_DELAY
} from '../constants';
import { EntityType, Rect } from '../types';
import { generateLevel } from './LevelGenerator';
import { SANTA_RUN_FRAMES } from '../utils/santaSprites';
import { SNOWMAN_FRAME_COUNT } from '../utils/snowmanSprites';
import { REINDEER_FRAME_COUNT } from '../utils/reindeerSprites';
import { generateTree, lightBrightness, MIN_TREE_HEIGHT, BlinkMode } from '../utils/treeSprites';
import { pixelArtTexture } from '../utils/assetGenerator';
import { generateGift } from '../utils/giftSprites';
import { generateLadder } from '../utils/ladderSprites';
import { generateFloorRow, FLOOR_PALETTE, DRIFT_ROWS, FLOOR_SPRITE_HEIGHT } from '../utils/floorSprites';

interface Entity {
  id: number;
  type: EntityType;
  mesh: THREE.Mesh;
  rect: Rect;
  velocity: { x: number; y: number };
  grounded: boolean;
  onLadder: boolean;
  direction: number; // 1 or -1
  patrolStart?: number;
  state?: 'idle' | 'chase' | 'patrol';
  animFrame: number;
  animTimer: number;
  dispose?: () => void; // Frees textures and materials owned only by this entity
  giftFrames?: [THREE.Texture, THREE.Texture]; // Gift's plain and sparkle textures
  glintPeriod?: number; // Seconds between a gift's sparkles
  currentAnim?: string; // Player animation currently playing
  turnTimer?: number; // How long an enemy has known Santa is behind it
  ladderChoice?: { hole: Rect; drop: boolean } | null; // Enemy's decision at the ladder hole it is over
}

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector2;
  life: number;
  maxLife: number;
}

interface SnowParticle {
  x: number;
  y: number;
  speed: number;
  drift: number;
  driftSpeed: number;
  offset: number;
}

// One bulb in the shared string of tree lights (world position)
interface TreeLight {
  x: number;
  y: number;
  color: THREE.Color;
  mode: BlinkMode;
  speed: number;
  phase: number;
  index: number;
  count: number;
}

export class GameEngine {
  private container: HTMLDivElement;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;
  private input: InputManager;
  private textures: Record<string, THREE.Texture>;
  
  private entities: Entity[] = [];
  private solids: Rect[] = [];
  private ladders: Rect[] = [];
  private ladderHoles: Rect[] = [];
  private ladderMeshes: THREE.Mesh[] = []; // One generated sprite per ladder, freed when the level changes
  private particles: Particle[] = [];
  private snowParticles: SnowParticle[] = [];
  
  private player: Entity | null = null;
  private isRunning = false;
  private lastTime = 0;
  private entityIdCounter = 0;

  private onScoreUpdate: (score: number) => void;
  private onLivesUpdate: (lives: number) => void;
  private onGameOver: () => void;
  private onLevelUpdate: (level: number) => void;

  private score = 0;
  private lives = 3;
  private level = 1;
  private spawnPoint = { x: 0, y: 0 };

  // Shared geometries
  private particleGeo = new THREE.PlaneGeometry(3, 3);
  private snowGeo = new THREE.PlaneGeometry(2, 2);
  private lightGeo = new THREE.PlaneGeometry(1, 1);
  private haloGeo = new THREE.PlaneGeometry(3, 3);
  private tileGeo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);

  // Batched meshes: many identical small objects drawn in a single draw call each
  private floorMeshes: THREE.Mesh[] = []; // One generated sprite per floor row
  private snowMesh!: THREE.InstancedMesh;
  private treeLights: TreeLight[] = [];
  private bulbMesh: THREE.InstancedMesh | null = null;
  private haloMesh: THREE.InstancedMesh | null = null;

  // Scratch objects reused every frame instead of allocating new ones
  private tmpMatrix = new THREE.Matrix4();
  private tmpColor = new THREE.Color();

  // Optional performance readout, shown when the page URL contains ?debug
  private debugEl: HTMLDivElement | null = null;
  private debugFrames = 0;
  private debugSince = 0;

  constructor(
    container: HTMLDivElement, 
    callbacks: {
      onScore: (s: number) => void,
      onLives: (l: number) => void,
      onGameOver: () => void,
      onLevel: (level: number) => void
    }
  ) {
    this.container = container;
    this.onScoreUpdate = callbacks.onScore;
    this.onLivesUpdate = callbacks.onLives;
    this.onGameOver = callbacks.onGameOver;
    this.onLevelUpdate = callbacks.onLevel;

    // Init Three
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.BACKGROUND);
    
    // Grid Helper
    const worldW = WORLD_WIDTH * TILE_SIZE;
    const worldH = WORLD_HEIGHT * TILE_SIZE;
    const gridHelper = new THREE.GridHelper(worldW, WORLD_WIDTH, COLORS.SKY_GRID, COLORS.SKY_GRID);
    gridHelper.rotation.x = Math.PI / 2;
    gridHelper.position.set(worldW / 2, worldH / 2, -5);
    this.scene.add(gridHelper);

    // Initial camera setup
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
    this.camera.position.z = 10;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.imageRendering = 'pixelated';
    container.appendChild(this.renderer.domElement);

    if (new URLSearchParams(window.location.search).has('debug')) {
      this.debugEl = document.createElement('div');
      this.debugEl.style.cssText =
        'position:absolute;left:4px;bottom:4px;z-index:200;font:10px monospace;color:#9f9;background:rgba(0,0,0,.6);padding:2px 4px;pointer-events:none';
      container.appendChild(this.debugEl);
    }

    this.input = new InputManager();
    this.textures = createTextures();

    this.initLevel();
    this.initSnow();
    this.resize(container.clientWidth, container.clientHeight);
    this.start();
  }

  private initSnow() {
    const worldW = WORLD_WIDTH * TILE_SIZE;
    const worldH = WORLD_HEIGHT * TILE_SIZE;
    const snowCount = 60;

    // All flakes are drawn as one instanced mesh. Each flake's see-through look is baked into
    // its colour (a mix of white and the background), so no transparency sorting is needed.
    const background = new THREE.Color(COLORS.BACKGROUND);
    const white = new THREE.Color(COLORS.WHITE);
    this.snowMesh = new THREE.InstancedMesh(this.snowGeo, new THREE.MeshBasicMaterial(), snowCount);
    this.snowMesh.frustumCulled = false;
    this.snowMesh.position.z = -1;
    for (let i = 0; i < snowCount; i++) {
      this.snowMesh.setColorAt(i, this.tmpColor.copy(background).lerp(white, 0.4 + Math.random() * 0.4));
      this.snowParticles.push({
        x: Math.random() * worldW,
        y: Math.random() * worldH,
        speed: 12 + Math.random() * 20,
        drift: 10 + Math.random() * 20,
        driftSpeed: 0.8 + Math.random() * 1.5,
        offset: Math.random() * Math.PI * 2
      });
    }
    this.scene.add(this.snowMesh);
  }

  private initLevel() {
    this.ladderMeshes.forEach(m => {
      (m.material as THREE.MeshBasicMaterial).map?.dispose();
      (m.material as THREE.Material).dispose();
      m.geometry.dispose();
    });
    this.ladderMeshes = [];
    this.entities.forEach(e => {
      this.scene.remove(e.mesh);
      e.dispose?.();
    });
    this.particles.forEach(p => {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    });
    for (const batch of [this.bulbMesh, this.haloMesh]) {
      if (!batch) continue;
      (batch.material as THREE.Material).dispose();
      batch.dispose();
    }
    this.bulbMesh = this.haloMesh = null;
    this.floorMeshes.forEach(m => {
      (m.material as THREE.MeshBasicMaterial).map?.dispose();
      (m.material as THREE.Material).dispose();
      m.geometry.dispose();
    });
    this.floorMeshes = [];
    this.treeLights = [];
    this.scene.children = this.scene.children.filter(child =>
        child instanceof THREE.GridHelper || child === this.snowMesh
    );

    this.entities = [];
    this.particles = [];
    this.solids = [];
    this.ladders = [];
    this.ladderHoles = [];

    const mapTemplate = generateLevel().slice().reverse();

    for (let y = 0; y < mapTemplate.length; y++) {
      const row = mapTemplate[y];
      for (let x = 0; x < row.length; x++) {
        const char = row[x];
        const pos = { x: x * TILE_SIZE, y: y * TILE_SIZE };

        if (char === '#') {
          this.solids.push({ x: pos.x, y: pos.y, w: TILE_SIZE, h: TILE_SIZE });
        } else if (char === 'H') {
          // Drawn once per ladder below; each cell is still climbable on its own
          if (mapTemplate[y - 1]?.[x] !== 'H') this.createLadder(x, y, mapTemplate);
          this.ladders.push({ x: pos.x + 4, y: pos.y, w: 8, h: TILE_SIZE });
          // A ladder cell inside a floor row leaves a hole enemies can fall through
          if (row[x - 1] === '#' || row[x + 1] === '#') {
            this.ladderHoles.push({ x: pos.x, y: pos.y, w: TILE_SIZE, h: TILE_SIZE });
          }
        }
      }
    }

    // Each floor row is drawn as one generated sprite (one draw call per row)
    mapTemplate.forEach((row, y) => {
      if (row.includes('#')) this.createFloorRow(y, row);
    });

    for (let y = 0; y < mapTemplate.length; y++) {
      const row = mapTemplate[y];
      for (let x = 0; x < row.length; x++) {
        const char = row[x];
        const pos = { x: x * TILE_SIZE, y: y * TILE_SIZE };

        if (char === '@') {
          this.player = this.createEntity(pos.x, pos.y, EntityType.PLAYER, 'santa_idle_0');
          this.spawnPoint = { x: this.player.rect.x, y: this.player.rect.y };
        } else if (char === 'R') {
          this.createEntity(pos.x, pos.y, EntityType.ENEMY_REINDEER, 'reindeer_0');
        } else if (char === 'S') {
          this.createEntity(pos.x, pos.y, EntityType.ENEMY_SNOWMAN, 'snowman_0');
        }
      }
    }

    const allFloorLevels: { y: number; spots: number[] }[] = [];
    for (let y = 1; y < mapTemplate.length; y++) {
        const spots: number[] = [];
        for (let x = 0; x < mapTemplate[y].length; x++) {
            if (mapTemplate[y][x] === ' ' && mapTemplate[y-1][x] === '#') {
                spots.push(x);
            }
        }
        if (spots.length > 0) allFloorLevels.push({ y, spots });
    }

    let reachableFloorLevels = [...allFloorLevels];
    if (reachableFloorLevels.length > 1) {
        const maxY = Math.max(...reachableFloorLevels.map(fl => fl.y));
        reachableFloorLevels = reachableFloorLevels.filter(fl => fl.y < maxY);
    }

    const totalGiftsCount = Math.floor(Math.random() * 3) + 4;
    const occupiedPositions = new Set<string>();
    let giftsPlaced = 0;

    const shuffledReachableLevels = [...reachableFloorLevels].sort(() => Math.random() - 0.5);
    for (const level of shuffledReachableLevels) {
        if (giftsPlaced < totalGiftsCount) {
            const randomX = level.spots[Math.floor(Math.random() * level.spots.length)];
            this.createGift(randomX * TILE_SIZE, level.y * TILE_SIZE);
            occupiedPositions.add(`${randomX},${level.y}`);
            giftsPlaced++;
        }
    }

    const remainingGiftsNeeded = totalGiftsCount - giftsPlaced;
    const extraCandidateSpots: { x: number; y: number }[] = [];
    reachableFloorLevels.forEach(level => {
        level.spots.forEach(x => {
            if (!occupiedPositions.has(`${x},${level.y}`)) {
                extraCandidateSpots.push({ x, y: level.y });
            }
        });
    });

    for (let i = 0; i < remainingGiftsNeeded && extraCandidateSpots.length > 0; i++) {
        const index = Math.floor(Math.random() * extraCandidateSpots.length);
        const spot = extraCandidateSpots.splice(index, 1)[0];
        this.createGift(spot.x * TILE_SIZE, spot.y * TILE_SIZE);
        occupiedPositions.add(`${spot.x},${spot.y}`);
        giftsPlaced++;
    }

    // Procedural trees: each one unique, kept clear of ladders and of each other
    const worldPxW = WORLD_WIDTH * TILE_SIZE;
    for (let y = 1; y < mapTemplate.length; y++) {
      const row = mapTemplate[y];
      if (!mapTemplate[y - 1].includes('#')) continue;

      // Room up to the next floor above (or the top of the world), with a little margin
      let ceilingRow = mapTemplate.length;
      for (let yy = y; yy < mapTemplate.length; yy++) {
        if (mapTemplate[yy].includes('#')) { ceilingRow = yy; break; }
      }
      const maxHeight = Math.min(40, (ceilingRow - y) * TILE_SIZE - 6);
      if (maxHeight < MIN_TREE_HEIGHT) continue;

      const availableX: number[] = [];
      for (let x = 0; x < row.length; x++) {
        const isOccupiedByGift = occupiedPositions.has(`${x},${y}`);
        const isCoreChar = ['@', 'R', 'S'].includes(row[x]);
        if (row[x] === ' ' && mapTemplate[y - 1][x] === '#' && !isOccupiedByGift && !isCoreChar) availableX.push(x);
      }
      for (let i = availableX.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [availableX[i], availableX[j]] = [availableX[j], availableX[i]];
      }

      const spans: { left: number; right: number }[] = [];
      for (const x of availableX) {
        if (spans.length >= 4) break;
        if (Math.random() >= 0.3) continue;
        const tree = generateTree(maxHeight);
        const left = x * TILE_SIZE + TILE_SIZE / 2 - tree.width / 2;
        const right = left + tree.width;
        if (left < 0 || right > worldPxW) continue;
        // No ladders behind the tree, in any row it reaches
        const firstCol = Math.floor(left / TILE_SIZE);
        const lastCol = Math.floor((right - 1) / TILE_SIZE);
        const topRow = y + Math.ceil(tree.height / TILE_SIZE) - 1;
        let blocked = false;
        for (let ry = y; ry <= topRow && !blocked; ry++) {
          for (let cx = firstCol; cx <= lastCol; cx++) {
            if (mapTemplate[ry]?.[cx] === 'H') blocked = true;
          }
        }
        // Keep at least 2 px between trees
        if (blocked || spans.some(sp => left < sp.right + 2 && right > sp.left - 2)) continue;
        spans.push({ left, right });
        this.createTree(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE, tree);
      }
    }
    this.buildTreeLights();
  }

  // Places a generated tree with its bottom centre at (centerX, floorY)
  private createTree(centerX: number, floorY: number, tree: ReturnType<typeof generateTree>) {
    const mat = new THREE.MeshBasicMaterial({ map: pixelArtTexture(tree.rows, tree.palette), transparent: true });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(tree.width, tree.height), mat);
    // Behind ladders, gifts and characters
    mesh.position.set(centerX, floorY + tree.height / 2, -0.5);
    this.scene.add(mesh);

    // Bulbs join the level's shared light string (drawn as two instanced meshes)
    const { spots, colors, mode, speed } = tree.lights;
    spots.forEach((spot, i) => {
      this.treeLights.push({
        // Sprite pixel (x, y from top) to world coordinates
        x: centerX - tree.width / 2 + spot.x + 0.5,
        y: floorY + tree.height - (spot.y + 0.5),
        color: new THREE.Color(colors[i % colors.length]),
        mode,
        speed,
        phase: Math.random() * Math.PI * 2,
        index: i,
        count: spots.length,
      });
    });

    this.entities.push({
      id: ++this.entityIdCounter,
      type: EntityType.DECORATION,
      mesh,
      rect: { x: centerX - tree.width / 2, y: floorY, w: tree.width, h: tree.height },
      velocity: { x: 0, y: 0 },
      grounded: true,
      onLadder: false,
      direction: 1,
      animFrame: 0,
      animTimer: 0,
      dispose: () => {
        mat.map?.dispose();
        mat.dispose();
        mesh.geometry.dispose();
      },
    });
  }

  // Places a generated gift on the tile at (x, y). It is drawn at its own pixel size,
  // but the whole tile counts for picking it up.
  private createGift(x: number, y: number) {
    const gift = generateGift();
    const frames: [THREE.Texture, THREE.Texture] = [
      pixelArtTexture(gift.frames[0], gift.palette),
      pixelArtTexture(gift.frames[1], gift.palette),
    ];
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(gift.width, gift.height),
      new THREE.MeshBasicMaterial({ map: frames[0], transparent: true })
    );
    mesh.position.set(x + TILE_SIZE / 2, y + gift.height / 2, 0.5);
    this.scene.add(mesh);

    this.entities.push({
      id: ++this.entityIdCounter,
      type: EntityType.GIFT,
      mesh,
      rect: { x, y, w: TILE_SIZE, h: TILE_SIZE },
      velocity: { x: 0, y: 0 },
      grounded: true,
      onLadder: false,
      direction: 1,
      animFrame: 0,
      // Start each gift at a different point so they don't all sparkle together
      animTimer: Math.random() * 3,
      giftFrames: frames,
      glintPeriod: 2.5 + Math.random() * 2,
      dispose: () => {
        frames.forEach(tex => tex.dispose());
        (mesh.material as THREE.Material).dispose();
        mesh.geometry.dispose();
      },
    });
  }

  // Creates the instanced meshes for every tree light in the level: bulbs and their glow
  private buildTreeLights() {
    const n = this.treeLights.length;
    if (n === 0) return;
    this.bulbMesh = new THREE.InstancedMesh(this.lightGeo, new THREE.MeshBasicMaterial(), n);
    // Additive glow: a dark colour adds nothing, so brightness is just the colour's intensity
    this.haloMesh = new THREE.InstancedMesh(
      this.haloGeo,
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      n
    );
    this.treeLights.forEach((l, i) => {
      this.tmpMatrix.makeTranslation(l.x, l.y, 0);
      this.bulbMesh!.setMatrixAt(i, this.tmpMatrix);
      this.haloMesh!.setMatrixAt(i, this.tmpMatrix);
    });
    // In front of the trees (z -0.5), behind everything else
    this.bulbMesh.position.z = -0.3;
    this.haloMesh.position.z = -0.4;
    for (const m of [this.bulbMesh, this.haloMesh]) {
      m.frustumCulled = false;
      this.scene.add(m);
    }
    this.updateTreeLights(0);
  }

  private updateTreeLights(t: number) {
    if (!this.bulbMesh || !this.haloMesh) return;
    this.treeLights.forEach((l, i) => {
      const b = lightBrightness(l.mode, t, l.speed, l.phase, l.index, l.count);
      // Unlit bulbs stay dimly visible; the glow fades out completely
      this.bulbMesh!.setColorAt(i, this.tmpColor.copy(l.color).multiplyScalar(0.25 + 0.75 * b));
      this.haloMesh!.setColorAt(i, this.tmpColor.copy(l.color).multiplyScalar(0.35 * b));
    });
    this.bulbMesh.instanceColor!.needsUpdate = true;
    this.haloMesh.instanceColor!.needsUpdate = true;
  }

  // Draws the whole ladder  // Draws floor row `rowIndex`. The snow surface lines up with the top of the floor tiles;
  // drifts rise a little above it and icicles hang below.
  private createFloorRow(rowIndex: number, row: string) {
    const floor = generateFloorRow([...row].map(ch => ch === '#'), TILE_SIZE);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(floor.width, FLOOR_SPRITE_HEIGHT),
      new THREE.MeshBasicMaterial({ map: pixelArtTexture(floor.rows, FLOOR_PALETTE), transparent: true })
    );
    const surfaceY = (rowIndex + 1) * TILE_SIZE;
    // Slightly in front of ladders so their feet sink into the snow; behind gifts and characters
    mesh.position.set(floor.width / 2, surfaceY + DRIFT_ROWS - FLOOR_SPRITE_HEIGHT / 2, 0.1);
    this.scene.add(mesh);
    this.floorMeshes.push(mesh);
  }

  // Draws the whole ladder that starts at map cell (col, bottomRow) and runs upwards
  private createLadder(col: number, bottomRow: number, map: string[]) {
    let cells = 0;
    while (map[bottomRow + cells]?.[col] === 'H') cells++;
    const height = cells * TILE_SIZE;
    const ladder = generateLadder(height);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(TILE_SIZE, height),
      new THREE.MeshBasicMaterial({ map: pixelArtTexture(ladder.rows, ladder.palette), transparent: true })
    );
    mesh.position.set(col * TILE_SIZE + TILE_SIZE / 2, bottomRow * TILE_SIZE + height / 2, 0);
    this.scene.add(mesh);
    this.ladderMeshes.push(mesh);
  }

  private createEntity(x: number, y: number, type: EntityType, textureKey: string): Entity {
    const geo = this.tileGeo;
    const mat = new THREE.MeshBasicMaterial({ 
      map: this.textures[textureKey], 
      transparent: true 
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + TILE_SIZE / 2, y + TILE_SIZE / 2, 1);
    
    if (type === EntityType.DECORATION || type === EntityType.GIFT) {
        mesh.position.z = 0.5;
    }

    this.scene.add(mesh);
    
    const entity: Entity = {
      id: ++this.entityIdCounter,
      type,
      mesh,
      rect: { x, y, w: TILE_SIZE, h: TILE_SIZE },
      velocity: { x: 0, y: 0 },
      grounded: false,
      onLadder: false,
      direction: 1,
      patrolStart: x,
      state: 'patrol',
      animFrame: 0,
      animTimer: 0
    };
    
    if (type === EntityType.PLAYER || type === EntityType.ENEMY_REINDEER || type === EntityType.ENEMY_SNOWMAN) {
        entity.rect.w = 12;
        entity.rect.x += 2;
    }

    if (type === EntityType.ENEMY_REINDEER || type === EntityType.ENEMY_SNOWMAN) {
        // Only the lower body is deadly, so antlers and hats can be brushed when jumping over
        entity.rect.h = ENEMY_HITBOX_HEIGHT;
    }

    this.entities.push(entity);
    return entity;
  }

  private spawnExplosion(x: number, y: number) {
    const particleCount = 12;
    const particleColors = [COLORS.RED, COLORS.YELLOW, COLORS.GREEN, COLORS.WHITE, COLORS.PINK, COLORS.TEAL];
    
    for (let i = 0; i < particleCount; i++) {
      const color = particleColors[Math.floor(Math.random() * particleColors.length)];
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      
      mesh.position.set(x, y, 2);
      this.scene.add(mesh);
      
      const angle = Math.random() * Math.PI * 2;
      const speed = 100 + Math.random() * 150;
      
      this.particles.push({
        mesh,
        velocity: new THREE.Vector2(Math.cos(angle) * speed, Math.sin(angle) * speed),
        life: 0.6 + Math.random() * 0.4,
        maxLife: 0.6 + Math.random() * 0.4
      });
    }
  }

  private start() {
    this.isRunning = true;
    this.lastTime = performance.now();
    this.loop();
  }

  private loop = () => {
    if (!this.isRunning) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.1) * GAME_SPEED;
    this.lastTime = now;

    this.update(dt, now);
    this.renderer.render(this.scene, this.camera);
    if (this.debugEl) this.updateDebug(now);
    requestAnimationFrame(this.loop);
  };

  private updateDebug(now: number) {
    this.debugFrames++;
    if (now - this.debugSince < 500) return;
    const fps = (this.debugFrames * 1000) / (now - this.debugSince);
    const info = this.renderer.info;
    this.debugEl!.textContent =
      `${fps.toFixed(0)} fps | ${info.render.calls} draw calls | ${this.scene.children.length} objects | ${info.memory.textures} textures`;
    this.debugFrames = 0;
    this.debugSince = now;
  }

  private update(dt: number, now: number) {
    if (!this.player) return;

    const axis = this.input.getAxis();
    const ladderParams = this.checkOverlap(this.player.rect, this.ladders);
    this.player.onLadder = !!ladderParams;

    if (this.player.onLadder) {
      this.player.velocity.x = axis.x * MOVE_SPEED * 0.8;
      this.player.velocity.y = axis.y * CLIMB_SPEED;
      this.player.grounded = true;
      
      if (axis.y !== 0 && ladderParams) {
          const ladderCenter = ladderParams.x + ladderParams.w / 2;
          const playerCenter = this.player.rect.x + this.player.rect.w / 2;
          if (Math.abs(ladderCenter - playerCenter) < 4) {
             const diff = ladderCenter - playerCenter;
             this.player.rect.x += diff * 10 * dt;
          }
      }
    } else {
      this.player.velocity.x = axis.x * MOVE_SPEED;
      this.player.velocity.y -= GRAVITY * dt;
      if (this.input.isJumpPressed() && this.player.grounded) {
        this.player.velocity.y = JUMP_FORCE;
        this.player.grounded = false;
      }
    }

    if (axis.x !== 0) {
        this.player.direction = Math.sign(axis.x);
    }

    this.moveEntity(this.player, dt);
    this.updatePlayerAnimation(dt);
    this.constrainToWorld(this.player);

    const worldW = WORLD_WIDTH * TILE_SIZE;
    const worldH = WORLD_HEIGHT * TILE_SIZE;
    this.snowParticles.forEach((p, i) => {
      p.y -= p.speed * dt;
      p.x += Math.sin(now / 1000 * p.driftSpeed + p.offset) * p.drift * dt;
      if (p.y < -TILE_SIZE) {
        p.y = worldH + TILE_SIZE;
        p.x = Math.random() * worldW;
      }
      this.snowMesh.setMatrixAt(i, this.tmpMatrix.makeTranslation(p.x, p.y, 0));
    });
    this.snowMesh.instanceMatrix.needsUpdate = true;

    this.updateTreeLights(now / 1000);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      
      p.velocity.y -= GRAVITY * dt * 0.5;
      p.mesh.position.x += p.velocity.x * dt;
      p.mesh.position.y += p.velocity.y * dt;
      
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = p.life / p.maxLife;
    }

    for (const entity of this.entities) {
      if (entity === this.player) continue;

      if (entity.type === EntityType.GIFT) {
          // A short sparkle on the lid every few seconds
          entity.animTimer = (entity.animTimer + dt) % entity.glintPeriod!;
          const frame = entity.giftFrames![entity.animTimer < 0.2 ? 1 : 0];
          const giftMat = entity.mesh.material as THREE.MeshBasicMaterial;
          if (giftMat.map !== frame) giftMat.map = frame;
          if (this.checkCollision(this.player.rect, entity.rect)) {
              this.score += 100;
              this.onScoreUpdate(this.score);
              this.spawnExplosion(entity.mesh.position.x, entity.mesh.position.y);
              this.removeEntity(entity);
          }
      } else if (entity.type === EntityType.ENEMY_REINDEER || entity.type === EntityType.ENEMY_SNOWMAN) {
        const distY = Math.abs(entity.rect.y - this.player.rect.y);
        const distX = this.player.rect.x - entity.rect.x;

        const seesPlayer = distY < TILE_SIZE && Math.abs(distX) < TILE_SIZE * 8;
        const towardPlayer = Math.sign(distX) || entity.direction;

        if (seesPlayer && towardPlayer === entity.direction) {
            // Santa is ahead: hunt him
            entity.turnTimer = 0;
            entity.velocity.x = entity.direction * ENEMY_SPEED * 1.2;
        } else if (seesPlayer) {
            // Santa is behind (e.g. he jumped over): keep walking for a moment before turning round,
            // so he can land and run
            entity.turnTimer = (entity.turnTimer ?? 0) + dt;
            if (entity.turnTimer >= ENEMY_TURN_DELAY) {
                entity.direction = towardPlayer;
                entity.turnTimer = 0;
            }
            entity.velocity.x = entity.direction * ENEMY_SPEED;
        } else {
            entity.turnTimer = 0;
            entity.velocity.x = entity.direction * ENEMY_SPEED;
        }
        
        entity.mesh.scale.x = entity.direction;
        entity.velocity.y -= GRAVITY * dt;

        this.moveEntity(entity, dt, this.ladderHoleBlockers(entity));
        this.constrainToWorld(entity);
        
        {
            const isReindeer = entity.type === EntityType.ENEMY_REINDEER;
            entity.animTimer += dt;
            // Reindeer gallop quickly; snowmen waddle a little slower
            if (entity.animTimer > (isReindeer ? 0.1 : 0.14)) {
                entity.animTimer = 0;
                entity.animFrame = (entity.animFrame + 1) % (isReindeer ? REINDEER_FRAME_COUNT : SNOWMAN_FRAME_COUNT);
                const texKey = isReindeer ? `reindeer_${entity.animFrame}` : `snowman_${entity.animFrame}`;
                const mat = entity.mesh.material as THREE.MeshBasicMaterial;
                if (mat.map !== this.textures[texKey]) mat.map = this.textures[texKey];
            }
        }

        if (entity.velocity.x === 0) {
            entity.direction *= -1;
        }

        if (this.checkCollision(this.player.rect, entity.rect)) {
            this.handlePlayerHit();
        }
      }
    }
    
    if (this.entities.length > 0 && !this.entities.some(e => e.type === EntityType.GIFT)) {
        this.score += 1000;
        this.onScoreUpdate(this.score);
        this.level++;
        this.onLevelUpdate(this.level);
        this.initLevel();
    }
  }

  // Advances the player's animation timer and returns the frame index within a cycle
  private stepAnimation(dt: number, frameTime: number, frameCount: number): number {
    const p = this.player!;
    p.animTimer += dt;
    if (p.animTimer > frameTime) {
      p.animTimer = 0;
      p.animFrame = (p.animFrame + 1) % frameCount;
    }
    return p.animFrame % frameCount;
  }

  private updatePlayerAnimation(dt: number) {
    if (!this.player) return;
    const p = this.player;

    const isMovingX = Math.abs(p.velocity.x) > 10;
    const isMovingY = Math.abs(p.velocity.y) > 10;
    const anim = p.onLadder && isMovingY ? 'climb'
      : p.onLadder && !isMovingX ? 'climb'
      : !p.grounded && !p.onLadder ? (p.velocity.y > 0 ? 'jump' : 'fall')
      : isMovingX ? 'run'
      : 'idle';

    // Restart the cycle when switching between animations
    if (p.currentAnim !== anim) {
      p.currentAnim = anim;
      p.animFrame = 0;
      p.animTimer = 0;
    }

    let textureKey: string;
    switch (anim) {
      case 'climb':
        // Only animate while actually climbing
        textureKey = `santa_climb_${isMovingY ? this.stepAnimation(dt, 0.12, 2) : p.animFrame % 2}`;
        p.mesh.scale.x = 1;
        break;
      case 'run':
        textureKey = `santa_run_${this.stepAnimation(dt, 0.085, SANTA_RUN_FRAMES)}`;
        p.mesh.scale.x = p.direction;
        break;
      case 'jump':
      case 'fall':
        textureKey = `santa_${anim}`;
        p.mesh.scale.x = p.direction;
        break;
      default:
        // Slow breathing while standing still
        textureKey = `santa_idle_${this.stepAnimation(dt, 0.55, 2)}`;
        p.mesh.scale.x = p.direction;
    }

    const mat = this.player.mesh.material as THREE.MeshBasicMaterial;
    if (mat.map !== this.textures[textureKey]) mat.map = this.textures[textureKey];
  }

  private handlePlayerHit() {
      this.lives--;
      this.onLivesUpdate(this.lives);
      if (this.lives <= 0) {
          this.isRunning = false;
          this.onGameOver();
      } else {
          this.player!.rect.x = this.spawnPoint.x;
          this.player!.rect.y = this.spawnPoint.y; 
          this.player!.velocity = { x: 0, y: 0 };
          this.syncMesh(this.player!);
      }
  }

  // Decides once per ladder hole whether an enemy drops through it; returns the hole as a solid if it walks across
  private ladderHoleBlockers(entity: Entity): Rect[] {
    const r = entity.rect;
    const hole = this.ladderHoles.find(h =>
      Math.abs(r.y - (h.y + h.h)) < 0.5 && r.x < h.x + h.w && r.x + r.w > h.x
    );
    if (!hole) {
      entity.ladderChoice = null;
      return [];
    }
    if (!entity.ladderChoice || entity.ladderChoice.hole !== hole) {
      entity.ladderChoice = { hole, drop: Math.random() < ENEMY_LADDER_DROP_CHANCE };
    }
    return entity.ladderChoice.drop ? [] : [hole];
  }

  private moveEntity(entity: Entity, dt: number, extraSolids: Rect[] = []) {
    entity.rect.x += entity.velocity.x * dt;
    this.handleCollisions(entity, 'x', extraSolids);
    entity.rect.y += entity.velocity.y * dt;
    entity.grounded = false;
    this.handleCollisions(entity, 'y', extraSolids);
    this.syncMesh(entity);
  }

  private handleCollisions(entity: Entity, axis: 'x' | 'y', extraSolids: Rect[] = []) {
    this.resolveCollisions(entity, axis, this.solids);
    if (extraSolids.length) this.resolveCollisions(entity, axis, extraSolids);
  }

  private resolveCollisions(entity: Entity, axis: 'x' | 'y', solids: Rect[]) {
    for (const solid of solids) {
      if (this.checkCollision(entity.rect, solid)) {
        if (axis === 'x') {
          if (entity.velocity.x > 0) entity.rect.x = solid.x - entity.rect.w;
          else if (entity.velocity.x < 0) entity.rect.x = solid.x + solid.w;
          entity.velocity.x = 0;
        } else {
          if (entity.velocity.y > 0) {
            entity.rect.y = solid.y - entity.rect.h;
            entity.velocity.y = 0;
          } else if (entity.velocity.y < 0) {
            entity.rect.y = solid.y + solid.h;
            entity.velocity.y = 0;
            entity.grounded = true;
          }
        }
      }
    }
  }

  private checkCollision(r1: Rect, r2: Rect): boolean {
    return (
      r1.x < r2.x + r2.w &&
      r1.x + r1.w > r2.x &&
      r1.y < r2.y + r2.h &&
      r1.y + r1.h > r2.y
    );
  }
  
  private checkOverlap(r1: Rect, targets: Rect[]): Rect | null {
      for (const t of targets) {
          const centerX = r1.x + r1.w/2;
          const centerY = r1.y + r1.h/2;
          if (centerX > t.x && centerX < t.x + t.w &&
              centerY > t.y && centerY < t.y + t.h) {
              return t;
          }
      }
      return null;
  }

  private constrainToWorld(entity: Entity) {
    let hitSide = false;
    if (entity.rect.x < 0) {
        entity.rect.x = 0;
        entity.velocity.x = 0;
        hitSide = true;
    }
    if (entity.rect.x + entity.rect.w > WORLD_WIDTH * TILE_SIZE) {
        entity.rect.x = WORLD_WIDTH * TILE_SIZE - entity.rect.w;
        entity.velocity.x = 0;
        hitSide = true;
    }
    // An enemy walking into a corner of the bottom floor reappears above the top of the level.
    // Santa is just stopped by the wall.
    const isEnemy = entity.type === EntityType.ENEMY_REINDEER || entity.type === EntityType.ENEMY_SNOWMAN;
    if (isEnemy && hitSide && entity.rect.y <= TILE_SIZE + 0.5) {
        entity.rect.y = WORLD_HEIGHT * TILE_SIZE;
        entity.velocity.y = 0;
        entity.ladderChoice = null;
        this.syncMesh(entity);
    }
    if (entity.rect.y < 0) {
        if (entity === this.player) this.handlePlayerHit();
        else if (entity.type !== EntityType.GIFT) {
             entity.rect.y = WORLD_HEIGHT * TILE_SIZE;
        }
    }
  }

  private syncMesh(entity: Entity) {
    entity.mesh.position.x = entity.rect.x + entity.rect.w / 2;
    entity.mesh.position.y = entity.rect.y + TILE_SIZE / 2;
  }

  private removeEntity(entity: Entity) {
      this.scene.remove(entity.mesh);
      entity.dispose?.();
      this.entities = this.entities.filter(e => e !== entity);
  }
  
  public reset() {
      this.score = 0;
      this.lives = 3;
      this.level = 1;
      this.onScoreUpdate(0);
      this.onLivesUpdate(3);
      this.onLevelUpdate(1);
      this.initLevel();
      this.isRunning = true;
      this.loop();
  }

  public resize(width: number, height: number) {
      if (width === 0 || height === 0) return;
      this.renderer.setSize(width, height);
      
      const worldW = WORLD_WIDTH * TILE_SIZE;
      const worldH = WORLD_HEIGHT * TILE_SIZE;
      const aspect = width / height;
      const worldAspect = worldW / worldH;

      if (aspect > worldAspect) {
        const viewW = worldH * aspect;
        const offset = (viewW - worldW) / 2;
        this.camera.left = -offset;
        this.camera.right = worldW + offset;
        this.camera.top = worldH;
        this.camera.bottom = 0;
      } else {
        const viewH = worldW / aspect;
        const offset = (viewH - worldH) / 2;
        this.camera.left = 0;
        this.camera.right = worldW;
        this.camera.top = worldH + offset;
        this.camera.bottom = -offset;
      }
      this.camera.updateProjectionMatrix();
  }

  public dispose() {
    this.isRunning = false;
    this.input.cleanup();
    this.renderer.dispose();
    this.container.innerHTML = '';
  }
}
