import * as THREE from 'three';
import { CityWorld } from './cityWorld';
import { VehicleRig } from './models';
import { WeatherType } from './types';

export class WeatherAndSkySystem {
  public timeOfDay = 16.8; // Start at golden late afternoon NYC!
  public autoCycleTime = true;
  public weather: WeatherType = 'clear';
  public autoWeather = true;

  private weatherTimer = 0;
  private wetness = 0; // 0 = dry, 1 = soaked reflective asphalt
  private lightningIntensity = 0;
  private nextLightningTimer = 4.5;
  private pendingThunderDelay = -1;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private bgColor = new THREE.Color(0x8bb6d9);

  // 3D Rain streaks
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private readonly rainCount = 950;
  private rainVelocities: Float32Array;

  // Sun/Moon visual orb
  private sunOrb: THREE.Mesh;

  // Scratch colors (zero GC in loop)
  private readonly _skyNight = new THREE.Color(0x090d1a);
  private readonly _skyDawn = new THREE.Color(0xd9806c);
  private readonly _skyDay = new THREE.Color(0x78b0e0);
  private readonly _skyDusk = new THREE.Color(0xc96c49);
  private readonly _skyOvercast = new THREE.Color(0x5b6775);
  private readonly _skyFog = new THREE.Color(0x98a4b3);
  private readonly _sunColorDay = new THREE.Color(0xfff1d6);
  private readonly _sunColorDusk = new THREE.Color(0xff8c52);
  private readonly _moonColor = new THREE.Color(0x7ba4d9);

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    this.fog = new THREE.FogExp2(0x8bb6d9, 0.0045);
    scene.fog = this.fog;
    scene.background = this.bgColor;

    // Warm/cool hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0x9cc8f5, 0x3b352d, 0.72);
    scene.add(this.hemiLight);

