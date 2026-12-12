
import * as THREE from 'three';
import { InputManager } from './InputManager';
import { createTextures } from '../utils/assetGenerator';
import { 
  TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT, GRAVITY, JUMP_FORCE, 
  MOVE_SPEED, COLORS, CLIMB_SPEED, ENEMY_SPEED, SPRITES, GAME_SPEED, GIFT_SCALE,
  ENEMY_HITBOX_HEIGHT, ENEMY_LADDER_DROP_CHANCE
} from '../constants';
import { EntityType, Rect } from '../types';
import { generateLevel } from './LevelGenerator';
import { SANTA_RUN_FRAMES } from '../utils/santaSprites';
import { SNOWMAN_FRAME_COUNT } from '../utils/snowmanSprites';
import { REINDEER_FRAME_COUNT } from '../utils/reindeerSprites';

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
  lights?: THREE.Group; // Group of blinking lights for trees
  currentAnim?: string; // Player animation currently playing
  ladderChoice?: { hole: Rect; drop: boolean } | null; // Enemy's decision at the ladder hole it is over
}

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector2;
  life: number;
  maxLife: number;
}

interface SnowParticle {
  mesh: THREE.Mesh;
  speed: number;
  drift: number;
  driftSpeed: number;
  offset: number;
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

    for (let i = 0; i < snowCount; i++) {
      const mat = new THREE.MeshBasicMaterial({ 
        color: COLORS.WHITE, 
        transparent: true, 
        opacity: 0.4 + Math.random() * 0.4 
      });
      const mesh = new THREE.Mesh(this.snowGeo, mat);
      
      const x = Math.random() * worldW;
      const y = Math.random() * worldH;
      mesh.position.set(x, y, -1);
      this.scene.add(mesh);

      this.snowParticles.push({
        mesh,
        speed: 12 + Math.random() * 20,
        drift: 10 + Math.random() * 20,
        driftSpeed: 0.8 + Math.random() * 1.5,
        offset: Math.random() * Math.PI * 2
      });
    }
  }

  private initLevel() {
    this.entities.forEach(e => this.scene.remove(e.mesh));
    this.particles.forEach(p => this.scene.remove(p.mesh));
    this.scene.children = this.scene.children.filter(child => 
        child instanceof THREE.GridHelper || 
        this.snowParticles.some(sp => sp.mesh === child)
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
          this.createTile(pos.x, pos.y, 'floor');
          this.solids.push({ x: pos.x, y: pos.y, w: TILE_SIZE, h: TILE_SIZE });
        } else if (char === 'H') {
          this.createTile(pos.x, pos.y, 'ladder');
          this.ladders.push({ x: pos.x + 4, y: pos.y, w: 8, h: TILE_SIZE });
          // A ladder cell inside a floor row leaves a hole enemies can fall through
          if (row[x - 1] === '#' || row[x + 1] === '#') {
            this.ladderHoles.push({ x: pos.x, y: pos.y, w: TILE_SIZE, h: TILE_SIZE });
          }
        }
      }
    }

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

    const giftVariants = ['gift_red', 'gift_green', 'gift_orange', 'gift_blue', 'gift_purple', 'gift_yellow', 'gift_teal'];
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
            const randomGiftKey = giftVariants[Math.floor(Math.random() * giftVariants.length)];
            this.createEntity(randomX * TILE_SIZE, level.y * TILE_SIZE, EntityType.GIFT, randomGiftKey);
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
        const randomGiftKey = giftVariants[Math.floor(Math.random() * giftVariants.length)];
        this.createEntity(spot.x * TILE_SIZE, spot.y * TILE_SIZE, EntityType.GIFT, randomGiftKey);
        occupiedPositions.add(`${spot.x},${spot.y}`);
        giftsPlaced++;
    }

    // Procedural Trees with randomization across available variants
    for (let y = 1; y < mapTemplate.length; y++) {
      let treesOnThisFloor = 0;
      const row = mapTemplate[y];
      const availableX: number[] = [];
      for (let x = 0; x < row.length; x++) {
        const charBelow = mapTemplate[y - 1][x];
        const isOccupiedByGift = occupiedPositions.has(`${x},${y}`);
        const isCoreChar = ['@', 'R', 'S'].includes(mapTemplate[y][x]);
        if (row[x] === ' ' && charBelow === '#' && !isOccupiedByGift && !isCoreChar) availableX.push(x);
      }
      for (let i = availableX.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [availableX[i], availableX[j]] = [availableX[j], availableX[i]];
      }
      for (const x of availableX) {
        if (treesOnThisFloor < 4) {
          if (Math.random() < 0.25) { 
            const treeVariant = Math.floor(Math.random() * 2);
            this.createEntity(x * TILE_SIZE, y * TILE_SIZE, EntityType.DECORATION, `tree_${treeVariant}`);
            treesOnThisFloor++;
          }
        }
      }
    }
  }

  private createTile(x: number, y: number, textureKey: string) {
    const geo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    const mat = new THREE.MeshBasicMaterial({ 
      map: this.textures[textureKey], 
      transparent: true 
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + TILE_SIZE / 2, y + TILE_SIZE / 2, 0);
    this.scene.add(mesh);
  }

  private createEntity(x: number, y: number, type: EntityType, textureKey: string): Entity {
    const geo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    const mat = new THREE.MeshBasicMaterial({ 
      map: this.textures[textureKey], 
      transparent: true 
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + TILE_SIZE / 2, y + TILE_SIZE / 2, 1);
    
    if (type === EntityType.DECORATION || type === EntityType.GIFT) {
        mesh.position.z = 0.5;
    }

    if (type === EntityType.GIFT) {
        // Shrink the gift and keep it resting on the floor
        mesh.scale.set(GIFT_SCALE, GIFT_SCALE, 1);
        mesh.position.y -= (TILE_SIZE * (1 - GIFT_SCALE)) / 2;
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

    if (type === EntityType.DECORATION && textureKey.startsWith('tree')) {
      this.addBlinkingLightsToTree(entity, textureKey);
    }

    this.entities.push(entity);
    return entity;
  }

  private addBlinkingLightsToTree(entity: Entity, textureKey: string) {
    const spriteKey = textureKey.toUpperCase() as keyof typeof SPRITES;
    const matrix = SPRITES[spriteKey];
    if (!matrix) return;

    const validPositions: {x: number, y: number}[] = [];
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] === 7) { // 7 is Green (Leaves)
          validPositions.push({ x: c, y: r });
        }
      }
    }

    if (validPositions.length === 0) return;

    const lightsGroup = new THREE.Group();
    const lightColors = [COLORS.RED, COLORS.YELLOW, COLORS.TEAL, COLORS.PINK, COLORS.BLUE];
    const lightCount = 6 + Math.floor(Math.random() * 4);

    for (let i = 0; i < lightCount; i++) {
      const idx = Math.floor(Math.random() * validPositions.length);
      const pos = validPositions.splice(idx, 1)[0];
      
      const color = lightColors[Math.floor(Math.random() * lightColors.length)];
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const lightMesh = new THREE.Mesh(this.lightGeo, mat);

      // Convert grid coordinates (0-15) to local plane coordinates (-7.5 to 7.5)
      // Plane is TILE_SIZE x TILE_SIZE (16x16)
      const lx = pos.x - 7.5;
      const ly = 7.5 - pos.y;
      
      lightMesh.position.set(lx, ly, 0.1);
      // Store random phase for blinking
      lightMesh.userData.blinkPhase = Math.random() * Math.PI * 2;
      lightMesh.userData.blinkSpeed = 3 + Math.random() * 5;

      lightsGroup.add(lightMesh);
    }

    entity.lights = lightsGroup;
    entity.mesh.add(lightsGroup);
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
    requestAnimationFrame(this.loop);
  };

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
    for (const p of this.snowParticles) {
      p.mesh.position.y -= p.speed * dt;
      p.mesh.position.x += Math.sin(now / 1000 * p.driftSpeed + p.offset) * p.drift * dt;
      
      if (p.mesh.position.y < -TILE_SIZE) {
        p.mesh.position.y = worldH + TILE_SIZE;
        p.mesh.position.x = Math.random() * worldW;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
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
      // Update tree lights blinking
      if (entity.lights) {
        entity.lights.children.forEach((light: THREE.Object3D) => {
          const l = light as THREE.Mesh;
          const phase = l.userData.blinkPhase;
          const speed = l.userData.blinkSpeed;
          // Blinking effect: sudden on/off logic
          const val = Math.sin((now / 1000) * speed + phase);
          const mat = l.material as THREE.MeshBasicMaterial;
          mat.opacity = val > 0.3 ? 1 : 0;
        });
      }

      if (entity === this.player) continue;

      if (entity.type === EntityType.GIFT) {
          if (this.checkCollision(this.player.rect, entity.rect)) {
              this.score += 100;
              this.onScoreUpdate(this.score);
              this.spawnExplosion(entity.mesh.position.x, entity.mesh.position.y);
              this.removeEntity(entity);
          }
      } else if (entity.type === EntityType.ENEMY_REINDEER || entity.type === EntityType.ENEMY_SNOWMAN) {
        const distY = Math.abs(entity.rect.y - this.player.rect.y);
        const distX = this.player.rect.x - entity.rect.x;

        if (distY < TILE_SIZE && Math.abs(distX) < TILE_SIZE * 8) {
            entity.direction = Math.sign(distX);
            entity.velocity.x = entity.direction * ENEMY_SPEED * 1.2;
        } else {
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
                if (mat.map !== this.textures[texKey]) {
                    mat.map = this.textures[texKey];
                    mat.needsUpdate = true;
                }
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
    
    const gifts = this.entities.filter(e => e.type === EntityType.GIFT);
    if (gifts.length === 0 && this.entities.length > 0) {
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
    if (mat.map !== this.textures[textureKey]) {
        mat.map = this.textures[textureKey];
        mat.needsUpdate = true;
    }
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
    for (const solid of extraSolids.length ? [...this.solids, ...extraSolids] : this.solids) {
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
