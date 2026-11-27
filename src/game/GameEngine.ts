import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { BoxCollider, buildCityWorld, CityWorld } from './cityWorld';
import { createCarRig, createMotorcycleRig, createPlayerRig, PlayerRig, VehicleRig } from './models';
import { monetization } from './monetization';
import { createProceduralTextures } from './textures';
import {
  BODEGA_ITEMS,
  GamePhase,
  HudSnapshot,
  MinimapBlip,
  OUTFITS,
  ShopId,
  TeleportTarget,
  VehicleKind,
  WEAPONS,
  WeaponId,
  WeatherType,
} from './types';
import { WeatherAndSkySystem } from './weatherAndSky';

interface VehicleEntity {
  id: number;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  leanAngle: number;
  isAiTraffic: boolean;
  aiAxis: 'x' | 'z';
  aiDir: 1 | -1;
}

interface PedestrianEntity {
  rig: PlayerRig;
  x: number;
  z: number;
  yaw: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  walkPhase: number;
  hitTimer: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface BulletTracer {
  line: THREE.Line;
  life: number;
}

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator?: THREE.PMREMGenerator;
  private envRT?: THREE.WebGLRenderTarget;
  private isSoftwareGl = false;

  private audio = new SoundEngine();
  private city!: CityWorld;
  private weatherSystem!: WeatherAndSkySystem;
  private playerRig!: PlayerRig;

  private vehicles: VehicleEntity[] = [];
  private pedestrians: PedestrianEntity[] = [];
  private particles: Particle[] = [];
  private tracers: BulletTracer[] = [];