    // Primary Sun / Moon directional key light
    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.width = isSoftwareGl ? 512 : 2048;
    this.sunLight.shadow.mapSize.height = isSoftwareGl ? 512 : 2048;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Celestial orb
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(6.5, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff6db, fog: false })
    );
    scene.add(this.sunOrb);

    // Rain streak geometry (2 vertices per drop)
    this.rainPositions = new Float32Array(this.rainCount * 6);
    this.rainVelocities = new Float32Array(this.rainCount);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 70;
      const ry = Math.random() * 34;
      const rz = (Math.random() - 0.5) * 70;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.14;
      this.rainPositions[i * 6 + 4] = ry - 0.85;
      this.rainPositions[i * 6 + 5] = rz - 0.08;
      this.rainVelocities[i] = 28 + Math.random() * 14;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe2f7,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);
  }

  public setWeather(w: WeatherType, manual = true) {
    this.weather = w;
    if (manual) {
      this.weatherTimer = 0;
    }
  }

  public update(
    dt: number,
    focusX: number,
    focusZ: number,
    city: CityWorld,
    vehicles: VehicleRig[],
    onThunder: () => void
  ): { rainIntensity: number } {
    // 1. Advance Day-Night Clock (1 full day = ~3.5 minutes in auto mode)
    if (this.autoCycleTime) {
      this.timeOfDay = (this.timeOfDay + dt * 0.115) % 24;
    }

    // 2. Auto Weather Cycle (shifts smoothly every ~48 seconds)
    if (this.autoWeather) {
      this.weatherTimer += dt;
      if (this.weatherTimer > 48) {
        this.weatherTimer = 0;
        const order: WeatherType[] = ['clear', 'overcast', 'rain', 'storm', 'fog', 'clear'];
        const nextIdx = (order.indexOf(this.weather) + 1) % order.length;
        this.weather = order[nextIdx];
      }
    }

    // 3. Sun / Moon Angle & Sky Blending
    const hour = this.timeOfDay;
    const isDay = hour >= 6 && hour < 19.5;
    const sunProgress = THREE.MathUtils.clamp((hour - 6) / 13.5, 0, 1);
    const sunElevation = isDay ? Math.sin(sunProgress * Math.PI) : 0.42;
    const sunAzimuth = isDay ? (sunProgress - 0.5) * Math.PI * 0.92 : ((hour + 6) % 24) * 0.18;

    const sunDist = 115;
    const lx = focusX + Math.sin(sunAzimuth) * Math.cos(sunElevation * 1.1) * sunDist;
    const ly = Math.max(18, Math.sin(sunElevation * 1.28) * sunDist);
    const lz = focusZ + Math.cos(sunAzimuth) * 42;

    this.sunLight.position.set(lx, ly, lz);
    this.sunLight.target.position.set(focusX, 0, focusZ);
    this.sunLight.target.updateMatrixWorld();

    this.sunOrb.position.set(lx * 1.4, ly * 1.4, lz * 1.4);
    (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(isDay ? 0xfff5d4 : 0xdbeafe);
    this.sunOrb.visible = this.weather === 'clear' || !isDay;

    // Determine Sky Color & Night Factor (0 = bright noon, 1 = deep night)
    let nightFactor = 0;
    if (hour >= 20 || hour < 5) {
      nightFactor = 1;
      this.bgColor.copy(this._skyNight);
    } else if (hour >= 5 && hour < 7.5) {
      const t = (hour - 5) / 2.5;
      nightFactor = 1 - t;
      this.bgColor.copy(this._skyNight).lerp(this._skyDawn, Math.min(1, t * 1.6));
      if (t > 0.5) this.bgColor.lerp(this._skyDay, (t - 0.5) * 2);
    } else if (hour >= 17 && hour < 20) {
      const t = (hour - 17) / 3;
      nightFactor = t;
      this.bgColor.copy(this._skyDay).lerp(this._skyDusk, Math.min(1, t * 1.6));
      if (t > 0.55) this.bgColor.lerp(this._skyNight, (t - 0.55) / 0.45);
    } else {
      nightFactor = 0;
      this.bgColor.copy(this._skyDay);
    }

    // Weather atmosphere overrides
    const isRaining = this.weather === 'rain' || this.weather === 'storm';
    const rainIntensity = this.weather === 'storm' ? 1.0 : this.weather === 'rain' ? 0.68 : 0;
    const weatherDarken =
      this.weather === 'storm'
        ? 0.52
        : this.weather === 'rain'
        ? 0.36
        : this.weather === 'overcast'
        ? 0.28
        : this.weather === 'fog'
        ? 0.15
        : 0;

    if (this.weather === 'fog') {
      this.bgColor.lerp(this._skyFog, 0.72 * (1 - nightFactor * 0.5));
    } else if (weatherDarken > 0) {
      this.bgColor.lerp(this._skyOvercast, weatherDarken * (1 - nightFactor * 0.65));
    }

    // Lightning in storm
    if (this.weather === 'storm') {
      this.nextLightningTimer -= dt;
      if (this.nextLightningTimer <= 0) {
        this.lightningIntensity = 3.2;
        this.nextLightningTimer = 5 + Math.random() * 8;
        this.pendingThunderDelay = 0.25 + Math.random() * 0.45;
      }
    }
    if (this.pendingThunderDelay > 0) {
      this.pendingThunderDelay -= dt;
      if (this.pendingThunderDelay <= 0) {
        this.pendingThunderDelay = -1;
        onThunder();
      }
    }
    if (this.lightningIntensity > 0) {
      this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 9);
      this.bgColor.lerp(this._sunColorDay, Math.min(0.65, this.lightningIntensity * 0.25));
    }

    // Apply Fog Density
    const targetFog =
      this.weather === 'fog'
        ? 0.0145
        : this.weather === 'storm'
        ? 0.0088
        : this.weather === 'rain'
        ? 0.0068
        : this.weather === 'overcast'
        ? 0.0052
        : 0.0038;
    this.fog.density = THREE.MathUtils.damp(this.fog.density, targetFog, 2.0, dt);
    this.fog.color.copy(this.bgColor);

    // Light Colors & Intensities
    if (isDay) {
      const duskFactor = hour > 16.5 ? THREE.MathUtils.clamp((hour - 16.5) / 2.5, 0, 1) : hour < 7.5 ? 1 - (hour - 5.5) / 2 : 0;
      this.sunLight.color.copy(this._sunColorDay).lerp(this._sunColorDusk, THREE.MathUtils.clamp(duskFactor, 0, 1));
      const baseSun = 1.95 * (1 - weatherDarken * 0.65);
      this.sunLight.intensity = baseSun + this.lightningIntensity * 1.4;
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.82, 0.55, weatherDarken);
      this.hemiLight.color.setHex(0x9bc7f2).lerp(this._skyOvercast, weatherDarken);
    } else {
      this.sunLight.color.copy(this._moonColor);
      this.sunLight.intensity = 0.52 + this.lightningIntensity * 1.6;
      this.hemiLight.intensity = 0.36;
      this.hemiLight.color.setHex(0x2a3f66);
    }

    // 4. Wet Asphalt Surface Transitions (Reflective NYC Rain Look!)
    const targetWet = isRaining ? 1 : 0;
    this.wetness = THREE.MathUtils.damp(this.wetness, targetWet, isRaining ? 1.2 : 0.45, dt);
    city.roadMaterial.roughness = THREE.MathUtils.lerp(0.85, 0.16, this.wetness);
    city.roadMaterial.clearcoat = THREE.MathUtils.lerp(0.0, 0.88, this.wetness);
    city.roadMaterial.color.setRGB(
      1 - this.wetness * 0.24,
      1 - this.wetness * 0.22,
      1 - this.wetness * 0.18
    );

    // 5. Nighttime Building Windows, Neon Signs, Streetlamps & Vehicle Headlights
    const cityGlow = THREE.MathUtils.clamp(nightFactor * 1.25 + (isRaining ? 0.2 : 0), 0.08, 1.0);
    for (const bMat of city.buildingMaterials) {
      bMat.emissiveIntensity = cityGlow * 0.95;
    }
    city.lampBulbMaterial.emissiveIntensity = nightFactor > 0.35 ? 1.6 : 0.18;
    for (const pl of city.lampLights) {
      pl.intensity = nightFactor > 0.35 ? 18 * nightFactor : 0;
    }
    for (const nMat of city.neonSignMaterials) {
      nMat.emissiveIntensity = 0.45 + cityGlow * 0.75;
    }
    for (const v of vehicles) {
      const lightsOn = nightFactor > 0.35 || isRaining;
      v.headlightMat.emissiveIntensity = lightsOn ? 1.8 : 0.25;
      if (v.headlightSpot) {
        v.headlightSpot.intensity = lightsOn ? 16 : 0;
      }
    }

    // 6. Animate 3D Rain Streaks Around Focus
    this.rainLines.visible = isRaining;
    if (isRaining) {
      this.rainLines.position.set(focusX, 0, focusZ);
      const streakMult = this.weather === 'storm' ? 1.35 : 0.95;
      const windX = this.weather === 'storm' ? -4.5 : -1.4;
      const pos = this.rainPositions;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        const speed = this.rainVelocities[i] * streakMult;
        pos[idx] += windX * dt;
        pos[idx + 1] -= speed * dt;
        pos[idx + 2] -= 1.2 * dt;

        if (pos[idx + 1] < 0) {
          pos[idx] = (Math.random() - 0.5) * 70;
          pos[idx + 1] = 28 + Math.random() * 8;
          pos[idx + 2] = (Math.random() - 0.5) * 70;
        }
        pos[idx + 3] = pos[idx] + windX * 0.032;
        pos[idx + 4] = pos[idx + 1] - 0.95 * streakMult;
        pos[idx + 5] = pos[idx + 2] - 0.04;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    return { rainIntensity };
  }
}