  // Shared particle geometries/materials
  private sparkGeo = new THREE.SphereGeometry(0.08, 6, 6);
  private waterGeo = new THREE.SphereGeometry(0.11, 6, 6);
  private sparkMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  private waterMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.85 });
  private tracerMat = new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 });

  // Player state
  private phase: GamePhase = 'title';
  private px = 0;
  private py = 0.16;
  private pz = 8;
  private pvy = 0;
  private pYaw = Math.PI;
  private pGrounded = true;
  private walkCycle = 0;
  private stepAccum = 0;
  private camYaw = Math.PI;
  private camPitch = 0.24;
  private camPos = new THREE.Vector3(0, 5, 16);
  private camLook = new THREE.Vector3(0, 1.5, 8);
  private camShake = 0;

  private cash = 650;
  private health = 100;
  private maxHealth = 100;
  private armor = 0;
  private stamina = 100;
  private wantedLevel = 0;
  private wantedDecayTimer = 0;
  private activeOutfitId = 'nyc_classic';
  private ownedOutfits = new Set<string>(['nyc_classic']);
  private ownedWeapons = new Set<Exclude<WeaponId, 'unarmed' | 'racket'>>();
  private equippedWeapon: WeaponId = 'unarmed';
  private ammo: Record<Exclude<WeaponId, 'unarmed' | 'racket'>, number> = {
    pistol: 0,
    smg: 0,
    shotgun: 0,
  };
  private fireCooldown = 0;
  private muzzleTimer = 0;
  private hitstopTimer = 0;

  // Driving state
  private activeVehicle: VehicleEntity | null = null;

  // Shop / Interaction / Monetization state
  private activeShop: ShopId | null = null;
  private adFree = false;
  private contextPrompt: string | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;

  // Tennis Minigame State
  private tennisActive = false;
  private tennisAiRig!: PlayerRig;
  private tennisBall!: THREE.Mesh;
  private tennisBallShadow!: THREE.Mesh;
  private tbPos = new THREE.Vector3(22, 1.2, -14);
  private tbVel = new THREE.Vector3(0, 0, 0);
  private tennisPlayerPoints = 0;
  private tennisAiPoints = 0;
  private tennisPlayerGames = 0;
  private tennisAiGames = 0;
  private tennisStatus = 'Press [Click] or [Space] to Serve';
  private tennisRally = 0;
  private tennisWaitingServe = true;
  private tennisLastHitter: 'player' | 'ai' = 'player';
  private tennisBounceCount = 0;
  private playerSwingAnim = 0;
  private aiSwingAnim = 0;

  // Input tracking (continuous held vs edge-triggered justPressed + mobile touch)
  private held = new Set<string>();
  private justPressed = new Set<string>();
  private mouseDown = false;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchRun = false;
  private touchShoot = false;
  private touchJumpDrift = false;

  // Loop & lifecycle
  private frameId = 0;
  private lastTime = performance.now();
  private hudTimer = 0;
  private titleOrbitAngle = 0;
  private disposed = false;

  // Zero-GC scratch helpers
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.initScene();
    this.bindEvents();
    this.emitHud();
    this.tick();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  }

  private initScene() {
    this.isSoftwareGl = this.detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio IBL reflections for car clearcoats, chrome & glass towers
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.pmremGenerator.dispose();
    this.pmremGenerator = undefined;

    const aspect = (this.container.clientWidth || window.innerWidth) / (this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.2, 420);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);

    // Build NYC City
    this.city = buildCityWorld(textures, this.isSoftwareGl);
    this.scene.add(this.city.group);

    // Weather & Sky System
    this.weatherSystem = new WeatherAndSkySystem(this.scene, this.isSoftwareGl);

    // Player Character
    this.playerRig = createPlayerRig(textures.contactShadow);
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.scene.add(this.playerRig.root);

    // Spawn Drivable Cars & Motorcycles around Midtown + AI traffic
    const vehicleSpecs: { kind: VehicleKind; x: number; z: number; yaw: number; color?: number; ai?: boolean; axis?: 'x' | 'z'; dir?: 1 | -1 }[] = [
      // Player-ready parked vehicles right near Midtown Plaza (0,0)
      { kind: 'taxi', x: -4.2, z: 3.5, yaw: 0 },
      { kind: 'coupe', x: 4.4, z: -2.0, yaw: Math.PI, color: 0xb91c1c },
      { kind: 'motorcycle', x: -3.6, z: -6.5, yaw: 0.35, color: 0xe11d48 },
      // Near Armory, Boutique, Tennis
      { kind: 'motorcycle', x: 10.5, z: -16.5, yaw: Math.PI / 2, color: 0x0284c7 },
      { kind: 'coupe', x: -4.4, z: 28, yaw: 0, color: 0x1d4ed8 },
      { kind: 'taxi', x: 40.5, z: -18, yaw: Math.PI },
      // Ambient AI Traffic cruising avenues
      { kind: 'taxi', x: 3.6, z: -40, yaw: 0, ai: true, axis: 'z', dir: 1 },
      { kind: 'taxi', x: -3.6, z: 45, yaw: Math.PI, ai: true, axis: 'z', dir: -1 },
      { kind: 'coupe', x: 47.6, z: 20, yaw: 0, color: 0x0f766e, ai: true, axis: 'z', dir: 1 },
      { kind: 'taxi', x: -47.6, z: -30, yaw: Math.PI, ai: true, axis: 'z', dir: -1 },
      { kind: 'coupe', x: -20, z: 47.6, yaw: Math.PI / 2, color: 0x6d28d9, ai: true, axis: 'x', dir: 1 },
      { kind: 'taxi', x: 30, z: -47.6, yaw: -Math.PI / 2, ai: true, axis: 'x', dir: -1 },
    ];

    vehicleSpecs.forEach((vs, i) => {
      const rig =
        vs.kind === 'motorcycle'
          ? createMotorcycleRig(textures.contactShadow, this.isSoftwareGl, vs.color)
          : createCarRig(vs.kind, textures.contactShadow, this.isSoftwareGl, vs.color);
      rig.root.position.set(vs.x, 0, vs.z);
      rig.root.rotation.y = vs.yaw;
      this.scene.add(rig.root);
      this.vehicles.push({
        id: i + 1,
        rig,
        x: vs.x,
        y: 0,
        z: vs.z,
        vy: 0,
        yaw: vs.yaw,
        speed: vs.ai ? 11 + (i % 3) * 2.5 : 0,
        steerAngle: 0,
        leanAngle: 0,
        isAiTraffic: !!vs.ai,
        aiAxis: vs.axis || 'z',
        aiDir: vs.dir || 1,
      });
    });

    // Spawn Sidewalk Pedestrians
    const pedColors = [0x3b82f6, 0x10b981, 0xf97316, 0x8b5cf6, 0xec4899, 0x64748b];
    for (let i = 0; i < 10; i++) {
      const pRig = createPlayerRig(textures.contactShadow, false);
      pRig.applyOutfit({
        ...OUTFITS[0],
        jacketColor: pedColors[i % pedColors.length],
        pantsColor: 0x1f2937,
        shoeColor: 0xd1d5db,
      });
      const onZ = i % 2 === 0;
      const sideX = onZ ? (i % 4 === 0 ? -10.5 : 10.5) : -32 + i * 7;
      const sideZ = onZ ? -35 + i * 8 : i % 4 === 1 ? -10.5 : 10.5;
      pRig.root.position.set(sideX, 0.16, sideZ);
      this.scene.add(pRig.root);
      this.pedestrians.push({
        rig: pRig,
        x: sideX,
        z: sideZ,
        yaw: onZ ? 0 : Math.PI / 2,
        axis: onZ ? 'z' : 'x',
        dir: i % 3 === 0 ? -1 : 1,
        speed: 2.1 + (i % 3) * 0.4,
        walkPhase: Math.random() * 6,
        hitTimer: 0,
      });
    }

    // Tennis AI Opponent & Ball (positioned at Midtown Tennis Club (22, -22))
    this.tennisAiRig = createPlayerRig(textures.contactShadow, false);
    this.tennisAiRig.applyOutfit({
      id: 'tennis_ai',
      name: 'Pro',
      price: 0,
      jacketColor: 0xf8fafc,
      pantsColor: 0x1e3a8a,
      shoeColor: 0x22c55e,
      hatColor: 0xf8fafc,
      hasShades: true,
      speedBonus: 0,
    } as typeof OUTFITS[0]);
    this.tennisAiRig.setWeaponVisible('racket');
    this.tennisAiRig.root.position.set(22, 0.21, -30.5);
    this.tennisAiRig.root.rotation.y = 0;
    this.scene.add(this.tennisAiRig.root);

    this.tennisBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xd9f99d, emissive: 0xa3e635, emissiveIntensity: 0.35, roughness: 0.55 })
    );
    this.tennisBall.visible = false;
    this.scene.add(this.tennisBall);

    this.tennisBallShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false })
    );
    this.tennisBallShadow.rotation.x = -Math.PI / 2;
    this.tennisBallShadow.visible = false;
    this.scene.add(this.tennisBallShadow);

    // Pre-warm shaders once on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleContextRestored = () => {
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    this.audio.unlock();
    if (e.code === 'Escape' && (this.phase === 'paused' || this.phase === 'shop' || this.phase === 'store')) {
      this.togglePause();
      return;
    }
    if (!this.held.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.held.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };

  private handleBlur = () => {
    this.held.clear();
    this.justPressed.clear();
    this.mouseDown = false;
    this.draggingLook = false;
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    if (e.button === 0) {
      this.mouseDown = true;
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.justPressed.add('MouseLeft');
    } else if (e.button === 2) {
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.camYaw -= e.movementX * 0.0028;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * 0.0022, -0.15, 0.85);
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.camYaw -= dx * 0.0045;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0032, -0.15, 0.85);
    }
  };

  private handlePointerUp = () => {
    this.mouseDown = false;
    this.draggingLook = false;
  };

  // --- Public UI Controls ---

  public startGame() {
    this.audio.unlock();
    monetization.init();
    this.phase = 'playing';
    this.showToast('Welcome to Midtown NYC · Press [E] near cars, shops, or the tennis court');
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
    } else if (this.phase === 'shop') {
      this.phase = 'playing';
      this.activeShop = null;
    } else if (this.phase === 'store') {
      this.phase = 'playing';
    }
    this.held.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchShoot = false;
    this.touchJumpDrift = false;
    this.emitHud();
  }

  public closeShop() {
    this.activeShop = null;
    if (this.phase === 'shop') {
      this.phase = 'playing';
    }
    monetization.maybeShowInterstitial(this.adFree);
    this.emitHud();
  }

  public openStore() {
    if (this.phase === 'playing' || this.phase === 'shop') {
      this.activeShop = null;
      this.phase = 'store';
      this.held.clear();
      this.emitHud();
    }
  }

  public closeStore() {
    if (this.phase === 'store') {
      this.phase = 'playing';
      this.emitHud();
    }
  }

  public grantRewardedCash(amount: number) {
    this.cash += amount;
    this.audio.playCashChime();
    this.showToast(`Reward Earned! +$${amount.toLocaleString()} Cash`);
    this.emitHud();
  }

  public applyStorePurchase(cashAmount: number, grantsAdFree: boolean) {
    this.cash += cashAmount;
    if (grantsAdFree) this.adFree = true;
    this.audio.playCashChime();
    this.showToast(
      grantsAdFree
        ? `VIP Activated! Ads removed & +$${cashAmount.toLocaleString()}`
        : `Added +$${cashAmount.toLocaleString()} Cash!`
    );
    this.emitHud();
  }

  // --- Mobile Touch Control Hooks ---

  public setTouchMove(x: number, y: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setTouchRun(active: boolean) {
    this.touchRun = active;
  }

  public setTouchShoot(active: boolean) {
    if (active && !this.touchShoot) {
      this.justPressed.add('MouseLeft');
    }
    this.touchShoot = active;
  }

  public triggerJumpOrDrift(active: boolean) {
    if (active && !this.touchJumpDrift) {
      this.justPressed.add('Space');
    }
    this.touchJumpDrift = active;
  }

  public triggerInteract() {
    this.justPressed.add('KeyE');
  }

  public triggerHorn() {
    this.justPressed.add('KeyG');
  }

  public orbitCameraBy(dx: number, dy: number) {
    if (this.phase !== 'playing') return;
    this.camYaw -= dx * 0.0055;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, -0.15, 0.85);
  }

  public setMuted(mute: boolean) {
    this.audio.setMuted(mute);
    this.emitHud();
  }

  public setTimeOfDay(hour: number, autoCycle?: boolean) {
    this.weatherSystem.timeOfDay = ((hour % 24) + 24) % 24;
    if (autoCycle !== undefined) this.weatherSystem.autoCycleTime = autoCycle;
    this.emitHud();
  }

  public setAutoCycleTime(auto: boolean) {
    this.weatherSystem.autoCycleTime = auto;
    this.emitHud();
  }

  public setWeather(w: WeatherType, auto?: boolean) {
    this.weatherSystem.setWeather(w, true);
    if (auto !== undefined) this.weatherSystem.autoWeather = auto;
    this.emitHud();
  }

  public setAutoWeather(auto: boolean) {
    this.weatherSystem.autoWeather = auto;
    this.emitHud();
  }

  public selectWeapon(w: WeaponId) {
    if (w === 'unarmed' || (w !== 'racket' && this.ownedWeapons.has(w))) {
      this.equippedWeapon = w;
      this.playerRig.setWeaponVisible(w);
      this.emitHud();
    }
  }

  public teleportTo(target: TeleportTarget) {
    if (this.activeVehicle) {
      this.exitVehicle();
    }
    if (this.tennisActive) {
      this.exitTennis();
    }
    this.activeShop = null;
    this.phase = 'playing';

    switch (target) {
      case 'midtown':
        this.px = 0;
        this.pz = 8;
        this.pYaw = Math.PI;
        break;
      case 'armory':
        this.px = -7.5;
        this.pz = -22;
        this.pYaw = -Math.PI / 2;
        break;
      case 'boutique':
        this.px = -7.5;
        this.pz = 22;
        this.pYaw = -Math.PI / 2;
        break;
      case 'bodega':
        this.px = 7.5;
        this.pz = 22;
        this.pYaw = Math.PI / 2;
        break;
      case 'tennis':
        this.px = 11.4;
        this.pz = -22;
        this.pYaw = Math.PI / 2;
        break;
      case 'garage': {
        // Place player right next to nearest parked motorcycle or coupe
        this.px = -1.6;
        this.pz = -6.5;
        this.pYaw = -Math.PI / 2;
        break;
      }
    }
    this.py = this.getGroundHeight(this.px, this.pz);
    this.pvy = 0;
    this.camYaw = this.pYaw;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.showToast(`Arrived at ${target.charAt(0).toUpperCase() + target.slice(1)}`);
    this.emitHud();
  }

  public spawnPlayerVehicle(kind: VehicleKind) {
    // Reposition an idle vehicle of this kind smoothly right beside the player
    const candidate = this.vehicles.find((v) => !v.isAiTraffic && v.rig.kind === kind && v !== this.activeVehicle);
    if (!candidate) return;
    const angle = this.pYaw + Math.PI / 2;
    const sx = THREE.MathUtils.clamp(this.px + Math.sin(angle) * 3.6, -116, 116);
    const sz = THREE.MathUtils.clamp(this.pz + Math.cos(angle) * 3.6, -116, 116);
    candidate.x = sx;
    candidate.z = sz;
    candidate.y = 0;
    candidate.vy = 0;
    candidate.speed = 0;
    candidate.yaw = this.pYaw;
    candidate.rig.root.position.set(sx, 0, sz);
    candidate.rig.root.rotation.y = candidate.yaw;
    this.showToast(`${candidate.rig.name} delivered curbside`);
    this.emitHud();
  }

  public buyWeapon(id: Exclude<WeaponId, 'unarmed' | 'racket'>) {
    const spec = WEAPONS[id];
    if (this.ownedWeapons.has(id)) {
      // Buy ammo pack
      if (this.cash < spec.ammoPackPrice) {
        this.showToast('Not enough cash for ammo');
        return;
      }
      this.cash -= spec.ammoPackPrice;
      this.ammo[id] += spec.ammoPackAmount;
      this.audio.playCashChime();
      this.showToast(`+${spec.ammoPackAmount} ${spec.name} rounds`);
    } else {
      if (this.cash < spec.price) {
        this.showToast(`Need $${spec.price} for ${spec.name}`);
        return;
      }
      this.cash -= spec.price;
      this.ownedWeapons.add(id);
      this.ammo[id] += spec.ammoPackAmount;
      this.equippedWeapon = id;
      this.playerRig.setWeaponVisible(id);
      this.audio.playCashChime();
      this.showToast(`Purchased ${spec.name}`);
    }
    this.emitHud();
  }

  public buyOrEquipOutfit(id: string) {
    const item = OUTFITS.find((o) => o.id === id);
    if (!item) return;
    if (this.ownedOutfits.has(id)) {
      this.activeOutfitId = id;
      this.playerRig.applyOutfit(item);
      this.showToast(`Equipped ${item.name}`);
    } else {
      if (this.cash < item.price) {
        this.showToast(`Need $${item.price} for ${item.name}`);
        return;
      }
      this.cash -= item.price;
      this.ownedOutfits.add(id);
      this.activeOutfitId = id;
      this.playerRig.applyOutfit(item);
      this.audio.playCashChime();
      this.showToast(`Purchased & equipped ${item.name}`);
    }
    this.emitHud();
  }

  public buyBodegaItem(id: string) {
    const item = BODEGA_ITEMS.find((b) => b.id === id);
    if (!item) return;
    if (this.cash < item.price) {
      this.showToast(`Need $${item.price} for ${item.name}`);
      return;
    }
    this.cash -= item.price;
    this.health = Math.min(this.maxHealth, this.health + item.healAmount);
    this.armor = Math.min(100, this.armor + item.armorAmount);
    if (item.staminaBoost) this.stamina = 100;
    this.audio.playCashChime();
    this.showToast(`Enjoyed ${item.name}`);
    this.emitHud();
  }

  private showToast(msg: string) {
    this.toastMessage = msg;
    this.toastTimer = 3.2;
  }

  // --- Physics & Simulation Helpers ---

  private getGroundHeight(x: number, z: number): number {
    // Check stunt ramps first
    for (const r of this.city.ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const t = r.dirZ > 0 ? (z - r.minZ) / (r.maxZ - r.minZ) : (r.maxZ - z) / (r.maxZ - r.minZ);
        return THREE.MathUtils.clamp(t, 0, 1) * r.height;
      }
    }
    // Check city sidewalk blocks (centered at -66, -22, 22, 66 with half-size 14)
    const blockCenters = [-66, -22, 22, 66];
    for (const bx of blockCenters) {
      if (Math.abs(x - bx) <= 14) {
        for (const bz of blockCenters) {
          if (Math.abs(z - bz) <= 14) {
            return bx === 22 && bz === -22 && Math.abs(x - 22) <= 7.5 && Math.abs(z + 22) <= 12 ? 0.21 : 0.16;
          }
        }
      }
    }
    return 0;
  }

  private resolveCircleColliders(x: number, z: number, radius: number, colliders: BoxCollider[]): { x: number; z: number; hit: boolean } {
    let rx = THREE.MathUtils.clamp(x, -120, 125);
    let rz = THREE.MathUtils.clamp(z, -125, 125);
    let hit = false;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const closestX = THREE.MathUtils.clamp(rx, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(rz, c.minZ, c.maxZ);
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside box: push out along shallowest axis
          const dl = Math.abs(rx - c.minX);
          const dr = Math.abs(c.maxX - rx);
          const dt = Math.abs(rz - c.minZ);
          const db = Math.abs(c.maxZ - rz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) rx = c.minX - radius;
          else if (m === dr) rx = c.maxX + radius;
          else if (m === dt) rz = c.minZ - radius;
          else rz = c.maxZ + radius;
        }
      }
    }
    return { x: rx, z: rz, hit };
  }

  private enterVehicle(v: VehicleEntity) {
    this.activeVehicle = v;
    v.isAiTraffic = false;
    this.equippedWeapon = 'unarmed';
    this.playerRig.setWeaponVisible('unarmed');
    if (v.rig.kind === 'motorcycle') {
      // Attach player visibly seated on motorcycle
      v.rig.bodyGroup.add(this.playerRig.root);
      this.playerRig.root.position.set(0, -0.05, -0.25);
      this.playerRig.root.rotation.set(0.18, 0, 0);
      this.playerRig.root.visible = true;
      this.playerRig.leftLegPivot.rotation.set(-0.65, 0, -0.22);
      this.playerRig.rightLegPivot.rotation.set(-0.65, 0, 0.22);
      this.playerRig.leftArmPivot.rotation.set(-0.85, 0, 0.15);
      this.playerRig.rightArmPivot.rotation.set(-0.85, 0, -0.15);
    } else {
      this.playerRig.root.visible = false;
    }
    this.audio.playHorn();
    this.showToast(`Driving ${v.rig.name} · [Space] Drift · [E] Exit`);
    this.emitHud();
  }

  private exitVehicle() {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    this.activeVehicle = null;

    if (this.playerRig.root.parent !== this.scene) {
      this.scene.add(this.playerRig.root);
    }
    this.playerRig.root.visible = true;
    this.playerRig.root.rotation.set(0, this.pYaw, 0);
    this.playerRig.leftLegPivot.rotation.set(0, 0, 0);
    this.playerRig.rightLegPivot.rotation.set(0, 0, 0);
    this.playerRig.leftArmPivot.rotation.set(0, 0, 0);
    this.playerRig.rightArmPivot.rotation.set(0, 0, 0);

    // Step out on driver's left side
    const sideYaw = v.yaw - Math.PI / 2;
    const exitPos = this.resolveCircleColliders(
      v.x + Math.sin(sideYaw) * 2.1,
      v.z + Math.cos(sideYaw) * 2.1,
      0.45,
      this.city.colliders
    );
    this.px = exitPos.x;
    this.pz = exitPos.z;
    this.py = this.getGroundHeight(this.px, this.pz);
    this.pvy = 0;
    this.pYaw = v.yaw;
    this.emitHud();
  }

  private startTennis() {
    this.tennisActive = true;
    this.tennisPlayerPoints = 0;
    this.tennisAiPoints = 0;
    this.tennisWaitingServe = true;
    this.tennisLastHitter = 'player';
    this.tennisRally = 0;
    this.tennisStatus = 'Press [Click] or [Space] to Serve';

    this.px = 22;
    this.pz = -12.5;
    this.py = 0.21;
    this.pYaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.28;
    this.equippedWeapon = 'racket';
    this.playerRig.setWeaponVisible('racket');

    this.tennisBall.visible = true;
    this.tennisBallShadow.visible = true;
    this.tbPos.set(22.4, 1.3, -13.1);
    this.tbVel.set(0, 0, 0);
    this.showToast('Midtown Tennis Match! Move with WASD · Swing with Click or Space · [E] Leave');
    this.emitHud();
  }

  private exitTennis() {
    this.tennisActive = false;
    this.tennisBall.visible = false;
    this.tennisBallShadow.visible = false;
    this.equippedWeapon = 'unarmed';
    this.playerRig.setWeaponVisible('unarmed');
    this.px = 11.4;
    this.pz = -22;
    this.py = 0.16;
    monetization.maybeShowInterstitial(this.adFree);
    this.emitHud();
  }

  private spawnParticles(x: number, y: number, z: number, count: number, kind: 'spark' | 'water', speedScale = 1) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) break;
      const mesh = new THREE.Mesh(kind === 'water' ? this.waterGeo : this.sparkGeo, kind === 'water' ? this.waterMat : this.sparkMat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.5 + Math.random() * 4.5) * speedScale;
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: (kind === 'water' ? 5.5 + Math.random() * 4.5 : 2 + Math.random() * 4) * speedScale,
        vz: Math.sin(ang) * spd,
        life: kind === 'water' ? 0.95 : 0.42,
        maxLife: kind === 'water' ? 0.95 : 0.42,
        gravity: 14,
      });
    }
  }

  private fireWeapon() {
    if (this.equippedWeapon === 'unarmed' || this.equippedWeapon === 'racket') return;
    const spec = WEAPONS[this.equippedWeapon];
    if (this.ammo[this.equippedWeapon] <= 0) {
      this.showToast('Out of ammo! Visit 2nd Ave Armory');
      this.fireCooldown = 0.4;
      return;
    }

    this.ammo[this.equippedWeapon] -= 1;
    this.fireCooldown = 1 / spec.fireRate;
    this.muzzleTimer = 0.06;
    this.playerRig.muzzleFlash.visible = true;
    this.camShake = Math.min(0.35, this.camShake + (this.equippedWeapon === 'shotgun' ? 0.22 : 0.08));
    this.audio.playGunshot(this.equippedWeapon);

    // Aim along camera forward projected from player chest
    const origin = new THREE.Vector3(this.px, this.py + 1.32, this.pz);
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    // Align player yaw toward aim direction
    this.pYaw = Math.atan2(camDir.x, camDir.z);

    for (let p = 0; p < spec.pellets; p++) {
      const dir = camDir.clone();
      dir.x += (Math.random() - 0.5) * spec.spread;
      dir.y += (Math.random() - 0.5) * spec.spread * 0.6;
      dir.z += (Math.random() - 0.5) * spec.spread;
      dir.normalize();

      let hitDist = spec.range;
      let hitPos = origin.clone().addScaledVector(dir, hitDist);

      // Check destructibles
      for (const prop of this.city.destructibles) {
        if (prop.destroyed) continue;
        this._v1.set(prop.x, 0.7, prop.z).sub(origin);
        const proj = this._v1.dot(dir);
        if (proj > 0 && proj < hitDist) {
          this._v2.copy(origin).addScaledVector(dir, proj);
          const dSq = this._v2.distanceToSquared(this._v3.set(prop.x, 0.7, prop.z));
          if (dSq < 0.85) {
            hitDist = proj;
            hitPos.copy(this._v2);
            prop.hp -= spec.damage;
            this.spawnParticles(hitPos.x, hitPos.y, hitPos.z, prop.kind === 'hydrant' ? 12 : 6, prop.kind === 'hydrant' ? 'water' : 'spark');
            if (prop.hp <= 0) {
              prop.destroyed = true;
              prop.mesh.visible = false;
              prop.respawnTimer = 22;
              this.hitstopTimer = 0.035;
              if (prop.kind === 'crate') {
                const bonus = 65 + Math.floor(Math.random() * 60);
                this.cash += bonus;
                this.audio.playCashChime();
                this.showToast(`Supply Crate smashed · +$${bonus}`);
              } else {
                this.spawnParticles(prop.x, 0.4, prop.z, 26, 'water', 1.45);
                this.wantedLevel = Math.min(3, this.wantedLevel + 1);
                this.wantedDecayTimer = 18;
              }
            }
          }
        }
      }

      // Check building/collider ray intersection approximation
      const steps = 20;
      for (let s = 1; s <= steps; s++) {
        const d = (s / steps) * hitDist;
        const rx = origin.x + dir.x * d;
        const ry = origin.y + dir.y * d;
        const rz = origin.z + dir.z * d;
        if (ry <= 0.05) {
          hitDist = d;
          hitPos.set(rx, 0.05, rz);
          this.spawnParticles(rx, 0.1, rz, 4, 'spark', 0.6);
          break;
        }
        let stopped = false;
        for (const c of this.city.colliders) {
          if (rx >= c.minX && rx <= c.maxX && rz >= c.minZ && rz <= c.maxZ && ry <= c.maxY) {
            hitDist = d;
            hitPos.set(rx, ry, rz);
            this.spawnParticles(rx, ry, rz, 5, 'spark', 0.7);
            stopped = true;
            break;
          }
        }
        if (stopped) break;
      }

      const lineGeo = new THREE.BufferGeometry().setFromPoints([origin.clone().addScaledVector(dir, 0.6), hitPos]);
      const line = new THREE.Line(lineGeo, this.tracerMat);
      this.scene.add(line);
      this.tracers.push({ line, life: 0.065 });
    }
    this.emitHud();
  }

  // --- Main Frame Loop ---

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.phase === 'title') {
      this.updateTitleCamera(dt);
      this.updateAiTraffic(dt);
      this.updatePedestrians(dt);
      this.weatherSystem.update(dt, 0, 0, this.city, this.vehicles.map((v) => v.rig), () => {});
    } else if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.updatePlaying(dt);
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.justPressed.clear();

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateTitleCamera(dt: number) {
    this.titleOrbitAngle += dt * 0.14;
    const r = 56;
    const cx = Math.sin(this.titleOrbitAngle) * r;
    const cz = Math.cos(this.titleOrbitAngle) * r;
    this.camera.position.set(cx, 26, cz);
    this.camera.lookAt(-6, 8, -10);
  }

  private updatePlaying(dt: number) {
    // Pause shortcut
    if (this.justPressed.has('Escape')) {
      this.togglePause();
      return;
    }

    // Weapon hotkeys 1-4
    if (this.justPressed.has('Digit1') || this.justPressed.has('KeyQ')) this.selectWeapon('unarmed');
    if (this.justPressed.has('Digit2')) this.selectWeapon('pistol');
    if (this.justPressed.has('Digit3')) this.selectWeapon('smg');
    if (this.justPressed.has('Digit4')) this.selectWeapon('shotgun');

    // Toast timer
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    // Wanted decay
    if (this.wantedLevel > 0) {
      this.wantedDecayTimer -= dt;
      if (this.wantedDecayTimer <= 0) {
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
        this.wantedDecayTimer = 15;
      }
    }

    // Update Vehicles or Player on Foot
    if (this.activeVehicle) {
      this.updateDriving(dt);
    } else if (this.tennisActive) {
      this.updateTennis(dt);
    } else {
      this.updateOnFoot(dt);
    }

    // Update AI Traffic & Pedestrians & Pickups & Particles
    this.updateAiTraffic(dt);
    this.updatePedestrians(dt);
    this.updatePickupsAndProps(dt);
    this.updateParticlesAndTracers(dt);

    // Update Weather & Day-Night Cycle
    const focusX = this.activeVehicle ? this.activeVehicle.x : this.px;
    const focusZ = this.activeVehicle ? this.activeVehicle.z : this.pz;
    const { rainIntensity } = this.weatherSystem.update(
      dt,
      focusX,
      focusZ,
      this.city,
      this.vehicles.map((v) => v.rig),
      () => this.audio.playThunder()
    );

    const speedRatio = this.activeVehicle ? this.activeVehicle.speed / this.activeVehicle.rig.maxSpeed : 0;
    this.audio.updateAmbience(
      rainIntensity,
      speedRatio,
      this.activeVehicle?.rig.kind === 'motorcycle',
      !!this.activeVehicle
    );

    // Throttled HUD updates (~16Hz)
    this.hudTimer += dt;
    if (this.hudTimer >= 0.06) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateOnFoot(dt: number) {
    const keyFwd = (this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0) - (this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : 0);
    const keyRight = (this.held.has('KeyD') || this.held.has('ArrowRight') ? 1 : 0) - (this.held.has('KeyA') || this.held.has('ArrowLeft') ? 1 : 0);
    const moveFwd = THREE.MathUtils.clamp(keyFwd + this.touchMoveY, -1, 1);
    const moveRight = THREE.MathUtils.clamp(keyRight + this.touchMoveX, -1, 1);

    const hasMove = Math.abs(moveFwd) > 0.05 || Math.abs(moveRight) > 0.05;
    const wantsSprint =
      (this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.touchRun || Math.hypot(this.touchMoveX, this.touchMoveY) > 0.88) &&
      hasMove;
    const sprinting = wantsSprint && this.stamina > 2;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 16);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 14);
    }

    const outfit = OUTFITS.find((o) => o.id === this.activeOutfitId) || OUTFITS[0];
    const baseSpeed = sprinting ? 9.4 + outfit.speedBonus : 4.7 + outfit.speedBonus * 0.4;

    if (hasMove) {
      // Camera-relative movement direction on XZ
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      let vx = sinY * moveFwd - cosY * moveRight;
      let vz = cosY * moveFwd + sinY * moveRight;
      const len = Math.hypot(vx, vz) || 1;
      vx = (vx / len) * baseSpeed;
      vz = (vz / len) * baseSpeed;

      const resolved = this.resolveCircleColliders(this.px + vx * dt, this.pz + vz * dt, 0.42, this.city.colliders);
      this.px = resolved.x;
      this.pz = resolved.z;

      const targetYaw = Math.atan2(vx, vz);
      // Smooth shortest-angle rotation
      let diff = targetYaw - this.pYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pYaw += diff * Math.min(1, dt * 12);

      // Walk/Run animation
      const freq = sprinting ? 14 : 8.5;
      this.walkCycle += dt * freq;
      const swing = Math.sin(this.walkCycle) * (sprinting ? 0.85 : 0.48);
      this.playerRig.leftLegPivot.rotation.x = swing;
      this.playerRig.rightLegPivot.rotation.x = -swing;
      this.playerRig.leftArmPivot.rotation.x = -swing * 0.75;
      if (this.equippedWeapon === 'unarmed') {
        this.playerRig.rightArmPivot.rotation.x = swing * 0.75;
      }
      this.playerRig.hips.position.y = 0.9 + Math.abs(Math.cos(this.walkCycle)) * (sprinting ? 0.08 : 0.035);

      this.stepAccum += dt * (sprinting ? 3.2 : 1.9);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.audio.playFootstep(sprinting);
      }
    } else {
      this.playerRig.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLegPivot.rotation.x, 0, 12, dt);
      this.playerRig.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLegPivot.rotation.x, 0, 12, dt);
      this.playerRig.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArmPivot.rotation.x, 0, 12, dt);
      if (this.equippedWeapon === 'unarmed') {
        this.playerRig.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArmPivot.rotation.x, 0, 12, dt);
      }
      this.playerRig.hips.position.y = THREE.MathUtils.damp(this.playerRig.hips.position.y, 0.9, 12, dt);
    }

    // Aim arm pose if armed
    if (this.equippedWeapon !== 'unarmed' && this.equippedWeapon !== 'racket') {
      this.playerRig.rightArmPivot.rotation.x = -Math.PI / 2 + 0.15;
    }

    // Jump & Gravity
    const groundY = this.getGroundHeight(this.px, this.pz);
    if (this.justPressed.has('Space') && this.pGrounded) {
      this.pvy = 7.2;
      this.pGrounded = false;
    }
    this.pvy -= 20 * dt;
    this.py += this.pvy * dt;
    if (this.py <= groundY) {
      this.py = groundY;
      this.pvy = 0;
      this.pGrounded = true;
    }

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;

    // Weapon firing
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.playerRig.muzzleFlash.visible = false;
    }
    const wantsFire =
      this.equippedWeapon === 'smg'
        ? this.mouseDown || this.touchShoot || this.held.has('KeyF')
        : this.justPressed.has('MouseLeft') || this.justPressed.has('KeyF');
    if (wantsFire && this.fireCooldown <= 0 && this.equippedWeapon !== 'unarmed') {
      this.fireWeapon();
    }

    // Context Interaction Check (Nearest Vehicle, Shop, or Tennis Court)
    let prompt: string | null = null;
    let nearestVehicle: VehicleEntity | null = null;
    let bestVDist = 3.6;

    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestVDist) {
        bestVDist = d;
        nearestVehicle = v;
      }
    }

    if (nearestVehicle) {
      prompt = `[E] ${nearestVehicle.rig.kind === 'motorcycle' ? 'Ride' : 'Drive'} ${nearestVehicle.rig.name}`;
      if (this.justPressed.has('KeyE')) {
        this.enterVehicle(nearestVehicle);
        return;
      }
    } else {
      // Check Shops
      let enteredShop: ShopId | null = null;
      for (const s of this.city.shops) {
        const d = Math.hypot(s.x - this.px, s.z - this.pz);
        if (d <= s.radius) {
          prompt = `[E] Enter ${s.name}`;
          if (this.justPressed.has('KeyE')) {
            enteredShop = s.id;
          }
          break;
        }
      }
      if (enteredShop) {
        this.activeShop = enteredShop;
        this.phase = 'shop';
        this.held.clear();
        this.emitHud();
        return;
      }

      // Check Tennis Club Trigger
      const td = Math.hypot(this.city.tennisTrigger.x - this.px, this.city.tennisTrigger.z - this.pz);
      if (td <= this.city.tennisTrigger.radius) {
        prompt = `[E] Play Tennis at Midtown Club`;
        if (this.justPressed.has('KeyE')) {
          this.startTennis();
          return;
        }
      }
    }
    this.contextPrompt = prompt;

    // Smooth Third-Person Camera Follow + Subtle Sprint FOV widening
    const targetFov = sprinting ? 69 : 62;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();

    const camDist = 5.6;
    const targetCamX = this.px - Math.sin(this.camYaw) * Math.cos(this.camPitch) * camDist;
    const targetCamY = this.py + 1.85 + Math.sin(this.camPitch) * camDist;
    const targetCamZ = this.pz - Math.cos(this.camYaw) * Math.cos(this.camPitch) * camDist;

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, targetCamX, 12, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, Math.max(0.9, targetCamY), 12, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, targetCamZ, 12, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, this.px, 16, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, this.py + 1.35, 16, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, this.pz, 16, dt);

    this.applyCameraWithShake(dt);
  }

  private updateDriving(dt: number) {
    const v = this.activeVehicle!;
    if (this.justPressed.has('KeyE')) {
      this.exitVehicle();
      return;
    }
    if (this.justPressed.has('KeyG')) {
      this.audio.playHorn();
    }

    const keyThrottle = (this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0) - (this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : 0);
    const keySteer = (this.held.has('KeyA') || this.held.has('ArrowLeft') ? 1 : 0) - (this.held.has('KeyD') || this.held.has('ArrowRight') ? 1 : 0);
    const throttle = THREE.MathUtils.clamp(keyThrottle + this.touchMoveY, -1, 1);
    const steerInput = THREE.MathUtils.clamp(keySteer - this.touchMoveX, -1, 1);
    const handbrake = this.held.has('Space') || this.touchJumpDrift;

    if (throttle > 0) {
      v.speed += v.rig.accel * dt;
    } else if (throttle < 0) {
      v.speed -= (v.speed > 0 ? v.rig.accel * 1.45 : v.rig.accel * 0.6) * dt;
    } else {
      v.speed *= Math.exp(-1.8 * dt);
    }

    if (handbrake) {
      v.speed *= Math.exp(-3.8 * dt);
    }
    v.speed = THREE.MathUtils.clamp(v.speed, -v.rig.maxSpeed * 0.38, v.rig.maxSpeed);

    // Steering & Motorcycle lean kinematics
    const targetSteer = steerInput * 0.42;
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, 11, dt);
    for (const p of v.rig.frontWheelSteerPivots) {
      p.rotation.y = v.steerAngle;
    }

    const speedFactor = THREE.MathUtils.clamp(Math.abs(v.speed) / 8, 0, 1);
    const turnDir = v.speed >= -0.2 ? 1 : -1;
    const driftBoost = handbrake ? 1.35 : 1.0;
    v.yaw += steerInput * v.rig.turnSpeed * speedFactor * turnDir * driftBoost * dt;

    // Motorcycle leans smoothly into turns; cars get subtle suspension roll
    const targetLean =
      v.rig.kind === 'motorcycle'
        ? -steerInput * speedFactor * 0.42
        : steerInput * speedFactor * 0.045;
    v.leanAngle = THREE.MathUtils.damp(v.leanAngle, targetLean, 9, dt);
    v.rig.bodyGroup.rotation.z = v.leanAngle;

    // Spin wheels
    const wheelSpinDelta = (v.speed * dt) / 0.35;
    for (const w of v.rig.wheels) {
      w.rotation.x += wheelSpinDelta;
    }

    // Move & Collide
    const nextX = v.x + Math.sin(v.yaw) * v.speed * dt;
    const nextZ = v.z + Math.cos(v.yaw) * v.speed * dt;
    const radius = v.rig.kind === 'motorcycle' ? 0.85 : 1.55;
    const resolved = this.resolveCircleColliders(nextX, nextZ, radius, this.city.colliders);
    v.x = resolved.x;
    v.z = resolved.z;
    if (resolved.hit && Math.abs(v.speed) > 8) {
      this.camShake = Math.min(0.4, Math.abs(v.speed) * 0.01);
      v.speed *= -0.28;
    }

    // Stunt ramp vertical launch & gravity
    const groundY = this.getGroundHeight(v.x, v.z);
    if (v.y <= groundY + 0.05 && groundY > 0.3 && Math.abs(v.speed) > 12) {
      v.vy = Math.abs(v.speed) * 0.28;
    }
    v.vy -= 18 * dt;
    v.y += v.vy * dt;
    if (v.y <= groundY) {
      v.y = groundY;
      v.vy = 0;
    }

    v.rig.root.position.set(v.x, v.y, v.z);
    v.rig.root.rotation.y = v.yaw;

    this.px = v.x;
    this.py = v.y;
    this.pz = v.z;
    this.pYaw = v.yaw;
    this.contextPrompt = `[E] Exit ${v.rig.name} · [G] Horn`;

    // Chase Camera auto-aligns smoothly behind vehicle unless user drags
    if (!this.draggingLook) {
      let diff = v.yaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * Math.min(1, dt * 3.8);
    }

    const speedRatio = Math.min(1, Math.abs(v.speed) / v.rig.maxSpeed);
    const targetFov = 62 + speedRatio * 14;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    const dist = v.rig.kind === 'motorcycle' ? 5.8 : 7.8;
    const targetCamX = v.x - Math.sin(this.camYaw) * dist;
    const targetCamY = v.y + (v.rig.kind === 'motorcycle' ? 2.5 : 3.2) + Math.sin(this.camPitch) * 2.2;
    const targetCamZ = v.z - Math.cos(this.camYaw) * dist;

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, targetCamX, 10, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, Math.max(1.2, targetCamY), 10, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, targetCamZ, 10, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, v.x, 14, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, v.y + 1.1, 14, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, v.z, 14, dt);

    this.applyCameraWithShake(dt);
  }

  private updateTennis(dt: number) {
    if (this.justPressed.has('KeyE')) {
      this.exitTennis();
      return;
    }

    // Court bounds around (22, -22) -> player on south half Z in [-21.2, -11.8], X in [16.5, 27.5]
    const keyFwd = (this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0) - (this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : 0);
    const keyRight = (this.held.has('KeyD') || this.held.has('ArrowRight') ? 1 : 0) - (this.held.has('KeyA') || this.held.has('ArrowLeft') ? 1 : 0);
    const moveFwd = THREE.MathUtils.clamp(keyFwd + this.touchMoveY, -1, 1);
    const moveRight = THREE.MathUtils.clamp(keyRight + this.touchMoveX, -1, 1);

    const speed = 8.4;
    this.px = THREE.MathUtils.clamp(this.px + moveRight * speed * dt, 16.4, 27.6);
    this.pz = THREE.MathUtils.clamp(this.pz - moveFwd * speed * dt, -20.8, -11.5);
    this.py = 0.21;
    this.pYaw = Math.PI; // Facing North toward net & AI

    if (Math.abs(moveFwd) > 0.05 || Math.abs(moveRight) > 0.05) {
      this.walkCycle += dt * 13;
      const swing = Math.sin(this.walkCycle) * 0.65;
      this.playerRig.leftLegPivot.rotation.x = swing;
      this.playerRig.rightLegPivot.rotation.x = -swing;
    } else {
      this.playerRig.leftLegPivot.rotation.x = 0;
      this.playerRig.rightLegPivot.rotation.x = 0;
    }

    // Swing Racket with Click or Space
    if (this.playerSwingAnim > 0) {
      this.playerSwingAnim = Math.max(0, this.playerSwingAnim - dt * 5);
      this.playerRig.rightArmPivot.rotation.x = -Math.PI * 0.45 - Math.sin(this.playerSwingAnim * Math.PI) * 1.1;
    } else {
      this.playerRig.rightArmPivot.rotation.x = -0.35;
    }

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;

    const wantsSwing = this.justPressed.has('MouseLeft') || this.justPressed.has('Space');
    if (wantsSwing) {
      this.playerSwingAnim = 1;
      if (this.tennisWaitingServe) {
        this.tennisWaitingServe = false;
        this.tennisLastHitter = 'player';
        this.tennisBounceCount = 0;
        this.tennisRally = 1;
        this.tbPos.set(this.px + 0.35, 1.45, this.pz - 0.5);
        const aimX = (22 - this.px) * 0.45 + (Math.random() - 0.5) * 3.5;
        this.tbVel.set(aimX, 4.4, -15.5);
        this.tennisStatus = 'Rally On!';
        this.audio.playTennisHit(1.1);
      } else if (this.tennisLastHitter === 'ai') {
        const distToBall = Math.hypot(this.tbPos.x - this.px, this.tbPos.z - this.pz);
        if (distToBall < 3.4 && this.tbPos.z > -22.2) {
          this.tennisLastHitter = 'player';
          this.tennisBounceCount = 0;
          this.tennisRally += 1;
          // Aim based on horizontal movement key or across court
          const targetX = 22 + moveRight * 3.8 + (Math.random() - 0.5) * 1.6;
          const flightT = 1.05;
          this.tbVel.x = (targetX - this.tbPos.x) / flightT;
          this.tbVel.z = (-30.5 - this.tbPos.z) / flightT;
          this.tbVel.y = 5.4;
          this.tennisStatus = `Rally ${this.tennisRally}`;
          this.audio.playTennisHit(1.0);
        }
      }
    }

    // Ball Physics & AI Opponent
    if (this.tennisWaitingServe) {
      this.tbPos.set(this.px + 0.35, 1.2 + Math.sin(performance.now() * 0.005) * 0.12, this.pz - 0.45);
    } else {
      this.tbVel.y -= 11.2 * dt;
      this.tbPos.addScaledVector(this.tbVel, dt);

      // Court bounce (surface y = 0.21)
      if (this.tbPos.y <= 0.35) {
        this.tbPos.y = 0.35;
        this.tbVel.y = Math.abs(this.tbVel.y) * 0.78;
        this.tennisBounceCount += 1;
        this.audio.playTennisBounce();

        // Check out of bounds or double bounce
        const inCourtX = Math.abs(this.tbPos.x - 22) <= 5.8;
        const inCourtZ = this.tbPos.z >= -32.6 && this.tbPos.z <= -11.4;
        if ((!inCourtX || !inCourtZ) && this.tennisBounceCount === 1) {
          // Out! Point goes to receiver
          this.awardTennisPoint(this.tennisLastHitter === 'player' ? 'ai' : 'player', 'Out!');
        } else if (this.tennisBounceCount >= 2) {
          // Double bounce! Point goes to last hitter
          this.awardTennisPoint(this.tennisLastHitter, 'Winner!');
        }
      }

      // Net check at z = -22
      if (Math.abs(this.tbPos.z + 22) < 0.25 && this.tbPos.y < 1.12 && Math.abs(this.tbPos.x - 22) < 5.6) {
        this.awardTennisPoint(this.tennisLastHitter === 'player' ? 'ai' : 'player', 'Net!');
      }

      // AI Opponent tracks ball and returns
      const aiTargetX = THREE.MathUtils.clamp(this.tbPos.x, 17.5, 26.5);
      const aiX = this.tennisAiRig.root.position.x;
      const aiDx = aiTargetX - aiX;
      this.tennisAiRig.root.position.x += THREE.MathUtils.clamp(aiDx, -6.2 * dt, 6.2 * dt);

      if (this.tennisLastHitter === 'player' && this.tbPos.z < -28.2 && this.tbPos.z > -32.5) {
        const dAi = Math.hypot(this.tbPos.x - this.tennisAiRig.root.position.x, this.tbPos.z - this.tennisAiRig.root.position.z);
        if (dAi < 2.6) {
          this.tennisLastHitter = 'ai';
          this.tennisBounceCount = 0;
          this.tennisRally += 1;
          this.aiSwingAnim = 1;
          const returnTargetX = 22 + (Math.random() - 0.5) * 7.2;
          const returnTargetZ = -14.2 - Math.random() * 2.5;
          const flightT = 1.18;
          this.tbVel.x = (returnTargetX - this.tbPos.x) / flightT;
          this.tbVel.z = (returnTargetZ - this.tbPos.z) / flightT;
          this.tbVel.y = 5.8;
          this.audio.playTennisHit(0.95);
        }
      }

      // Missed deep behind baseline
      if (this.tbPos.z > -10 || this.tbPos.z < -34.5) {
        this.awardTennisPoint(this.tennisLastHitter, 'Point!');
      }
    }

    if (this.aiSwingAnim > 0) {
      this.aiSwingAnim = Math.max(0, this.aiSwingAnim - dt * 5);
      this.tennisAiRig.rightArmPivot.rotation.x = -Math.PI * 0.45 - Math.sin(this.aiSwingAnim * Math.PI) * 1.0;
    } else {
      this.tennisAiRig.rightArmPivot.rotation.x = -0.35;
    }

    this.tennisBall.position.copy(this.tbPos);
    this.tennisBallShadow.position.set(this.tbPos.x, 0.225, this.tbPos.z);

    this.contextPrompt = '[Click / Space] Swing · [E] Exit Court';

    // Elevated Tennis Broadcast-Behind-Player Camera
    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, 22 + (this.px - 22) * 0.45, 7, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, 5.8, 7, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, -7.2, 7, dt);
    this.camLook.set(22, 0.8, -22);
    this.applyCameraWithShake(dt);
  }

  private awardTennisPoint(winner: 'player' | 'ai', reason: string) {
    if (winner === 'player') {
      this.tennisPlayerPoints += 1;
      if (this.tennisPlayerPoints >= 4 && this.tennisPlayerPoints - this.tennisAiPoints >= 2) {
        this.tennisPlayerGames += 1;
        this.tennisPlayerPoints = 0;
        this.tennisAiPoints = 0;
        this.cash += 150;
        this.audio.playCashChime();
        this.tennisStatus = 'Game Won! +$150 Prize';
        this.showToast('You won the Tennis Game! +$150');
      } else {
        this.tennisStatus = `${reason} Your Point`;
      }
    } else {
      this.tennisAiPoints += 1;
      if (this.tennisAiPoints >= 4 && this.tennisAiPoints - this.tennisPlayerPoints >= 2) {
        this.tennisAiGames += 1;
        this.tennisPlayerPoints = 0;
        this.tennisAiPoints = 0;
        this.tennisStatus = 'Opponent Won Game';
      } else {
        this.tennisStatus = `${reason} Opponent Point`;
      }
    }
    this.tennisWaitingServe = true;
    this.tennisRally = 0;
    this.emitHud();
  }

  private updateAiTraffic(dt: number) {
    for (const v of this.vehicles) {
      if (!v.isAiTraffic) continue;

      // Brake smoothly if near player or player's vehicle
      const distToPlayer = Math.hypot(v.x - this.px, v.z - this.pz);
      const targetSpeed = distToPlayer < 10 ? 0 : 12.5;
      const curSpeed = THREE.MathUtils.damp(v.speed, targetSpeed, 4, dt);
      v.speed = curSpeed;

      if (v.aiAxis === 'z') {
        v.z += v.aiDir * curSpeed * dt;
        if (v.z > 105) v.z = -105;
        if (v.z < -105) v.z = 105;
        v.yaw = v.aiDir > 0 ? 0 : Math.PI;
      } else {
        v.x += v.aiDir * curSpeed * dt;
        if (v.x > 105) v.x = -105;
        if (v.x < -105) v.x = 105;
        v.yaw = v.aiDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }

      for (const w of v.rig.wheels) {
        w.rotation.x += (curSpeed * dt) / 0.35;
      }
      v.rig.root.position.set(v.x, 0, v.z);
      v.rig.root.rotation.y = v.yaw;
    }
  }

  private updatePedestrians(dt: number) {
    for (const ped of this.pedestrians) {
      ped.walkPhase += dt * 7.5;
      if (ped.axis === 'z') {
        ped.z += ped.dir * ped.speed * dt;
        if (ped.z > 76 || ped.z < -76) ped.dir = (ped.dir * -1) as 1 | -1;
        ped.yaw = ped.dir > 0 ? 0 : Math.PI;
      } else {
        ped.x += ped.dir * ped.speed * dt;
        if (ped.x > 76 || ped.x < -76) ped.dir = (ped.dir * -1) as 1 | -1;
        ped.yaw = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      const swing = Math.sin(ped.walkPhase) * 0.45;
      ped.rig.leftLegPivot.rotation.x = swing;
      ped.rig.rightLegPivot.rotation.x = -swing;
      ped.rig.leftArmPivot.rotation.x = -swing * 0.6;
      ped.rig.rightArmPivot.rotation.x = swing * 0.6;
      ped.rig.root.position.set(ped.x, 0.16, ped.z);
      ped.rig.root.rotation.y = ped.yaw;
    }
  }

  private updatePickupsAndProps(dt: number) {
    const t = performance.now() * 0.003;
    for (const p of this.city.pickups) {
      if (p.active) {
        p.mesh.rotation.y = t;
        p.mesh.position.y = 0.65 + Math.sin(t * 1.4) * 0.12;
        if (Math.hypot(p.x - this.px, p.z - this.pz) < 2.2) {
          p.active = false;
          p.mesh.visible = false;
          p.respawnTimer = 40;
          this.cash += p.amount;
          this.audio.playCashChime();
          this.showToast(`Picked up $${p.amount}`);
          this.emitHud();
        }
      } else {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.mesh.visible = true;
        }
      }
    }

    for (const d of this.city.destructibles) {
      if (d.destroyed) {
        d.respawnTimer -= dt;
        if (d.respawnTimer <= 0) {
          d.destroyed = false;
          d.hp = 35;
          d.mesh.visible = true;
        }
      }
    }
  }

  private updateParticlesAndTracers(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const scale = p.life / p.maxLife;
      p.mesh.scale.setScalar(scale);
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  private applyCameraWithShake(dt: number) {
    this.camera.position.copy(this.camPos);
    if (this.camShake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake;
      this.camShake *= Math.exp(-12 * dt);
    }
    this.camera.lookAt(this.camLook);
  }

  private getDistrictName(x: number, z: number): string {
    if (x > 6 && x < 38 && z < -6 && z > -38) return 'Midtown Tennis Club';
    if (x > 6 && x < 38 && z < -48) return 'Central Park Plaza';
    if (x < -6 && x > -38 && z < -6 && z > -38) return '2nd Ave Armory';
    if (x < -6 && x > -38 && z > 6 && z < 38) return 'SoHo Boutique';
    if (x > 6 && x < 38 && z > 6 && z < 38) return 'Midtown Bodega';
    if (x < -95) return 'Hudson Waterfront';
    return 'Midtown Manhattan';
  }

  private emitHud() {
    const blips: MinimapBlip[] = [
      { x: -9.4, z: -22, type: 'shop_armory' },
      { x: -9.4, z: 22, type: 'shop_boutique' },
      { x: 9.4, z: 22, type: 'shop_bodega' },
      { x: 22, z: -22, type: 'tennis' },
    ];
    for (const v of this.vehicles) {
      if (!v.isAiTraffic) {
        blips.push({ x: v.x, z: v.z, type: v.rig.kind });
      }
    }
    for (const c of this.city.pickups) {
      if (c.active) blips.push({ x: c.x, z: c.z, type: 'cash' });
    }

    this.onHudUpdate({
      phase: this.phase,
      cash: this.cash,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      armor: Math.round(this.armor),
      stamina: Math.round(this.stamina),
      wantedLevel: this.wantedLevel,
      equippedWeapon: this.equippedWeapon,
      ownedWeapons: Array.from(this.ownedWeapons),
      ammo: { ...this.ammo },
      ownedOutfits: Array.from(this.ownedOutfits),
      activeOutfitId: this.activeOutfitId,
      inVehicle: !!this.activeVehicle,
      vehicleKind: this.activeVehicle ? this.activeVehicle.rig.kind : null,
      vehicleName: this.activeVehicle ? this.activeVehicle.rig.name : '',
      speedMph: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 2.35) : 0,
      timeOfDay: this.weatherSystem.timeOfDay,
      autoCycleTime: this.weatherSystem.autoCycleTime,
      weather: this.weatherSystem.weather,
      autoWeather: this.weatherSystem.autoWeather,
      district: this.getDistrictName(this.px, this.pz),
      contextPrompt: this.contextPrompt,
      activeShop: this.activeShop,
      adFree: this.adFree,
      muted: this.audio.muted,
      tennis: {
        active: this.tennisActive,
        playerPoints: this.tennisPlayerPoints,
        aiPoints: this.tennisAiPoints,
        playerGames: this.tennisPlayerGames,
        aiGames: this.tennisAiGames,
        statusText: this.tennisStatus,
        rallyCount: this.tennisRally,
      },
      playerPos: { x: this.px, z: this.pz, yaw: this.pYaw },
      minimapBlips: blips,
      toastMessage: this.toastMessage,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.envRT?.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
