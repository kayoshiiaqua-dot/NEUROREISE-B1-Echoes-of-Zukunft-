
import * as THREE from "three";
import { CITIES, CURRICULUM, MAIN_QUESTS } from "./curriculum_data.js";

const LOW_POWER_RENDERING = window.matchMedia("(max-width: 760px), (pointer: coarse)").matches;
let EffectComposer, RenderPass, UnrealBloomPass, OutputPass;

if (!LOW_POWER_RENDERING) {
  const postProcessingModules = await Promise.all([
    import("three/addons/postprocessing/EffectComposer.js"),
    import("three/addons/postprocessing/RenderPass.js"),
    import("three/addons/postprocessing/UnrealBloomPass.js"),
    import("three/addons/postprocessing/OutputPass.js")
  ]);
  EffectComposer = postProcessingModules[0].EffectComposer;
  RenderPass = postProcessingModules[1].RenderPass;
  UnrealBloomPass = postProcessingModules[2].UnrealBloomPass;
  OutputPass = postProcessingModules[3].OutputPass;
}

const GRAPHICS_PRESETS = {
  low: { pixelRatio: 0.75, antialias: false, postProcessing: false, shadowMapSize: 512 },
  balanced: { pixelRatio: 1, antialias: false, postProcessing: false, shadowMapSize: 1024 },
  high: { pixelRatio: 1.5, antialias: true, postProcessing: true, shadowMapSize: 1536 },
  hd: { pixelRatio: 2.5, antialias: true, postProcessing: true, shadowMapSize: 2048 }
};

const SAVE_PREFIX = "neuroreiseB1_slot_";
const AUTOSAVE_KEY = "neuroreiseB1_autosave";

const CITY_ARTWORK = {
  berlin: { slug: "berlin", exploration: "berlin_exploration.webp (2).jpg" },
  frankfurt: { slug: "frankfurt" },
  freiburg: { slug: "freiburg" },
  hamburg: { slug: "hamburg" },
  koeln: { slug: "köln" },
  muenchen: { slug: "münchen" }
};

const NPC_ARTWORK = {
  mira: "npc_berlin_1. Dr. Mira Vogel — AI-Forscherin.png.png",
  jonas: "npc_berlin_Jonas Richter — Karriereberater.png.jpg",
  amelie: "npc_frankfurt_Amelie Schuster — Fintech-Unternehmerin.png.jpg",
  viktor: "npc_frankfurt_Viktor Hahn — Finanzberater.png.jpg",
  emma: "npc_freiburg_Emma Grün — Umweltforscherin.png.jpg",
  noahstein: "npc_freiburg_Noah Stein — Energieingenieur.png.jpg",
  erik: "npc_hamburg_Kapitän Erik Brandt — Hafenmeister.png.jpg",
  mila: "npc_hamburg_Mila Fischer — Logistikingenieurin.png.jpg",
  clara: "npc_köln_Clara Neumann — Journalistin.png.jpg",
  felix: "npc_köln_Felix Braun — Medienanalyst.png.jpg",
  leon: "npc_münchen_Leon Weber — Maschinenbauer.png.jpg",
  sophie: "npc_münchen_Sophie Adler — Robotik-Technikerin.png.png"
};

const TRANSPARENT_ART_CACHE = new Map();

const EFFECT_ARTWORK = {
  bossSpawn: "assets/effects/fx_boss_spawn.png.jpg",
  bossDefeat: "assets/effects/fx_boss_defeat.png.jpg",
  chest: "assets/effects/fx_chest_opening.png.jpg",
  crystalBurst: "assets/effects/fx_crystal_burst.png.jpg",
  crystalRestore: "assets/effects/fx_crystal_restore.png.jpg",
  damage: "assets/effects/fx_damage_flash.png.jpg",
  dash: "assets/effects/fx_durst.png.jpg",
  healing: "assets/effects/fx_healing.png.png",
  levelup: "assets/effects/fx_levelup.png.jpg",
  projectile: "assets/effects/fx_magic_projectile.png.jpg",
  portal: "assets/effects/fx_portal_activation.png.jpg",
  quest: "assets/effects/fx_quest_complete.png.png",
  shield: "assets/effects/fx_shield_barrier.png.jpg",
  xp: "assets/effects/fx_xp_absorption.png.jpg"
};

function cityBackgroundArtwork() {
  const city = CITY_ARTWORK[state.cityId];
  if (!city) return null;
  const file = state.exploreMode
    ? (city.exploration || `${city.slug}_exploration.webp.jpg`)
    : `${city.slug}_city.webp.jpg`;
  return `assets/backgrounds/${file}`;
}

function cityArenaArtwork() {
  const city = CITY_ARTWORK[state.cityId];
  return city ? `assets/boss arena/arena_${city.slug}.png.jpg` : null;
}

function cityBossArtwork() {
  const city = CITY_ARTWORK[state.cityId];
  return city ? `assets/bosses/boss_${city.slug}.png.jpg` : null;
}

function loadSceneArtwork(path, targetScene = scene) {
  if (!path || !targetScene) return;
  new THREE.TextureLoader().load(encodeURI(path), texture => {
    if (scene !== targetScene) {
      texture.dispose();
      return;
    }
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, depthWrite: false, fog: false });
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    backdrop.name = "sceneArtworkBackdrop";
    backdrop.renderOrder = -100;
    backdrop.frustumCulled = false;
    targetScene.add(backdrop);
    sceneArtworkBackdrop = backdrop;
  }, undefined, () => console.warn(`Scene artwork could not be loaded: ${path}`));
}

function updateSceneSky(color) {
  if (scene.background && scene.background.isColor) scene.background.setHex(color);
  scene.fog.color.setHex(color);
}

function prepareTransparentArtwork(path) {
  if (!TRANSPARENT_ART_CACHE.has(path)) {
    const prepared = new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(encodeURI(path), sourceTexture => {
        const image = sourceTexture.image;
        const sourceWidth = image.naturalWidth || image.width;
        const sourceHeight = image.naturalHeight || image.height;
        const scale = Math.min(1, 768 / Math.max(sourceWidth, sourceHeight));
        const width = Math.max(1, Math.round(sourceWidth * scale));
        const height = Math.max(1, Math.round(sourceHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.drawImage(image, 0, 0, width, height);

        const imageData = context.getImageData(0, 0, width, height);
        const pixels = imageData.data;
        const pixelCount = width * height;
        const visited = new Uint8Array(pixelCount);
        const queue = new Int32Array(pixelCount);
        let read = 0;
        let write = 0;

        const isBackdrop = index => {
          const offset = index * 4;
          const red = pixels[offset];
          const green = pixels[offset + 1];
          const blue = pixels[offset + 2];
          return Math.max(red, green, blue) - Math.min(red, green, blue) < 28;
        };

        const enqueue = index => {
          if (!visited[index] && isBackdrop(index)) {
            visited[index] = 1;
            queue[write++] = index;
          }
        };

        for (let x = 0; x < width; x++) {
          enqueue(x);
          enqueue((height - 1) * width + x);
        }
        for (let y = 1; y < height - 1; y++) {
          enqueue(y * width);
          enqueue(y * width + width - 1);
        }

        while (read < write) {
          const index = queue[read++];
          const x = index % width;
          if (x > 0) enqueue(index - 1);
          if (x + 1 < width) enqueue(index + 1);
          if (index >= width) enqueue(index - width);
          if (index + width < pixelCount) enqueue(index + width);
        }

        let minX = width;
        let minY = height;
        let maxX = -1;
        let maxY = -1;
        for (let index = 0; index < pixelCount; index++) {
          if (visited[index]) pixels[index * 4 + 3] = 0;
          else {
            const x = index % width;
            const y = Math.floor(index / width);
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
        }
        context.putImageData(imageData, 0, 0);

        let artworkCanvas = canvas;
        if (maxX >= minX && maxY >= minY) {
          const padding = 8;
          const cropX = Math.max(0, minX - padding);
          const cropY = Math.max(0, minY - padding);
          const cropWidth = Math.min(width, maxX + padding + 1) - cropX;
          const cropHeight = Math.min(height, maxY + padding + 1) - cropY;
          artworkCanvas = document.createElement("canvas");
          artworkCanvas.width = cropWidth;
          artworkCanvas.height = cropHeight;
          artworkCanvas.getContext("2d").drawImage(canvas, cropX, cropY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
        }

        sourceTexture.dispose();
        resolve({ canvas: artworkCanvas, aspect: artworkCanvas.width / artworkCanvas.height });
      }, undefined, reject);
    });

    TRANSPARENT_ART_CACHE.set(path, prepared);
    prepared.catch(() => TRANSPARENT_ART_CACHE.delete(path));
  }
  return TRANSPARENT_ART_CACHE.get(path);
}

function loadTransparentArtwork(path, onLoad, targetScene = scene) {
  if (!path || !targetScene) return;
  prepareTransparentArtwork(path).then(({ canvas, aspect }) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    if (scene !== targetScene) {
      texture.dispose();
      return;
    }
    onLoad(texture, aspect);
  }).catch(() => console.warn(`Game artwork could not be loaded: ${path}`));
}

function playArtworkEffect(effectName, position, size = 3.2, duration = 0.9) {
  const targetScene = scene;
  const path = EFFECT_ARTWORK[effectName];
  if (!targetScene || !path) return;

  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.position.copy(position);
  mesh.renderOrder = 8;
  targetScene.add(mesh);
  artworkEffects.push({ mesh, material, age: 0, duration, size });

  loadTransparentArtwork(path, (texture, aspect) => {
    if (mesh.parent !== targetScene) {
      texture.dispose();
      return;
    }
    material.map = texture;
    material.needsUpdate = true;
    mesh.scale.set(size * aspect, size, 1);
  }, targetScene);
}

function updateArtworkEffects(dt) {
  for (let index = artworkEffects.length - 1; index >= 0; index--) {
    const effect = artworkEffects[index];
    effect.age += dt;
    const progress = Math.min(1, effect.age / effect.duration);
    effect.mesh.quaternion.copy(camera.quaternion);
    effect.mesh.scale.multiplyScalar(1 + dt * 0.32);
    effect.material.opacity = Math.sin(progress * Math.PI) * 0.9;
    if (progress >= 1) {
      scene.remove(effect.mesh);
      effect.mesh.geometry.dispose();
      effect.material.dispose();
      artworkEffects.splice(index, 1);
    }
  }
}

// ============================================================================
// 0. ORIGINAL ANIME-FANTASY VECTOR SVG ICON LIBRARY (TANPA EMOJI)
// ============================================================================
const SVG_ICONS = {
  sword: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>`,
  skill: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.5 8.5 22 12 15.5 15.5 12 22 8.5 15.5 2 12 8.5 8.5 12 2"/></svg>`,
  burst: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/></svg>`,
  dash: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
  potion: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 2h4M12 2v4M8 6h8l2 5v8a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-8l2-5z"/></svg>`,
  book: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  boss: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l7 4v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-4z"/><path d="M9 11l3 3 3-3"/></svg>`,
  map: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="1 6 8 2 16 6 23 2 23 18 16 22 8 18 1 22 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>`,
  user: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6"/></svg>`,
  quest: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`,
  bag: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>`,
  trophy: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4a2 2 0 0 1-2-2V5h4M18 9h2a2 2 0 0 0 2-2V5h-4"/><path d="M6 4h12v6a6 6 0 0 1-12 0V4z"/><path d="M12 16v4M8 20h8"/></svg>`,
  save: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>`,
  settings: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"/></svg>`,
  exit: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  audio: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  compass: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  chat: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  lockon: `<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>`
};

function ico(name) {
  return SVG_ICONS[name] || SVG_ICONS.skill;
}

// ============================================================================
// 1. ITEM & 3D WEAPON CATALOG (8 KATEGORI RPG LENGKAP)
// ============================================================================
const ITEM_CATALOG = {
  astral_sword: {
    id: "astral_sword", name: "Astralklinge der Zukunft", category: "Weapon", weaponType: "sword",
    rarity: 5, atk: 34, element: "Electro", desc: "Einhändiges Lichtschwert der Traveller. Erhöht Angriffsgeschwindigkeit und Elektro-Resonanz."
  },
  chrono_claymore: {
    id: "chrono_claymore", name: "Chrono-Großschwert", category: "Weapon", weaponType: "claymore",
    rarity: 5, atk: 44, element: "Geo", desc: "Schweres Zweihandschwert mit hoher Durchschlagskraft gegen gepanzerte Grammatik-Golems."
  },
  lexikon_spear: {
    id: "lexikon_spear", name: "Lanze der Syntax", category: "Weapon", weaponType: "polearm",
    rarity: 4, atk: 30, element: "Anemo", desc: "Präziser Speer mit großer Reichweite und schnellen Stichkombinationen."
  },
  aether_bow: {
    id: "aether_bow", name: "Ätherbogen von Freiburg", category: "Weapon", weaponType: "bow",
    rarity: 4, atk: 28, element: "Cryo", desc: "Fernkampfbogen, der kristallisierte Eis-Pfeile über weite Distanzen abfeuert."
  },
  codex_catalyst: {
    id: "codex_catalyst", name: "B1-Sternenkodex", category: "Weapon", weaponType: "catalyst",
    rarity: 5, atk: 38, element: "Pyro", desc: "Schwebender arkaner Fokus für mächtige Elementar-Explosionen."
  },
  schutzamulett: {
    id: "schutzamulett", name: "Blume der Erkenntnis", category: "Artifact",
    rarity: 4, def: 8, desc: "Artefakt aus Berlin. Reduziert erlittenen Schaden im Kampf um 8 Punkte."
  },
  sprachtrank: {
    id: "sprachtrank", name: "Sprachtrank (Elixier)", category: "Potion",
    rarity: 3, heal: 50, desc: "Stellt sofort 50 HP und 25 Stamina wieder her."
  },
  apfelstrudel: {
    id: "apfelstrudel", name: "Münchner Apfelstrudel", category: "Food",
    rarity: 3, heal: 35, desc: "Traditionelles Gebäck. Regeneriert 35 HP."
  },
  sprachkristall: {
    id: "sprachkristall", name: "Resonanz-Kristall", category: "Material",
    rarity: 4, desc: "Seltenes Aufwertungsmaterial aus besiegten Syntax-Phantomen."
  },
  phantom_essenz: {
    id: "phantom_essenz", name: "Phantom-Essenz", category: "Monster Drop",
    rarity: 3, desc: "Hinterlassen von besiegten Monstern in den deutschen Zukunftsstädten."
  },
  portalschluessel: {
    id: "portalschluessel", name: "Stadtportal-Schlüssel", category: "Quest Item",
    rarity: 5, desc: "Ermöglicht den Zugang zu allen sechs Hauptstädten und Boss-Arenen."
  },
  gold_relikt: {
    id: "gold_relikt", name: "Antikes Reichs-Relikt", category: "Treasure",
    rarity: 5, desc: "Wertvoller Schatz aus verborgenen Truhen der Oberwelt."
  }
};

// ============================================================================
// 2. PROCEDURAL FANTASY AUDIO ENGINE (BGM PER KOTA + SFX RESPONSIF)
// ============================================================================
class FantasyAudioEngine {
  constructor() {
    this.ctx = null;
    this.bgmTimer = null;
    this.mode = "menu";
  }

  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }

    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  playTone(freq, duration = 0.35, type = "sine", vol = 0.08) {
    this.init();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      this.ctx.currentTime + duration
    );

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  startBgm(mode = "city") {
    this.mode = mode;

    if (this.bgmTimer) clearInterval(this.bgmTimer);

    const cityThemes = {
      berlin: [293.66, 369.99, 440.00, 587.33, 659.25, 587.33, 440.00, 369.99],
      frankfurt: [261.63, 329.63, 392.00, 493.88, 523.25, 493.88, 392.00, 329.63],
      freiburg: [329.63, 392.00, 493.88, 659.25, 587.33, 493.88, 392.00, 329.63],
      hamburg: [246.94, 293.66, 369.99, 440.00, 493.88, 440.00, 369.99, 293.66],
      koeln: [277.18, 329.63, 415.30, 554.37, 493.88, 415.30, 329.63, 277.18],
      muenchen: [293.66, 349.23, 440.00, 523.25, 587.33, 523.25, 440.00, 349.23]
    };

    const scales = {
      menu: [261.63, 329.63, 392.00, 493.88, 523.25, 392.00, 329.63, 293.66],
      city: cityThemes[state.cityId] || cityThemes.berlin,
      boss: [146.83, 174.61, 220.00, 233.08, 293.66, 233.08, 220.00, 174.61]
    };

    let step = 0;

    this.bgmTimer = setInterval(() => {
      if (!state.bgmEnabled) return;

      const notes = scales[this.mode] || scales.city;
      const note = notes[step % notes.length];

      this.playTone(
        note,
        this.mode === "boss" ? 0.28 : 0.65,
        this.mode === "boss" ? "triangle" : "sine",
        state.bgmVolume * 0.08
      );

      step++;
    }, this.mode === "boss" ? 310 : 560);
  }

  sfx(kind) {
    if (!state.sfxEnabled) return;

    const v = state.sfxVolume * 0.14;

    if (kind === "click") this.playTone(587.33, 0.12, "triangle", v);
    if (kind === "jump") this.playTone(440.00, 0.16, "sine", v);

    if (kind === "dash") {
      this.playTone(523.25, 0.10, "sine", v);
      setTimeout(() => this.playTone(783.99, 0.14, "triangle", v), 55);
    }

    if (kind === "door") {
      this.playTone(392.00, 0.14, "sine", v);
      setTimeout(() => this.playTone(523.25, 0.2, "sine", v), 90);
    }

    if (kind === "attack") {
      this.playTone(329.63, 0.11, "sawtooth", v);
      setTimeout(() => this.playTone(659.25, 0.20, "triangle", v), 65);
    }

    if (kind === "skill") {
      this.playTone(440.00, 0.14, "triangle", v);
      setTimeout(() => this.playTone(880.00, 0.25, "sine", v), 70);
    }

    if (kind === "burst") {
      [330, 494, 659, 988].forEach((f, i) =>
        setTimeout(() => this.playTone(f, 0.32, "sawtooth", v), i * 65)
      );
    }

    if (kind === "hit") {
      this.playTone(196.00, 0.14, "square", v * 1.1);
    }

    if (kind === "correct") {
      this.playTone(523.25, 0.18, "sine", v);
      setTimeout(() => this.playTone(659.25, 0.25, "sine", v), 110);
    }

    if (kind === "wrong") {
      this.playTone(185.00, 0.35, "sawtooth", v);
    }

    if (kind === "levelup") {
      [523, 659, 784, 1046].forEach((f, i) =>
        setTimeout(() => this.playTone(f, 0.28, "triangle", v), i * 110)
      );
    }
  }
}

const sound = new FantasyAudioEngine();

// ============================================================================
// 3. GAME STATE & MULTI-SLOT SAVE / LOAD SYSTEM
// ============================================================================
function createDefaultState(char = "Lena", subLang = "id") {
  return {
    character: char,
    subtitleLang: subLang,
    graphicsQuality: LOW_POWER_RENDERING ? "high" : "hd",
    fpsLimit: 60,
    shadows: !LOW_POWER_RENDERING,
    audioRate: 0.9,
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.6,
    sfxVolume: 0.8,
    camSensitivity: 0.005,
    camDistance: 8.2,
    timeOfDay: 10.5,
    weather: "clear",
    interiorRoom: null,
    hp: 120,
    maxHp: 120,
    stamina: 100,
    maxStamina: 100,
    burstEnergy: 60,
    maxBurstEnergy: 100,
    xp: 0,
    level: 1,
    skillPoints: 1,
    skills: { shield: 0, wisdom: 0, vitality: 0 },
    equipped: {
      weapon: char === "Noah" ? "chrono_claymore" : "astral_sword",
      amulet: "schutzamulett"
    },
    cityId: "berlin",
    exploreMode: false,
    playerPos: { x: 0, y: 0, z: 12 },
    solvedTotal: 0,
    phantomsDefeated: 0,
    schreibenPassed: false,
    defeatedBosses: [],
    openedChests: [],
    completedNpcQuests: [],
    tabProgress: {
      lesen: 0,
      hoeren: 0,
      grammatik: 0,
      wortschatz: 0,
      sprechen: 0,
      schreiben: 0
    },
    inventory: {
      astral_sword: 1,
      chrono_claymore: 1,
      lexikon_spear: 1,
      aether_bow: 1,
      codex_catalyst: 1,
      schutzamulett: 1,
      sprachtrank: 3,
      apfelstrudel: 2,
      sprachkristall: 2,
      phantom_essenz: 0,
      portalschluessel: 1,
      gold_relikt: 0
    },
    savedAt: new Date().toLocaleString("de-DE")
  };
}

let state = createDefaultState();

try {
  const auto = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || "null");
  if (auto) state = { ...state, ...auto };
} catch {}

function saveGame(slot = null) {
  if (playerObj && !state.interiorRoom) {
    state.playerPos = {
      x: Number(playerObj.position.x.toFixed(2)),
      y: 0,
      z: Number(playerObj.position.z.toFixed(2))
    };
  }

  state.savedAt = new Date().toLocaleString("de-DE");
  localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(state));

  if (slot !== null) {
    localStorage.setItem(SAVE_PREFIX + slot, JSON.stringify(state));
    toast(`Spielstand in Slot ${slot} gespeichert!`);
  }
}

function loadGame(slot = null) {
  const key = slot !== null ? SAVE_PREFIX + slot : AUTOSAVE_KEY;

  try {
    const data = JSON.parse(localStorage.getItem(key) || "null");

    if (!data) {
      toast("Kein Spielstand in diesem Slot gefunden.");
      return false;
    }

    state = { ...createDefaultState(), ...data };
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// 4. CHARACTER PORTRAITS, VOICE & PROGRESSION
// ============================================================================
function avatarMarkup(character, size = "menu") {
  const safeCharacter = character === "Noah" ? "noah" : "lena";
  const sizeClass = size === "hud" ? "avatar-hud" : "avatar-menu";

  return `<img class="avatar-art ${sizeClass}" src="assets/characters/${safeCharacter}.png.jpg" alt="${character}" draggable="false">`;
}

function speakGermanWithSubtitle(germanText, transMap = {}) {
  const bar = document.querySelector("#subtitleBar");
  if (bar) {
    const lang = state.subtitleLang;
    const subText = lang === "id" ? (transMap.id || "") : lang === "en" ? (transMap.en || "") : "";
    bar.innerHTML = `<div class="sub-de">${ico("audio")} ${germanText}</div>${subText ? `<div class="sub-trans">${subText}</div>` : ""}`;
    bar.style.display = "block";
    clearTimeout(bar._timer);
    bar._timer = setTimeout(() => { bar.style.display = "none"; }, Math.max(4500, germanText.length * 65));
  }
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(germanText);
    u.lang = "de-DE";
    u.rate = state.audioRate;
    speechSynthesis.speak(u);
  }
}

function triggerScreenPulse(colorRgba = "rgba(56, 189, 248, 0.38)") {
  const div = document.createElement("div");
  div.className = "screen-pulse-fx";
  div.style.boxShadow = `inset 0 0 90px ${colorRgba}`;
  document.body.append(div);
  setTimeout(() => div.remove(), 660);
}

function spawnFloatingText(worldPos, text, kind = "") {
  if (!camera) return;
  const v = worldPos.clone().project(camera);
  if (v.z > 1) return;
  const sx = (v.x * 0.5 + 0.5) * innerWidth;
  const sy = (-v.y * 0.5 + 0.5) * innerHeight;
  const el = document.createElement("div");
  el.className = `floating-dmg ${kind}`;
  el.style.left = `${sx}px`;
  el.style.top = `${sy}px`;
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 960);
}

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

function addXp(amount) {
  const bonus = Math.round(amount * (1 + state.skills.wisdom * 0.15));
  state.xp += bonus;
  const newLevel = Math.floor(state.xp / 150) + 1;
  if (newLevel > state.level) {
    if (playerObj) playArtworkEffect("levelup", playerObj.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 3.2, 1.1);
    state.level = newLevel;
    state.skillPoints += 1;
    state.maxHp += 15 + state.skills.vitality * 6;
    state.hp = state.maxHp;
    state.stamina = state.maxStamina;
    sound.sfx("levelup");
    triggerScreenPulse("rgba(250, 204, 21, 0.55)");
    toast(`LEVEL UP! Level ${state.level} (+1 Skillpunkt)`);
  } else {
    if (playerObj) playArtworkEffect("xp", playerObj.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 2.4, 0.75);
    triggerScreenPulse("rgba(56, 189, 248, 0.35)");
  }
  saveGame();
  updateHud();
}

function damagePlayer(rawDmg) {
  const amuletDef = state.equipped.amulet ? (ITEM_CATALOG[state.equipped.amulet]?.def || 6) : 0;
  const reduction = state.skills.shield * 3 + amuletDef;
  const dmg = Math.max(5, rawDmg - reduction);
  state.hp = Math.max(0, state.hp - dmg);
  sound.sfx("wrong");
  if (playerObj) {
    const effectPosition = playerObj.position.clone().add(new THREE.Vector3(0, 1.35, 0));
    playArtworkEffect("damage", effectPosition, 2.8, 0.55);
    if (reduction > 0) playArtworkEffect("shield", effectPosition, 3.1, 0.7);
  }
  triggerScreenPulse("rgba(251, 113, 133, 0.55)");
  if (playerRig) playerRig.hurtTimer = 0.35;
  if (playerObj) spawnFloatingText(playerObj.position.clone().add(new THREE.Vector3(0, 2.3, 0)), `-${dmg} HP`, "crit");
  if (state.hp === 0) {
    if (playerRig) playerRig.deathTimer = 1.4;
    toast("Deine HP sind auf 0 gefallen! Lexi belebt dich wieder.");
    state.hp = Math.round(state.maxHp * 0.7);
  }
  saveGame();
  updateHud();
  return dmg;
}

// ============================================================================
// 5. MAIN MENU & MODALS (100% VECTOR SVG ICONS)
// ============================================================================
// 5. MAIN MENU & MODALS (100% VECTOR SVG ICONS)
// ============================================================================
function home() {
  cleanupWorld();
  const hasAuto = !!localStorage.getItem(AUTOSAVE_KEY);

  document.querySelector("#app").innerHTML = `
    <main class="main-menu">
      <section class="menu-shell">
        <p class="eyebrow">DEUTSCH B1 3D OPEN-WORLD ACTION-RPG</p>
        <h1 class="game-title">NEUROREISE <span>B1</span></h1>
        <p class="subtitle-hero">Echoes of Zukunft</p>
        <p class="intro">Wähle deinen Traveller (Lena oder Noah), erkunde sechs deutsche Zukunftsstädte in 3D mit Lexi, kämpfe mit 3D-Waffen & Elementarkräften, meistere alle B1-Kompetenzen und besiege die Stadt-Bosse!</p>

        <div class="traveller-select-grid">
          <div class="traveller-card ${state.character === "Lena" ? "active" : ""}" id="pick-Lena">
            <span class="traveller-badge">Travellerin</span>
            <div class="traveller-avatar-box">${avatarMarkup("Lena")}</div>
            <strong>Lena</strong>
            <small style="color:var(--text-muted)">Astral-Entdeckerin</small>
          </div>
          <div class="traveller-card ${state.character === "Noah" ? "active" : ""}" id="pick-Noah">
            <span class="traveller-badge">Traveller</span>
            <div class="traveller-avatar-box">${avatarMarkup("Noah")}</div>
            <strong>Noah</strong>
            <small style="color:var(--text-muted)">Chrono-Kämpfer</small>
          </div>
        </div>

        <div class="menu-actions">
          <button class="game-button primary" id="btnNew">${ico("skill")} Neues Spiel</button>
          <button class="game-button" id="btnCont" ${!hasAuto ? "disabled" : ""}>${ico("dash")} Fortsetzen (Lv.${state.level})</button>
          <button class="game-button" id="btnLoad">${ico("save")} Spiel laden</button>
          <button class="game-button" id="btnSettings">${ico("settings")} Einstellungen</button>
          <button class="game-button" id="btnGuide">${ico("book")} Spielanleitung</button>
          <button class="back-button" id="btnQuit">${ico("exit")} Spiel verlassen</button>
        </div>
        <p class="version">3D CEL-SHADED OPEN-WORLD ACTION-RPG · VERSION 2.1.0 · VOICE: DEUTSCH (DE-DE)</p>
      </section>
    </main>
    <div id="subtitleBar" class="subtitle-bar"></div>
  `;

  ["Lena", "Noah"].forEach(name => {
    document.querySelector(`#pick-${name}`).onclick = () => {
      state.character = name;
      state.equipped.weapon = name === "Noah" ? "chrono_claymore" : "astral_sword";
      sound.sfx("click");
      home();
    };
  });

  document.querySelector("#btnNew").onclick = () => {
    sound.sfx("click");
    state = {
      ...createDefaultState(state.character, state.subtitleLang),
      graphicsQuality: state.graphicsQuality,
      fpsLimit: state.fpsLimit,
      shadows: state.shadows
    };
    saveGame();
    startWorld();
    speakGermanWithSubtitle(
      "Willkommen in Neuroreise B1! Erkunde die 3D-Stadt, sprich mit den Bewohnern und lerne Deutsch.",
      {
        id: "Selamat datang di Neuroreise B1! Jelajahi kota 3D, bicaralah dengan penduduk, dan pelajari bahasa Jerman.",
        en: "Welcome to Neuroreise B1! Explore the 3D city, talk to residents, and learn German."
      }
    );
  };

  document.querySelector("#btnCont").onclick = () => {
    sound.sfx("click");
    if (loadGame(null)) startWorld();
  };

  document.querySelector("#btnLoad").onclick = () => {
    sound.sfx("click");
    openSaveLoadModal(false);
  };

  document.querySelector("#btnSettings").onclick = () => {
    sound.sfx("click");
    showSettingsModal();
  };

  document.querySelector("#btnGuide").onclick = () => {
    sound.sfx("click");
    showGuideModal();
  };

  document.querySelector("#btnQuit").onclick = () => {
    if (confirm("Möchtest du NEUROREISE B1 wirklich verlassen?")) {
      sound.sfx("click");
      document.querySelector("#app").innerHTML = `
        <main class="main-menu">
          <section class="menu-shell">
            <h2>Auf Wiedersehen, Traveller!</h2>
            <p class="intro">Dein Fortschritt wurde sicher gespeichert.</p>
            <button class="game-button primary" onclick="location.reload()">Spiel neu starten</button>
          </section>
        </main>
      `;
    }
  };
}

function openSaveLoadModal(allowSave = true) {
  const o = document.createElement("div");
  o.className = "dialog-overlay";

  const slots = [1, 2, 3].map(s => {
    const raw = JSON.parse(localStorage.getItem(SAVE_PREFIX + s) || "null");
    return { slot: s, data: raw };
  });

  o.innerHTML = `
    <div class="dialog" style="max-width:640px;">
      <h2>${ico("save")} Spielstand speichern / laden</h2>
      <div class="grid-cards">
        ${slots.map(s => `
          <div class="rpg-card">
            <strong>Slot ${s.slot}</strong>
            ${s.data ? `
              <small style="color:var(--cyan)">${s.data.character} · Level ${s.data.level}</small>
              <small>${CITIES[s.data.cityId]?.name || "Berlin"}</small>
              <small style="color:var(--text-muted)">${s.data.savedAt}</small>
            ` : `<small style="color:var(--text-muted)">— Leer —</small>`}
            <div style="display:flex; gap:6px; margin-top:6px;">
              ${allowSave ? `<button class="game-button primary" data-save="${s.slot}">Speichern</button>` : ""}
              <button class="game-button" data-load="${s.slot}" ${!s.data ? "disabled" : ""}>Laden</button>
            </div>
          </div>
        `).join("")}
      </div>
      <button class="back-button" id="closeSlotModal" style="margin-top:12px;">Schließen</button>
    </div>
  `;

  document.body.append(o);

  o.querySelectorAll("[data-save]").forEach(b => b.onclick = () => {
    saveGame(Number(b.dataset.save));
    o.remove();
  });

  o.querySelectorAll("[data-load]").forEach(b => b.onclick = () => {
    if (loadGame(Number(b.dataset.load))) {
      o.remove();
      startWorld();
      toast(`Spielstand Slot ${b.dataset.load} geladen!`);
    }
  });

  o.querySelector("#closeSlotModal").onclick = () => o.remove();
}

function showGuideModal() {
  const o = document.createElement("div");
  o.className = "dialog-overlay";

  o.innerHTML = `
    <div class="dialog">
      <h2>${ico("book")} Spielanleitung · Action-RPG Steuerung</h2>
      <p style="line-height:1.6;">
        <b>W A S D / Pfeiltasten:</b> Bewegen &nbsp;|&nbsp;
        <b>Shift:</b> Sprint &nbsp;|&nbsp;
        <b>Space:</b> Sprung<br>

        <b>F / Linksklick:</b> 3-Hit Kombo-Angriff (Gedrückt halten für Charged Attack)<br>

        <b>1:</b> Elemental Skill &nbsp;|&nbsp;
        <b>R / 2:</b> Elemental Burst (Ultimate)<br>

        <b>Q:</b> Dodge / Phasen-Dash &nbsp;|&nbsp;
        <b>Tab:</b> Enemy Lock-On &nbsp;|&nbsp;
        <b>H:</b> Sprachtrank<br>

        <b>E:</b> NPC-Dialog & Quests, Gebäude betreten, Schatztruhen öffnen, Boss-Arena starten.<br>
        <b>Smartphone:</b> Mit dem virtuellen Joystick bewegen und die Touch-Tasten für Aktionen nutzen.<br>
        <b>Esc:</b> Dialog schließen oder mit gespeichertem Fortschritt zum Hauptmenü zurückkehren.
      </p>

      <button class="game-button primary" id="closeGuide" style="margin-top:12px;">
        Verstanden
      </button>
    </div>
  `;

  document.body.append(o);
  o.querySelector("#closeGuide").onclick = () => o.remove();
}

function showSettingsModal() {
  const o = document.createElement("div");
  o.className = "dialog-overlay";

  o.innerHTML = `
    <div class="dialog" style="max-width:560px;">
      <h2>${ico("settings")} Einstellungen</h2>

      <p>
        <b>Subtitle-Sprache (Voice immer Deutsch de-DE):</b><br>
        <select id="setSub" style="width:100%; margin-top:4px;">
          <option value="id" ${state.subtitleLang === "id" ? "selected" : ""}>
            Bahasa Indonesia (Subtitle ID + Voice DE)
          </option>
          <option value="en" ${state.subtitleLang === "en" ? "selected" : ""}>
            English (Subtitle EN + Voice DE)
          </option>
          <option value="default" ${state.subtitleLang === "default" ? "selected" : ""}>
            Deutsch Only
          </option>
        </select>
      </p>

      <p style="margin-top:10px;">
        <b>Tageszeit:</b><br>
        <select id="setTime" style="width:100%; margin-top:4px;">
          <option value="10.5" ${state.timeOfDay >= 7 && state.timeOfDay < 16 ? "selected" : ""}>Tag (10:30)</option>
          <option value="17.5" ${state.timeOfDay >= 16 && state.timeOfDay < 19.5 ? "selected" : ""}>Abend (17:30)</option>
          <option value="22.0" ${state.timeOfDay >= 19.5 || state.timeOfDay < 6 ? "selected" : ""}>Nacht (22:00)</option>
        </select>
      </p>

      <p style="margin-top:10px;">
        <b>Wetter:</b><br>
        <select id="setWeather" style="width:100%; margin-top:4px;">
          <option value="clear" ${state.weather === "clear" ? "selected" : ""}>Klarer Himmel</option>
          <option value="rain" ${state.weather === "rain" ? "selected" : ""}>Regen</option>
          <option value="fog" ${state.weather === "fog" ? "selected" : ""}>Nebel</option>
        </select>
      </p>

      <p style="margin-top:10px;">
        <b>Grafikqualität:</b><br>
        <select id="setGraphics" style="width:100%; margin-top:4px;">
          <option value="low" ${state.graphicsQuality === "low" ? "selected" : ""}>Niedrig · maximale Leistung</option>
          <option value="balanced" ${state.graphicsQuality === "balanced" ? "selected" : ""}>Mittel</option>
          <option value="high" ${state.graphicsQuality === "high" ? "selected" : ""}>Hoch</option>
          <option value="hd" ${state.graphicsQuality === "hd" ? "selected" : ""}>HD · höchste Auflösung</option>
        </select>
        <small style="color:var(--text-muted);">HD benötigt mehr Leistung und Akku.</small>
      </p>

      <p style="margin-top:10px;">
        <b>FPS-Limit:</b><br>
        <select id="setFps" style="width:100%; margin-top:4px;">
          <option value="30" ${Number(state.fpsLimit) === 30 ? "selected" : ""}>30 FPS · Energiesparen</option>
          <option value="45" ${Number(state.fpsLimit) === 45 ? "selected" : ""}>45 FPS</option>
          <option value="60" ${Number(state.fpsLimit) === 60 ? "selected" : ""}>60 FPS</option>
          <option value="90" ${Number(state.fpsLimit) === 90 ? "selected" : ""}>90 FPS</option>
          <option value="120" ${Number(state.fpsLimit) === 120 ? "selected" : ""}>120 FPS</option>
          <option value="0" ${Number(state.fpsLimit) === 0 ? "selected" : ""}>Maximal · so viel wie das Gerät schafft</option>
        </select>
      </p>

      <p style="margin-top:10px;">
        <label>
          <input type="checkbox" id="setShadows" ${state.shadows ? "checked" : ""}>
          Schatten aktivieren
        </label>
      </p>

      <p style="margin-top:10px;">
        <b>Kamera-Distanz (${state.camDistance}m) & Sensitivität:</b><br>
        <input type="range" id="setCamDist" min="5" max="14" step="0.5" value="${state.camDistance}" style="width:100%;">
        <input type="range" id="setCamSens" min="0.002" max="0.012" step="0.001" value="${state.camSensitivity}" style="width:100%; margin-top:6px;">
      </p>

      <p style="display:flex; gap:16px; margin-top:10px;">
        <label>
          <input type="checkbox" id="setBgm" ${state.bgmEnabled ? "checked" : ""}>
          Musik (BGM)
        </label>
        <label>
          <input type="checkbox" id="setSfx" ${state.sfxEnabled ? "checked" : ""}>
          Soundeffekte (SFX)
        </label>
      </p>

      <div style="display:flex; gap:10px; margin-top:14px;">
        <button class="game-button primary" id="saveSet">Speichern</button>
        <button class="back-button" id="cancelSet">Schließen</button>
      </div>
    </div>
  `;
  document.body.append(o);

  o.querySelector("#saveSet").onclick = () => {
    state.subtitleLang = o.querySelector("#setSub").value;
    state.timeOfDay = Number(o.querySelector("#setTime").value);
    state.weather = o.querySelector("#setWeather").value;
    state.graphicsQuality = o.querySelector("#setGraphics").value;
    state.fpsLimit = Number(o.querySelector("#setFps").value);
    state.shadows = o.querySelector("#setShadows").checked;
    state.camDistance = Number(o.querySelector("#setCamDist").value);
    state.camSensitivity = Number(o.querySelector("#setCamSens").value);
    state.bgmEnabled = o.querySelector("#setBgm").checked;
    state.sfxEnabled = o.querySelector("#setSfx").checked;

    saveGame();
    o.remove();

    if (worldReady) startWorld();
    toast("Einstellungen übernommen!");
  };

  o.querySelector("#cancelSet").onclick = () => o.remove();
}

// ============================================================================
// 6. TRUE 3D ANIME-FANTASY HUMANOID CHARACTERS, WEAPONS & CEL-SHADING
// ============================================================================
let celGradientTex = null;

function getCelGradient() {
  if (celGradientTex) return celGradientTex;

  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 1;

  const ctx = c.getContext("2d");

  [70, 145, 215, 255].forEach((v, i) => {
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(i, 0, 1, 1);
  });

  celGradientTex = new THREE.CanvasTexture(c);
  celGradientTex.minFilter = THREE.NearestFilter;
  celGradientTex.magFilter = THREE.NearestFilter;

  return celGradientTex;
}

function toonMat(color, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getCelGradient(),
    emissive,
    emissiveIntensity
  });
}

function build3DWeaponMesh(weaponId) {
  const item = ITEM_CATALOG[weaponId] || ITEM_CATALOG.astral_sword;
  const g = new THREE.Group();

  if (item.weaponType === "claymore") {
    const hilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.04, 0.42, 8),
      toonMat(0x1e293b)
    );

    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.09, 0.12),
      toonMat(0xfacc15, 0xb45309, 0.4)
    );

    guard.position.y = 0.22;

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 1.38, 0.05),
      toonMat(0xe2e8f0, 0x38bdf8, 0.35)
    );

    blade.position.y = 0.94;

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.18, 0.065),
      toonMat(0xf59e0b, 0xf59e0b, 1.4)
    );

    core.position.y = 0.92;
    g.add(hilt, guard, blade, core);

  } else if (item.weaponType === "polearm") {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 1.95, 8),
      toonMat(0x334155)
    );

    shaft.position.y = 0.55;

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.48, 6),
      toonMat(0x34d399, 0x10b981, 0.9)
    );

    tip.position.y = 1.68;
    g.add(shaft, tip);

  } else if (item.weaponType === "bow") {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.032, 8, 24, Math.PI * 1.15),
      toonMat(0x38bdf8, 0x0284c7, 0.7)
    );

    arc.rotation.z = -Math.PI * 0.57;

    const string = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 1.18, 6),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );

    string.position.x = -0.14;
    g.add(arc, string);

  } else if (item.weaponType === "catalyst") {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.36, 0.08),
      toonMat(0x7c3aed, 0x6d28d9, 0.6)
    );

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.02, 8, 24),
      toonMat(0xfacc15, 0xf59e0b, 0.8)
    );

    halo.position.z = 0.06;
    g.add(book, halo);
  }

  return g;
}

const CHARACTER_PRESETS = {
  Lena: {
    skin: 0xfde2d2,
    hair: 0xfef08a,
    hairAccent: 0x93c5fd,
    eye: 0x8b6b61,
    coat: 0xf8fafc,
    inner: 0xe2e8f0,
    trim: 0xb88b4a,
    pants: 0xf1f5f9,
    boots: 0x8b6b45,
    hairStyle: "long_twintails",
    heightScale: 0.98
  },

  Noah: {
    skin: 0xf7d3ba,
    hair: 0x172554,
    hairAccent: 0x38bdf8,
    eye: 0x0284c7,
    coat: 0x1d4ed8,
    inner: 0xe2e8f0,
    trim: 0x38bdf8,
    pants: 0x1e293b,
    boots: 0x1e293b,
    hairStyle: "spiky",
    heightScale: 1.04
  },

  mira: {
    skin: 0xfde2d2,
    hair: 0x991b1b,
    hairAccent: 0xfacc15,
    eye: 0x7c3aed,
    coat: 0xf8fafc,
    inner: 0x0f766e,
    trim: 0xfacc15,
    pants: 0x1e293b,
    boots: 0x1e293b,
    hairStyle: "bob",
    heightScale: 1.0
  },

  jonas: {
    skin: 0xf3cba8,
    hair: 0x1e293b,
    hairAccent: 0x38bdf8,
    eye: 0x2563eb,
    coat: 0x334155,
    inner: 0xf8fafc,
    trim: 0x38bdf8,
    pants: 0x0f172a,
    boots: 0x1e293b,
    hairStyle: "spiky",
    heightScale: 1.05
  },

  amelie: {
    skin: 0xfde2d2,
    hair: 0xf59e0b,
    hairAccent: 0xf43f5e,
    eye: 0x0284c7,
    coat: 0x7c3aed,
    inner: 0xfef3c7,
    trim: 0xfacc15,
    pants: 0x312e81,
    boots: 0x1e1b4b,
    hairStyle: "long_twintails",
    heightScale: 0.97
  },

  viktor: {
    skin: 0xeec19c,
    hair: 0x64748b,
    hairAccent: 0xfacc15,
    eye: 0x0f766e,
    coat: 0x1e3a8a,
    inner: 0xe2e8f0,
    trim: 0xfacc15,
    pants: 0x0f172a,
    boots: 0x090d16,
    hairStyle: "spiky",
    heightScale: 1.07
  },

  emma: {
    skin: 0xfde2d2,
    hair: 0x15803d,
    hairAccent: 0x4ade80,
    eye: 0x16a34a,
    coat: 0x065f46,
    inner: 0xecfdf5,
    trim: 0xfacc15,
    pants: 0x14532d,
    boots: 0x3f2e21,
    hairStyle: "bob",
    heightScale: 0.98
  },

  noahstein: {
    skin: 0xf3cba8,
    hair: 0x78350f,
    hairAccent: 0x38bdf8,
    eye: 0x0284c7,
    coat: 0x0369a1,
    inner: 0xf8fafc,
    trim: 0x4ade80,
    pants: 0x1e293b,
    boots: 0x292524,
    hairStyle: "spiky",
    heightScale: 1.03
  },

  erik: {
    skin: 0xe8b992,
    hair: 0xd97706,
    hairAccent: 0x38bdf8,
    eye: 0x0369a1,
    coat: 0x1e293b,
    inner: 0xf8fafc,
    trim: 0xfacc15,
    pants: 0x0f172a,
    boots: 0x1c1917,
    hairStyle: "spiky",
    heightScale: 1.08
  },

  mila: {
    skin: 0xfde2d2,
    hair: 0x38bdf8,
    hairAccent: 0xfacc15,
    eye: 0x1d4ed8,
    coat: 0x0284c7,
    inner: 0xffffff,
    trim: 0xfacc15,
    pants: 0x1e3a8a,
    boots: 0x0f172a,
    hairStyle: "long_twintails",
    heightScale: 0.96
  },

  clara: {
    skin: 0xfde2d2,
    hair: 0xc084fc,
    hairAccent: 0xfacc15,
    eye: 0x9333ea,
    coat: 0x581c87,
    inner: 0xfaf5ff,
    trim: 0xfacc15,
    pants: 0x3b0764,
    boots: 0x1e1b4b,
    hairStyle: "bob",
    heightScale: 0.99
  },

  felix: {
    skin: 0xf3cba8,
    hair: 0x92400e,
    hairAccent: 0xf59e0b,
    eye: 0xb45309,
    coat: 0x78350f,
    inner: 0xfef3c7,
    trim: 0xfacc15,
    pants: 0x292524,
    boots: 0x1c1917,
    hairStyle: "spiky",
    heightScale: 1.03
  },

  leon: {
    skin: 0xf3cba8,
    hair: 0x0f172a,
    hairAccent: 0x38bdf8,
    eye: 0x0284c7,
    coat: 0x1d4ed8,
    inner: 0xf8fafc,
    trim: 0x38bdf8,
    pants: 0x0f172a,
    boots: 0x1e293b,
    hairStyle: "spiky",
    heightScale: 1.05
  },

  sophie: {
    skin: 0xfde2d2,
    hair: 0xec9bb7,
    hairAccent: 0xfbcfe8,
    eye: 0xd94686,
    coat: 0xe2e8f0,
    inner: 0xfff1f2,
    trim: 0xf9a8d4,
    pants: 0xe5e7eb,
    boots: 0xcbd5e1,
    hairStyle: "bob",
    heightScale: 0.98
  }
};

function create3DCharacter(profileKey, scale = 1.0) {
  const cfg = CHARACTER_PRESETS[profileKey] || CHARACTER_PRESETS.Lena;
  const isPlayer = profileKey === "Lena" || profileKey === "Noah";
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 28),
    new THREE.MeshBasicMaterial({
      color: 0x050914,
      transparent: true,
      opacity: 0.52,
      depthWrite: false
    })
  );

  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.50, 0.60, 32),
    new THREE.MeshBasicMaterial({
      color: isPlayer ? 0x38bdf8 : 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72
    })
  );

  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.03;
  root.add(baseRing);

  const hips = new THREE.Group();
  hips.position.y = 1.02;
  root.add(hips);

  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.23, 0.22, 14),
    toonMat(cfg.pants)
  );

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.225, 0.235, 0.07, 14),
    toonMat(cfg.trim, cfg.trim, 0.35)
  );

  belt.position.y = 0.06;
  hips.add(pelvis, belt);

  const chest = new THREE.Group();
  chest.position.y = 0.12;
  hips.add(chest);

  const torsoMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.20, 0.54, 14),
    toonMat(cfg.coat)
  );

  torsoMesh.position.y = 0.27;
  torsoMesh.castShadow = true;
  chest.add(torsoMesh);

  const innerVest = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.46, 0.27),
    toonMat(cfg.inner)
  );

  innerVest.position.set(0, 0.27, 0.04);
  chest.add(innerVest);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.045, 8, 18),
    toonMat(cfg.trim, cfg.trim, 0.25)
  );

  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.53;
  chest.add(collar);

  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.50, -0.14);

  const capeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.78, 0.04),
    toonMat(cfg.coat)
  );

  capeMesh.position.y = -0.38;
  capeMesh.rotation.x = 0.14;
  capeMesh.castShadow = true;
  capePivot.add(capeMesh);
  chest.add(capePivot);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.56;
  chest.add(headGroup);
    const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.085, 0.12, 10),
    toonMat(cfg.skin)
  );

  neck.position.y = 0.05;
  headGroup.add(neck);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 20, 20),
    toonMat(cfg.skin)
  );

  headMesh.position.y = 0.28;
  headMesh.scale.set(0.96, 1.04, 0.94);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  [-0.088, 0.088].forEach(ex => {
    const eyeWhite = new THREE.Mesh(
      new THREE.SphereGeometry(0.046, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );

    eyeWhite.position.set(ex, 0.27, 0.205);
    eyeWhite.scale.set(0.95, 1.18, 0.45);

    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 12, 12),
      new THREE.MeshBasicMaterial({ color: cfg.eye })
    );

    iris.position.set(ex, 0.268, 0.224);
    iris.scale.set(0.9, 1.15, 0.4);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.015, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x0f172a })
    );

    pupil.position.set(ex, 0.268, 0.236);

    const shine = new THREE.Mesh(
      new THREE.SphereGeometry(0.01, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );

    shine.position.set(ex + 0.012, 0.282, 0.24);

    headGroup.add(eyeWhite, iris, pupil, shine);
  });

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.268,
      20,
      16,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.62
    ),
    toonMat(cfg.hair)
  );

  hairCap.position.set(0, 0.30, -0.01);
  headGroup.add(hairCap);

  [-0.12, -0.04, 0.04, 0.12].forEach((bx, idx) => {
    const bang = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.18, 6),
      toonMat(cfg.hair)
    );

    bang.position.set(
      bx,
      0.36 - (idx % 2) * 0.02,
      0.21
    );

    bang.rotation.x = Math.PI + 0.28;
    headGroup.add(bang);
  });

  if (cfg.hairStyle === "long_twintails") {
    [-0.24, 0.24].forEach(tx => {
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.09, 0.09),
        toonMat(cfg.hairAccent, cfg.hairAccent, 0.6)
      );

      ribbon.position.set(tx, 0.38, -0.06);

      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.085, 0.78, 8),
        toonMat(cfg.hair)
      );

      tail.position.set(tx * 1.15, 0.02, -0.10);
      tail.rotation.z = tx > 0 ? -0.16 : 0.16;
      tail.rotation.x = 0.12;

      headGroup.add(ribbon, tail);
    });

  } else if (cfg.hairStyle === "spiky") {
    [
      [-0.14, 0.48, -0.05, 0.4],
      [0, 0.53, -0.04, 0],
      [0.14, 0.48, -0.05, -0.4],
      [0, 0.44, -0.18, 0]
    ].forEach(([sx, sy, sz, rz]) => {
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.075, 0.24, 6),
        toonMat(cfg.hair)
      );

      spike.position.set(sx, sy, sz);
      spike.rotation.z = rz;
      spike.rotation.x = -0.25;

      headGroup.add(spike);
    });

  } else {
    const backBob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.28, 0.32, 16),
      toonMat(cfg.hair)
    );

    backBob.position.set(0, 0.20, -0.06);
    headGroup.add(backBob);
  }

  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.30, 0.48, 0);
    chest.add(shoulder);

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 12),
      toonMat(cfg.trim, cfg.trim, 0.25)
    );
    shoulder.add(pauldron);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.058, 0.30, 10),
      toonMat(cfg.coat)
    );
    upperArm.position.y = -0.15;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.30;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.048, 0.28, 10),
      toonMat(cfg.skin)
    );
    forearm.position.y = -0.14;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 10),
      toonMat(cfg.skin)
    );
    hand.position.y = -0.29;
    elbow.add(hand);

    return { shoulder, elbow, hand };
  }

  const leftArmRig = buildArm(-1);
  const rightArmRig = buildArm(1);

  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(0, -0.29, 0.06);
  weaponSocket.rotation.x = Math.PI / 2;
  rightArmRig.elbow.add(weaponSocket);

  if (isPlayer) {
    weaponSocket.add(build3DWeaponMesh(state.equipped.weapon));
  }

  function buildLeg(side) {
    const hipJoint = new THREE.Group();
    hipJoint.position.set(side * 0.115, -0.06, 0);
    hips.add(hipJoint);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.072, 0.44, 10),
      toonMat(cfg.pants)
    );

    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hipJoint.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hipJoint.add(knee);

    const boot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.070, 0.065, 0.48, 10),
      toonMat(cfg.boots)
    );

    boot.position.y = -0.24;
    boot.castShadow = true;
    knee.add(boot);

    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.09, 0.24),
      toonMat(cfg.boots)
    );

    foot.position.set(0, -0.46, 0.05);
    knee.add(foot);

    return { hipJoint, knee };
  }

  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);

  root.scale.setScalar(scale * cfg.heightScale);

  return {
    root,
    hips,
    chest,
    capePivot,
    headGroup,
    leftArm: leftArmRig.shoulder,
    leftElbow: leftArmRig.elbow,
    rightArm: rightArmRig.shoulder,
    rightElbow: rightArmRig.elbow,
    leftLeg: leftLegRig.hipJoint,
    leftKnee: leftLegRig.knee,
    rightLeg: rightLegRig.hipJoint,
    rightKnee: rightLegRig.knee,
    weaponSocket,
    hurtTimer: 0,
    deathTimer: 0
  };
}

function updatePlayerWeaponModel() {
  if (!playerRig || !playerRig.weaponSocket) return;

  while (playerRig.weaponSocket.children.length > 0) {
    playerRig.weaponSocket.remove(
      playerRig.weaponSocket.children[0]
    );
  }

  if (state.equipped.weapon) {
    playerRig.weaponSocket.add(
      build3DWeaponMesh(state.equipped.weapon)
    );
  }
}

function create3DLexi() {
  const root = new THREE.Group();
  const shell = toonMat(0xe2e8f0, 0x38bdf8, 0.12);
  const gold = toonMat(0xfacc15, 0xb45309, 0.35);
  const dark = toonMat(0x0f172a, 0x0284c7, 0.25);
  const glow = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 16), shell);
  torso.scale.set(0.78, 1.0, 0.68);
  torso.position.y = -0.12;
  torso.castShadow = true;

  const chestPlate = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), gold);
  chestPlate.scale.set(0.78, 0.92, 0.25);
  chestPlate.position.set(0, -0.08, 0.26);

  const head = new THREE.Group();
  head.position.y = 0.52;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 16), shell);
  helmet.scale.set(1.0, 0.94, 0.82);
  helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.265, 20, 14), dark);
  visor.scale.set(1.0, 0.67, 0.30);
  visor.position.set(0, -0.025, 0.255);
  const eyes = [-1, 1].map(side => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.047, 12, 10), glow);
    eye.position.set(side * 0.105, 0.015, 0.328);
    return eye;
  });
  const brow = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.025, 8, 24, Math.PI), gold);
  brow.position.set(0, 0.01, 0.31);
  brow.rotation.z = Math.PI;
  const earCans = [-1, 1].map(side => {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12), gold);
    can.rotation.z = Math.PI / 2;
    can.position.set(side * 0.36, 0, 0);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), glow);
    light.position.set(side * 0.425, 0, 0);
    head.add(light);
    return can;
  });
  head.add(helmet, visor, brow, ...eyes, ...earCans);

  const makeArm = side => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, -0.12, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.20, 4, 8), shell);
    upper.rotation.z = side * -0.24;
    upper.position.y = -0.16;
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), gold);
    joint.position.y = -0.30;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.21, 4, 8), shell);
    forearm.position.y = -0.43;
    forearm.rotation.z = side * 0.12;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), gold);
    hand.position.set(side * 0.025, -0.58, 0.025);
    arm.add(upper, joint, forearm, hand);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const makeLeg = side => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, -0.48, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.19, 4, 8), shell);
    thigh.position.y = -0.12;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), gold);
    foot.scale.set(0.75, 0.68, 1.15);
    foot.position.set(0, -0.32, 0.06);
    leg.add(thigh, foot);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const wingL = new THREE.Group();
  const wingR = new THREE.Group();
  [-1, 1].forEach(side => {
    const pivot = side < 0 ? wingL : wingR;
    pivot.position.set(side * 0.27, 0.18, -0.12);
    for (let feather = 0; feather < 2; feather++) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.20 - feather * 0.035, 0), glow);
      crystal.scale.set(0.55, 1.65, 0.32);
      crystal.position.set(side * (0.25 + feather * 0.19), 0.10 + feather * 0.15, 0);
      crystal.rotation.z = side * -0.52;
      const rim = new THREE.Mesh(new THREE.OctahedronGeometry(0.22 - feather * 0.035, 0), gold);
      rim.scale.set(0.66, 1.72, 0.25);
      rim.position.copy(crystal.position);
      rim.rotation.z = crystal.rotation.z;
      pivot.add(rim, crystal);
    }
  });

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 10, 32), gold);
  ring.rotation.x = Math.PI / 2.3;
  root.add(torso, chestPlate, head, armL, armR, legL, legR, wingL, wingR, ring);
  return { root, ring, wingL, wingR, armL, armR, legL, legR };
}

// ============================================================================
// 7. OPEN-WORLD 3D CITY + EXPLORATION TERRAIN, MONSTERS, 3D BOSS & COMBAT
// ============================================================================
let scene, camera, renderer, composer, playerObj, playerRig, lexiObj, lexiRig;
let artworkEffects = [];
let sceneArtworkBackdrop = null;

let npcMeshes = [],
    enemyMonsters = [],
    activeBoss3D = null,
    bossAoeZones = [],
    projectiles = [];

let fountainDrops = [],
    waterfallDrops = [],
    fireflies = null,
    waterMeshes = [];

let colliders = [],
    buildingMeshes = [],
    interactables = [],
    vehicles = [],
    streetLights = [];

let rainSystem = null,
    sunLight,
    hemiLight,
    clock,
    keys = {},
    yaw = 0,
    pitch = 0.24;

let dragging = false,
    lastX = 0,
    lastY = 0,
    velY = 0,
    isGrounded = true,
    activeInteract = null,
    worldReady = false;

let comboStep = 0,
    comboResetTimer = 0,
    attackCooldown = 0,
    skillCooldown = 0,
    dashCooldown = 0;

let attackAnimTimer = 0,
    skillAnimTimer = 0,
    burstAnimTimer = 0,
    screenShakeTimer = 0,
    lockedTarget = null;

let chargeHoldTime = 0,
    isChargingAttack = false,
    worldAbortCtrl = null,
    animFrameId = null,
    lastRenderedAt = 0;

function cleanupWorld() {
  worldReady = false;

  // Hentikan animation loop
  if (animFrameId !== null) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }

  // Hentikan seluruh event listener dunia
  if (worldAbortCtrl) {
    worldAbortCtrl.abort();
    worldAbortCtrl = null;
  }

  keys = {};
  dragging = false;
  isChargingAttack = false;

  // Bersihkan semua objek dan resource Three.js
  artworkEffects = [];
  if (scene) {
    if (scene.background && scene.background.isTexture) {
      scene.background.dispose();
      scene.background = null;
    }
    scene.traverse((object) => {
      if (object.geometry) {
        object.geometry.dispose();
      }

      if (object.material) {
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];

        materials.forEach((material) => {
          Object.values(material).forEach((value) => {
            if (value && value.isTexture) {
              value.dispose();
            }
          });

          material.dispose();
        });
      }
    });

    scene.clear();
    scene = null;
    sceneArtworkBackdrop = null;
  }

  // Bersihkan post-processing
  if (composer) {
    composer.dispose();
    composer = null;
  }

  // Bersihkan renderer
  if (renderer) {
    renderer.dispose();

    if (renderer.domElement.parentElement) {
      renderer.domElement.parentElement.removeChild(
        renderer.domElement
      );
    }

    renderer = null;
  }

  camera = null;
  playerObj = null;
  playerRig = null;
  lexiObj = null;
  lexiRig = null;

  activeBoss3D = null;
  lockedTarget = null;
}

function getCurrentQuest() {
  for (const q of MAIN_QUESTS) {
    if (
      state.solvedTotal < q.reqQuizzes ||
      state.defeatedBosses.length < q.reqBosses
    ) {
      return q;
    }
  }

  return null;
}

function updateHud() {
  const city = CITIES[state.cityId] || CITIES.berlin;
  const hpEl = document.querySelector("#hudHpText");
  const hpBar = document.querySelector("#hudHpBar");
  const staminaBar = document.querySelector("#hudStamBar");
  const xpText = document.querySelector("#hudXpText");
  const xpBar = document.querySelector("#hudXpBar");
  const regionEl = document.querySelector("#hudRegion");

  if (!hpEl) return;

  hpEl.textContent = `${state.hp}/${state.maxHp}`;
  if (hpBar) hpBar.style.width = `${(state.hp / state.maxHp) * 100}%`;
  if (staminaBar) staminaBar.style.width = `${(state.stamina / state.maxStamina) * 100}%`;

  const xpInLevel = state.xp % 150;
  if (xpText) xpText.textContent = `Lv.${state.level} (${state.xp} XP)`;
  if (xpBar) xpBar.style.width = `${(xpInLevel / 150) * 100}%`;

  const burstBtn = document.querySelector("#btnCastBurst");
  if (burstBtn) {
    const ready = state.burstEnergy >= state.maxBurstEnergy;
    burstBtn.classList.toggle("burst-ready", ready);
    burstBtn.innerHTML =
      `<kbd>R</kbd> ${ico("burst")} Burst (${Math.floor(state.burstEnergy)}%)`;
  }

  const hh = String(Math.floor(state.timeOfDay)).padStart(2, "0");
  const mm = String(Math.floor((state.timeOfDay % 1) * 60)).padStart(2, "0");
  const areaLabel = state.interiorRoom
    ? `Innenraum: ${state.interiorRoom}`
    : (state.exploreMode ? "Wildnis & Ruinen" : "Stadtzentrum");

  if (regionEl) {
    regionEl.innerHTML =
      `${ico("compass")} <strong>${city.name}</strong> · ${areaLabel} · ${hh}:${mm} · Bosse: ${state.defeatedBosses.length}/6`;
  }

  const q = getCurrentQuest();
  const qBox = document.querySelector("#questBoxContent");

  if (qBox) {
    if (q) {
      qBox.innerHTML =
        `<b>${q.title}</b><br>${q.desc}<br>` +
        `<span style="color:var(--cyan)">Fortschritt: ${state.solvedTotal}/${q.reqQuizzes} Fragen · ${state.defeatedBosses.length}/${q.reqBosses} Bosse</span>`;
    } else {
      qBox.innerHTML =
        `<b style="color:var(--success)">ALLE 4 HAUPTMISSIONEN ABGESCHLOSSEN!</b><br>` +
        `Du hast Neuroreise B1 gemeistert!`;
    }
  }

  const bossHud = document.querySelector("#boss3DHud");

  if (bossHud) {
    if (activeBoss3D && activeBoss3D.hp > 0) {
      bossHud.style.display = "block";

      document.querySelector("#boss3DName").textContent =
        `${activeBoss3D.name} (Lv.${activeBoss3D.level} · Phase ${activeBoss3D.phase})`;

      document.querySelector("#boss3DHpText").textContent =
        `${Math.ceil(activeBoss3D.hp)}/${activeBoss3D.maxHp}`;

      document.querySelector("#boss3DHpFill").style.width =
        `${(activeBoss3D.hp / activeBoss3D.maxHp) * 100}%`;

    } else {
      bossHud.style.display = "none";
    }
  }
}

function getPlayerAttackDamage(multiplier = 1.0) {
  const wItem = ITEM_CATALOG[state.equipped.weapon];

  const baseAtk =
    22 + state.level * 5 + (wItem ? wItem.atk : 15);

  return Math.round(baseAtk * multiplier);
}

function gainBurstEnergy(amount) {
  state.burstEnergy = Math.min(
    state.maxBurstEnergy,
    (state.burstEnergy || 0) + amount
  );

  updateHud();
}

function faceLockedOrForward() {
  if (
    lockedTarget &&
    lockedTarget.hp > 0 &&
    lockedTarget.mesh
  ) {
    const angle = Math.atan2(
      lockedTarget.mesh.position.x - playerObj.position.x,
      lockedTarget.mesh.position.z - playerObj.position.z
    );

    playerObj.rotation.y = angle;
  }
}

function spawnSwordSlashVfx(colorHex, scale = 1.2) {
  const arc = new THREE.Mesh(
    new THREE.RingGeometry(
      0.85 * scale,
      1.45 * scale,
      24,
      1,
      -Math.PI * 0.45,
      Math.PI * 0.9
    ),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    })
  );

  arc.rotation.x = Math.PI / 2;

  arc.position.set(
    playerObj.position.x + Math.sin(playerObj.rotation.y) * 1.1,
    playerObj.position.y + 1.2,
    playerObj.position.z + Math.cos(playerObj.rotation.y) * 1.1
  );

  arc.rotation.z = -playerObj.rotation.y;

  scene.add(arc);

  setTimeout(() => {
    if (scene) scene.remove(arc);
  }, 190);
}

function triggerNormalOrChargedAttack(isCharged = false) {
  if (!worldReady || !playerObj || attackCooldown > 0) return;

  faceLockedOrForward();

  comboStep = (comboStep % 3) + 1;
  comboResetTimer = 1.35;

  attackCooldown = isCharged ? 0.52 : 0.30;
  attackAnimTimer = 0.28;

  sound.sfx("attack");

  const wItem =
    ITEM_CATALOG[state.equipped.weapon] ||
    ITEM_CATALOG.astral_sword;

  const elemColor =
    wItem.element === "Pyro" ? 0xf97316 :
    wItem.element === "Cryo" ? 0x38bdf8 :
    wItem.element === "Geo" ? 0xfacc15 :
    0x34d399;

  spawnSwordSlashVfx(
    elemColor,
    isCharged ? 1.85 : (1.0 + comboStep * 0.16)
  );

  const dirX = Math.sin(playerObj.rotation.y);
  const dirZ = Math.cos(playerObj.rotation.y);

  const dmg = getPlayerAttackDamage(
    isCharged ? 1.85 : (0.9 + comboStep * 0.18)
  );

  const speed =
    (wItem.weaponType === "bow" ||
     wItem.weaponType === "catalyst")
      ? 28
      : 19;

  const life =
    (wItem.weaponType === "bow" ||
     wItem.weaponType === "catalyst")
      ? 1.05
      : 0.38;

  const bolt = new THREE.Mesh(
    new THREE.SphereGeometry(
      isCharged ? 0.34 : 0.22,
      12,
      12
    ),
    new THREE.MeshStandardMaterial({
      color: elemColor,
      emissive: elemColor,
      emissiveIntensity: 2.2
    })
  );

  bolt.position.set(
    playerObj.position.x + dirX * 0.9,
    playerObj.position.y + 1.35,
    playerObj.position.z + dirZ * 0.9
  );

  scene.add(bolt);
  playArtworkEffect("projectile", bolt.position.clone(), isCharged ? 2.4 : 1.8, 0.45);

  projectiles.push({
    mesh: bolt,
    vx: dirX * speed,
    vz: dirZ * speed,
    life,
    dmg,
    isCrit: isCharged || comboStep === 3
  });
}

function triggerElementalSkill() {
  if (!worldReady || !playerObj || skillCooldown > 0) {
    if (skillCooldown > 0) {
      toast(`Elemental Skill bereit in ${skillCooldown.toFixed(1)}s`);
    }

    return;
  }

  faceLockedOrForward();

  skillCooldown = 4.0;
  skillAnimTimer = 0.45;

  sound.sfx("skill");
  screenShakeTimer = 0.18;

  const circle = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 3.6, 36),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    })
  );

  circle.rotation.x = Math.PI / 2;

  circle.position.set(
    playerObj.position.x,
    0.08,
    playerObj.position.z
  );

  scene.add(circle);
  playArtworkEffect("crystalBurst", playerObj.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 4.0, 0.8);

  setTimeout(() => {
    if (scene) scene.remove(circle);
  }, 420);

  const skillDmg = getPlayerAttackDamage(2.1);
    let hitAny = false;

  enemyMonsters.forEach(m => {
    if (m.hp > 0 && m.mesh.position.distanceTo(playerObj.position) < 4.8) {
      applyDamageToEnemy(m, skillDmg, true);
      hitAny = true;
    }
  });
  if (activeBoss3D && activeBoss3D.hp > 0 && activeBoss3D.mesh.position.distanceTo(playerObj.position) < 5.6) {
    applyDamageToBoss3D(skillDmg, true);
    hitAny = true;
  }
  if (hitAny) gainBurstEnergy(25);
  spawnFloatingText(playerObj.position.clone().add(new THREE.Vector3(0, 2.5, 0)), "RESONANZ-IMPULS!", "");
}

function triggerElementalBurst() {
  if (!worldReady || !playerObj) return;
  if ((state.burstEnergy || 0) < state.maxBurstEnergy) {
    toast(`Elemental Burst benötigt 100% Energie (Aktuell: ${Math.floor(state.burstEnergy)}%)`);
    return;
  }
  state.burstEnergy = 0;
  burstAnimTimer = 0.75;
  screenShakeTimer = 0.35;
  sound.sfx("burst");
  triggerScreenPulse("rgba(250, 204, 21, 0.6)");

  const nova = new THREE.Mesh(
    new THREE.SphereGeometry(5.8, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true, transparent: true, opacity: 0.75 })
  );
  nova.position.copy(playerObj.position).add(new THREE.Vector3(0, 1.5, 0));
  scene.add(nova);
  setTimeout(() => { if (scene) scene.remove(nova); }, 650);

  const burstDmg = getPlayerAttackDamage(3.8);
  enemyMonsters.forEach(m => {
    if (m.hp > 0 && m.mesh.position.distanceTo(playerObj.position) < 7.5) {
      applyDamageToEnemy(m, burstDmg, true);
    }
  });
  if (activeBoss3D && activeBoss3D.hp > 0 && activeBoss3D.mesh.position.distanceTo(playerObj.position) < 8.5) {
    applyDamageToBoss3D(burstDmg, true);
  }
  spawnFloatingText(playerObj.position.clone().add(new THREE.Vector3(0, 2.8, 0)), "ULTIMATE: ECHOES OF ZUKUNFT!", "crit");
  updateHud();
}

function triggerPlayerDash() {
  if (!worldReady || !playerObj || dashCooldown > 0 || state.stamina < 16) return;
  dashCooldown = 0.85;
  state.stamina = Math.max(0, state.stamina - 16);
  sound.sfx("dash");

  const dirX = Math.sin(playerObj.rotation.y);
  const dirZ = Math.cos(playerObj.rotation.y);
  for (let step = 1; step <= 6; step++) {
    const nx = playerObj.position.x + dirX * 0.65;
    const nz = playerObj.position.z + dirZ * 0.65;
    if (!checkCollision(nx, nz)) {
      playerObj.position.x = nx;
      playerObj.position.z = nz;
    }
  }
  playArtworkEffect("dash", playerObj.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 2.8, 0.55);
  spawnFloatingText(playerObj.position.clone().add(new THREE.Vector3(0, 2.2, 0)), "DODGE", "");
}

function toggleLockOn() {
  const candidates = [...enemyMonsters.filter(m => m.hp > 0)];
  if (activeBoss3D && activeBoss3D.hp > 0) candidates.push(activeBoss3D);
  if (candidates.length === 0) {
    lockedTarget = null;
    toast("Kein Gegner in Reichweite.");
    return;
  }
  if (!lockedTarget) {
    lockedTarget = candidates[0];
  } else {
    const idx = candidates.indexOf(lockedTarget);
    lockedTarget = candidates[(idx + 1) % candidates.length];
  }
  toast(`Lock-On: ${lockedTarget.name}`);
}

function bindMobileControls(signal) {
  const joystick = document.querySelector("#virtualJoystick");
  const knob = joystick;
  const actionButtons = document.querySelectorAll("[data-mobile-action]");
  if (!joystick || !actionButtons.length) return;

  let activePointerId = null;

  const releaseJoystick = () => {
    activePointerId = null;
    joystick.style.setProperty("--joy-x", "0px");
    joystick.style.setProperty("--joy-y", "0px");
    keys.w = keys.a = keys.s = keys.d = false;
  };

  const updateJoystick = event => {
    if (event.pointerId !== activePointerId) return;
    const rect = joystick.getBoundingClientRect();
    const radius = rect.width * 0.34;
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    const scale = distance > radius ? radius / distance : 1;
    const x = dx * scale;
    const y = dy * scale;
    const threshold = radius * 0.28;

    knob.style.setProperty("--joy-x", `${x}px`);
    knob.style.setProperty("--joy-y", `${y}px`);
    keys.a = x < -threshold;
    keys.d = x > threshold;
    keys.w = y < -threshold;
    keys.s = y > threshold;
  };

  joystick.addEventListener("pointerdown", event => {
    event.preventDefault();
    activePointerId = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    updateJoystick(event);
  }, { signal });
  joystick.addEventListener("pointermove", updateJoystick, { signal });
  joystick.addEventListener("pointerup", releaseJoystick, { signal });
  joystick.addEventListener("pointercancel", releaseJoystick, { signal });
  joystick.addEventListener("lostpointercapture", releaseJoystick, { signal });

  actionButtons.forEach(button => {
    const action = button.dataset.mobileAction;
    let attackPointerId = null;

    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      event.stopPropagation();
      if (action === "attack") {
        attackPointerId = event.pointerId;
        button.setPointerCapture(event.pointerId);
        isChargingAttack = true;
        chargeHoldTime = 0;
        return;
      }

      if (action === "skill") triggerElementalSkill();
      if (action === "burst") triggerElementalBurst();
      if (action === "dash") triggerPlayerDash();
      if (action === "potion") useQuickPotion();
      if (action === "jump" && isGrounded) {
        velY = 7.4;
        isGrounded = false;
        sound.sfx("jump");
      }
      if (action === "interact" && activeInteract) handleInteraction(activeInteract);
    }, { signal });

    const releaseAttack = event => {
      if (action !== "attack" || event.pointerId !== attackPointerId) return;
      attackPointerId = null;
      if (isChargingAttack && worldReady) {
        triggerNormalOrChargedAttack(chargeHoldTime >= 0.45);
        isChargingAttack = false;
        chargeHoldTime = 0;
      }
    };

    button.addEventListener("pointerup", releaseAttack, { signal });
    button.addEventListener("pointercancel", releaseAttack, { signal });
    button.addEventListener("click", event => {
      if (event.detail !== 0) return;
      if (action === "attack") triggerNormalOrChargedAttack(false);
      if (action === "skill") triggerElementalSkill();
      if (action === "burst") triggerElementalBurst();
      if (action === "dash") triggerPlayerDash();
      if (action === "potion") useQuickPotion();
      if (action === "jump" && isGrounded) {
        velY = 7.4;
        isGrounded = false;
        sound.sfx("jump");
      }
      if (action === "interact" && activeInteract) handleInteraction(activeInteract);
    }, { signal });
  });
}

function startWorld() {
  cleanupWorld();
  const city = CITIES[state.cityId];
  sound.startBgm("city");
  document.querySelector("#app").innerHTML = `
    <div id="world"></div>
    <div class="hud">
      <div class="topbar">
        <div class="glass player-card">
          <div class="hud-avatar-wrap">${avatarMarkup(state.character, "hud")}</div>
          <div>
            <div class="brand-small">${state.character.toUpperCase()} · TRAVELLER</div>
            <div class="statline">HP <b id="hudHpText">${state.hp}/${state.maxHp}</b> · <span id="hudXpText">Lv.${state.level}</span></div>
            <div class="bar-wrap"><div id="hudHpBar" class="bar-fill hp" style="width:100%"></div></div>
            <div class="bar-wrap"><div id="hudStamBar" class="bar-fill" style="height:100%; background:#f5d388; width:100%"></div></div>
            <div class="bar-wrap"><div id="hudXpBar" class="bar-fill xp" style="width:20%"></div></div>
          </div>
        </div>
        <div style="display:flex; gap:10px; align-items:flex-start;">
          <div class="glass region-badge" id="hudRegion"></div>
          <canvas id="minimapCanvas" width="124" height="124" class="glass" style="border-radius:50%;"></canvas>
        </div>
      </div>

      <div class="boss-hud-banner" id="boss3DHud">
        <div class="boss-hud-head">
          <img id="boss3DPortrait" class="boss-portrait" alt="Illustration du Boss" hidden>
          <div class="boss-hud-info">
            <strong style="color:#fda4af;" id="boss3DName">BOSS</strong>
            <span id="boss3DHpText">300/300</span>
          </div>
        </div>
        <div class="boss-hp-track"><div class="boss-hp-fill" id="boss3DHpFill" style="width:100%"></div></div>
      </div>

      <div class="quest-box glass">
        <h3>${ico("quest")} Quest Tracker</h3>
        <p id="questBoxContent"></p>
      </div>

      <div class="lexi-companion-hud glass" id="lexiBtn" title="Lexi · B1-Lernmenü öffnen">
        <div class="lexi-orb-icon anim-float"><img src="assets/lexi/lexi.png.jpg" alt="Lexi" draggable="false"></div>
        <div>
          <strong style="color:var(--cyan); font-size:0.82rem; display:block;">Lexi · Guide</strong>
          <small style="color:var(--text-muted); font-size:0.74rem;">B1-Akademie & Hilfe</small>
        </div>
      </div>

      <div class="combat-bar-hud">
        <button class="skill-slot-btn" id="btnCastAttack"><kbd>F</kbd> ${ico("sword")} Angriff</button>
        <button class="skill-slot-btn" id="btnCastSkill"><kbd>1</kbd> ${ico("skill")} Skill</button>
        <button class="skill-slot-btn" id="btnCastBurst"><kbd>R</kbd> ${ico("burst")} Burst (${Math.floor(state.burstEnergy)}%)</button>
        <button class="skill-slot-btn" id="btnCastDash"><kbd>Q</kbd> ${ico("dash")} Dodge</button>
        <button class="skill-slot-btn" id="btnLockOn"><kbd>Tab</kbd> ${ico("lockon")} Lock-On</button>
        <button class="skill-slot-btn" id="btnQuickHeal"><kbd>H</kbd> ${ico("potion")} Trank (${state.inventory.sprachtrank || 0})</button>
      </div>

      <div class="hud-actions">
        <button class="hud-icon-btn" id="btnLearn">${ico("book")} B1-Lernen</button>
        <button class="hud-icon-btn" id="btnBoss">${ico("boss")} Boss-Arena</button>
        <button class="hud-icon-btn" id="btnExplore">${ico("compass")} ${state.exploreMode ? "Stadt" : "Wildnis"}</button>
        <button class="hud-icon-btn" id="btnMap">${ico("map")} Karte</button>
        <button class="hud-icon-btn" id="btnProfile">${ico("user")} Charakter</button>
        <button class="hud-icon-btn" id="btnQuest">${ico("quest")} Quests</button>
        <button class="hud-icon-btn" id="btnInv">${ico("bag")} Inventar</button>
        <button class="hud-icon-btn" id="btnSkill">${ico("skill")} Skills</button>
        <button class="hud-icon-btn" id="btnAch">${ico("trophy")} Erfolge</button>
        <button class="hud-icon-btn" id="btnSaveSlot">${ico("save")} Save</button>
        <button class="hud-icon-btn" id="btnSetHud">${ico("settings")} Setup</button>
        <button class="hud-icon-btn" id="btnMenuExit">${ico("exit")} Menü</button>
      </div>

      <div class="bottom-hint glass">WASD: Bewegen · Shift: Sprint · Space: Sprung · F: Kombo (Halten: Charged) · 1: Skill · R: Burst · Q: Dodge · E: Interaktion</div>
      <div class="interaction" id="interactPrompt">Drücke <b>E</b></div>
      <div class="mobile-controls" aria-label="Touch-Steuerung">
        <button class="virtual-joystick" id="virtualJoystick" type="button" aria-label="Bewegen"></button>
        <div class="mobile-action-buttons">
          <button type="button" data-mobile-action="attack" aria-label="Angriff">ATK</button>
          <button type="button" data-mobile-action="skill" aria-label="Skill">SKL</button>
          <button type="button" data-mobile-action="burst" aria-label="Burst">BST</button>
          <button type="button" data-mobile-action="dash" aria-label="Ausweichen">DOD</button>
          <button type="button" data-mobile-action="jump" aria-label="Springen">JMP</button>
          <button type="button" data-mobile-action="interact" aria-label="Interagieren">E</button>
          <button type="button" data-mobile-action="potion" aria-label="Trank">HP</button>
        </div>
      </div>
    </div>
    <div id="subtitleBar" class="subtitle-bar"></div>
  `;

  updateHud();
  init3DScene();
  bindMobileControls(worldAbortCtrl.signal);

  document.querySelector("#btnCastAttack").onclick = () => triggerNormalOrChargedAttack(false);
  document.querySelector("#btnCastSkill").onclick = () => triggerElementalSkill();
  document.querySelector("#btnCastBurst").onclick = () => triggerElementalBurst();
  document.querySelector("#btnCastDash").onclick = () => triggerPlayerDash();
  document.querySelector("#btnLockOn").onclick = () => toggleLockOn();
  document.querySelector("#btnQuickHeal").onclick = () => useQuickPotion();
    document.querySelector("#lexiBtn").onclick = () => { sound.sfx("click"); openLearningModal("lesen"); };
  document.querySelector("#btnLearn").onclick = () => { sound.sfx("click"); openLearningModal("lesen"); };
  document.querySelector("#btnBoss").onclick = () => { sound.sfx("click"); enterBossArena3D(); };
  document.querySelector("#btnExplore").onclick = () => {
    sound.sfx("click");
    state.interiorRoom = null;
    state.exploreMode = !state.exploreMode;
    state.playerPos = state.exploreMode ? { x: 26, y: 0, z: 2 } : { x: 0, y: 0, z: 12 };
    triggerScreenPulse("rgba(56, 189, 248, 0.45)");
    saveGame();
    startWorld();
    toast(state.exploreMode ? "Wildnis & Fluss-Brücke erreicht!" : "Zurück im Stadtzentrum!");
  };
  document.querySelector("#btnMap").onclick = () => { sound.sfx("click"); openWorldMapModal(); };
  document.querySelector("#btnProfile").onclick = () => { sound.sfx("click"); openProfileModal(); };
  document.querySelector("#btnQuest").onclick = () => { sound.sfx("click"); openQuestPanel(); };
  document.querySelector("#btnInv").onclick = () => { sound.sfx("click"); openInventoryPanel(); };
  document.querySelector("#btnSkill").onclick = () => { sound.sfx("click"); openSkillTreePanel(); };
  document.querySelector("#btnAch").onclick = () => { sound.sfx("click"); openAchievementPanel(); };
  document.querySelector("#btnSaveSlot").onclick = () => { sound.sfx("click"); openSaveLoadModal(true); };
  document.querySelector("#btnSetHud").onclick = () => { sound.sfx("click"); showSettingsModal(); };
  document.querySelector("#btnMenuExit").onclick = () => { saveGame(); home(); };
}

function useQuickPotion() {
  if ((state.inventory.sprachtrank || 0) <= 0) {
    toast("Kein Sprachtrank mehr im Inventar!");
    return;
  }
  state.inventory.sprachtrank -= 1;
  state.hp = Math.min(state.maxHp, state.hp + 50);
  state.stamina = Math.min(state.maxStamina, state.stamina + 25);
  if (playerObj) {
    const effectPosition = playerObj.position.clone().add(new THREE.Vector3(0, 1.3, 0));
    playArtworkEffect("healing", effectPosition, 2.8, 0.9);
    playArtworkEffect("crystalRestore", effectPosition, 3.8, 1.0);
  }
  sound.sfx("correct");
  triggerScreenPulse("rgba(74, 222, 128, 0.45)");
  if (playerObj) spawnFloatingText(playerObj.position.clone().add(new THREE.Vector3(0, 2.3, 0)), "+50 HP", "heal");
  const btn = document.querySelector("#btnQuickHeal");
  if (btn) btn.innerHTML = `<kbd>H</kbd> ${ico("potion")} Trank (${state.inventory.sprachtrank})`;
  saveGame();
  updateHud();
}

// ============================================================================
// 8. 3D BUILDINGS, LANDMARKS, OPEN-WORLD EXPLORATION & MONSTER/BOSS MODELS
// ============================================================================
function buildDetailedBuilding({ x, z, w, h, d, wallColor, roofColor, doorFace = "east", doorTarget = null, doorLabel = "" }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.68 })
  );
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  buildingMeshes.push(body);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.45, 1.1, d + 0.45),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
  );
  plinth.position.y = 0.55;
  group.add(plinth);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.8, 0.8, d + 0.8),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.55 })
  );
  roof.position.y = h + 0.4;
  roof.castShadow = true;
  group.add(roof);

  const winMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    roughness: 0.2
  });
  const floors = Math.max(2, Math.floor(h / 3.5));
  for (let f = 1; f < floors; f++) {
    const wy = f * 3.3 + 0.8;
    [-d * 0.28, d * 0.28].forEach(wz => {
      const winX = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 1.4, 1.3), winMat);
      winX.position.set(0, wy, wz);
      group.add(winX);
    });
    [-w * 0.28, w * 0.28].forEach(wx => {
      const winZ = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, d + 0.14), winMat);
      winZ.position.set(wx, wy, 0);
      group.add(winZ);
    });
  }

  if (doorTarget) {
    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(doorFace === "east" || doorFace === "west" ? 0.28 : 2.3, 3.1, doorFace === "east" || doorFace === "west" ? 2.3 : 0.28),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(doorFace === "east" || doorFace === "west" ? 1.4 : 2.8, 0.22, doorFace === "east" || doorFace === "west" ? 2.8 : 1.4),
      new THREE.MeshStandardMaterial({ color: roofColor })
    );
    const triggerPos = new THREE.Vector3(x, 0, z);
    if (doorFace === "east") {
      doorMesh.position.set(w / 2 + 0.08, 1.55, 0);
      awning.position.set(w / 2 + 0.65, 3.25, 0);
      triggerPos.x += w / 2 + 1.8;
    }
    if (doorFace === "west") {
      doorMesh.position.set(-w / 2 - 0.08, 1.55, 0);
      awning.position.set(-w / 2 - 0.65, 3.25, 0);
      triggerPos.x -= w / 2 + 1.8;
    }
    if (doorFace === "south") {
      doorMesh.position.set(0, 1.55, d / 2 + 0.08);
      awning.position.set(0, 3.25, d / 2 + 0.65);
      triggerPos.z += d / 2 + 1.8;
    }
    group.add(doorMesh, awning);

    interactables.push({
      type: "door",
      label: doorLabel,
      pos: triggerPos,
      action: doorTarget
    });
  }

  scene.add(group);
  colliders.push({ x, z, rx: w / 2 + 0.65, rz: d / 2 + 0.65 });
}

function buildCityLandmark(cityId) {
  const landmarkGroup = new THREE.Group();
  landmarkGroup.position.set(0, 0, -22);

  if (cityId === "berlin") {
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
    [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].forEach(px => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 8.5, 12), pillarMat);
      col.position.set(px, 4.25, 0);
      col.castShadow = true;
      landmarkGroup.add(col);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.6, 3.2), pillarMat);
    beam.position.set(0, 9.2, 0);
    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.2, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.5 })
    );
    crown.position.set(0, 11.2, 0);
    landmarkGroup.add(beam, crown);
    colliders.push({ x: 0, z: -22, rx: 8.8, rz: 1.8 });
  } else if (cityId === "frankfurt") {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6.5, 24, 6.5), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.7, roughness: 0.2 }));
    tower.position.set(0, 12, -2);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.6, 6, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 1.2 }));
    spire.position.set(0, 26.5, -2);
    landmarkGroup.add(tower, spire);
    colliders.push({ x: 0, z: -24, rx: 3.6, rz: 3.6 });
  } else if (cityId === "freiburg") {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.4, 7, 12), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }));
    trunk.position.set(0, 3.5, 0);
    const solarCanopy = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 2.5, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x10b981, emissiveIntensity: 0.6, metalness: 0.6 }));
    solarCanopy.position.set(0, 7.5, 0);
    landmarkGroup.add(trunk, solarCanopy);
    colliders.push({ x: 0, z: -22, rx: 1.6, rz: 1.6 });
  } else if (cityId === "hamburg") {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(34, 14), new THREE.MeshStandardMaterial({ color: 0x0369a1, emissive: 0x0c4a6e, emissiveIntensity: 0.5, roughness: 0.15 }));
        water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0.04, -3);
    const shipHull = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 3.8), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }));
    shipHull.position.set(0, 1.1, -3);
    const container = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.8, 2.8), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
    container.position.set(-1, 3.0, -3);
    landmarkGroup.add(water, shipHull, container);
    colliders.push({ x: 0, z: -25, rx: 6.0, rz: 2.4 });
  } else if (cityId === "koeln") {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65 });
    [-3.2, 3.2].forEach(tx => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 14, 3.2), stoneMat);
      base.position.set(tx, 7, 0);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 8.5, 4), stoneMat);
      spire.rotation.y = Math.PI / 4;
      spire.position.set(tx, 18.2, 0);
      landmarkGroup.add(base, spire);
    });
    colliders.push({ x: 0, z: -22, rx: 5.2, rz: 2.2 });
  } else if (cityId === "muenchen") {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6.2, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x1d4ed8, emissiveIntensity: 0.5, transparent: true, opacity: 0.85 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.25, 12, 48), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 1.1 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.4;
    landmarkGroup.add(dome, ring);
    colliders.push({ x: 0, z: -22, rx: 6.2, rz: 6.2 });
  }

  scene.add(landmarkGroup);
}

function build3DMonsterModel(kind = "wraith") {
  const g = new THREE.Group();
  const isGolem = kind === "golem";
  const bodyColor = isGolem ? 0x475569 : 0x6d28d9;
  const glowColor = isGolem ? 0xf59e0b : 0xf43f5e;

  const torso = new THREE.Mesh(
    isGolem ? new THREE.BoxGeometry(1.2, 1.3, 0.85) : new THREE.ConeGeometry(0.65, 1.5, 8),
    toonMat(bodyColor, glowColor, 0.35)
  );
  torso.position.y = 1.35;
  torso.castShadow = true;

  const head = new THREE.Mesh(
    isGolem ? new THREE.BoxGeometry(0.62, 0.52, 0.58) : new THREE.OctahedronGeometry(0.38, 1),
    toonMat(0x1e1b4b, glowColor, 0.7)
  );
  head.position.y = 2.25;

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, 0.28), toonMat(bodyColor));
  leftArm.position.set(-0.82, 1.35, 0);
  const rightArm = leftArm.clone();
  rightArm.position.set(0.82, 1.35, 0);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.04, 8, 28), new THREE.MeshBasicMaterial({ color: glowColor }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;

  g.add(torso, head, leftArm, rightArm, ring);
  return { mesh: g, torso, head, leftArm, rightArm };
}

function spawnEnemyMonster(x, z, index) {
  const isGolem = index % 2 === 1;
  const rig = build3DMonsterModel(isGolem ? "golem" : "wraith");
  rig.mesh.position.set(x, 0, z);
  scene.add(rig.mesh);

  const maxHp = (isGolem ? 110 : 75) + state.level * 15;
  enemyMonsters.push({
    ...rig,
    name: isGolem ? "Grammatik-Golem" : "Syntax-Wraith",
    homeX: x,
    homeZ: z,
    hp: maxHp,
    maxHp,
    dmg: isGolem ? 15 : 10,
    phase: index * 2.1,
    hitFlash: 0,
    attackTimer: 1.4
  });
}

function build3DBossModel(cityId) {
  const root = new THREE.Group();
  const bossColors = {
    berlin: 0x0284c7, frankfurt: 0xd97706, freiburg: 0x059669,
    hamburg: 0x2563eb, koeln: 0x7c3aed, muenchen: 0xe11d48
  };
  const primary = bossColors[cityId] || 0x7c3aed;
  const armor = toonMat(primary, primary, 0.28);
  const dark = toonMat(0x101827, primary, 0.42);
  const silver = toonMat(0xcbd5e1, 0x64748b, 0.16);
  const gold = toonMat(0xfacc15, 0xd97706, 0.65);
  const glow = new THREE.MeshStandardMaterial({ color: primary, emissive: primary, emissiveIntensity: 1.3, metalness: 0.5, roughness: 0.28 });

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 0.8), dark);
  pelvis.position.y = 1.35;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.72, 1.8, 10), dark);
  torso.position.y = 2.52;
  torso.castShadow = true;
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.08, 0.55), armor);
  chestPlate.position.set(0, 2.72, 0.48);
  chestPlate.rotation.x = -0.08;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.30, 1), glow);
  core.position.set(0, 2.66, 0.80);

  const head = new THREE.Group();
  head.position.set(0, 3.82, 0.06);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 14), silver);
  face.scale.set(0.88, 1.08, 0.80);
  face.castShadow = true;
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.18), dark);
  mask.position.set(0, -0.04, 0.40);
  const eyes = [-1, 1].map(side => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
    eye.position.set(side * 0.16, -0.02, 0.51);
    return eye;
  });
  head.add(face, mask, ...eyes);

  const buildArm = side => {
    const arm = new THREE.Group();
    arm.position.set(side * 1.05, 3.0, 0);
    const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 0), armor);
    shoulder.scale.set(1.25, 0.9, 1.0);
    shoulder.position.x = side * 0.22;
    shoulder.castShadow = true;
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.65, 4, 8), dark);
    upper.position.set(side * 0.24, -0.58, 0);
    upper.rotation.z = side * -0.12;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.55, 4, 8), armor);
    forearm.position.set(side * 0.29, -1.20, 0.08);
    forearm.rotation.z = side * 0.10;
    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.56, 0.6), silver);
    gauntlet.position.set(side * 0.32, -1.64, 0.10);
    arm.add(shoulder, upper, forearm, gauntlet);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  const legs = [];
  [-1, 1].forEach(side => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.43, 1.28, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.60, 4, 8), armor);
    thigh.position.y = -0.44;
    const knee = new THREE.Mesh(new THREE.DodecahedronGeometry(0.33, 0), gold);
    knee.position.set(0, -0.88, 0.10);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.55, 4, 8), dark);
    shin.position.set(0, -1.27, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.30, 0.90), silver);
    foot.position.set(0, -1.62, 0.18);
    foot.castShadow = true;
    leg.add(thigh, knee, shin, foot);
    legs.push(leg);
  });

  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.09, 12, 40), gold);
  halo.position.set(0, 4.22, -0.34);
  halo.rotation.x = 0.22;
  const backRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.055, 10, 32), glow);
  backRing.position.set(0, 2.72, -0.56);
  backRing.rotation.y = Math.PI / 2;

  const crown = new THREE.Group();
  crown.position.y = 0.43;
  const crownColor = cityId === "freiburg" ? 0x4ade80 : cityId === "hamburg" ? 0x38bdf8 : primary;
  [-1, 1].forEach(side => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.88, 6), toonMat(crownColor, crownColor, 0.45));
    horn.position.set(side * 0.44, 0.34, -0.04);
    horn.rotation.z = side * -0.38;
    crown.add(horn);
  });
  if (cityId === "berlin" || cityId === "koeln" || cityId === "muenchen") {
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 1), gold);
    crest.position.y = 0.55;
    crown.add(crest);
  }
  head.add(crown);

  const orbitBlades = [];
  for (let index = 0; index < 4; index++) {
    const blade = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), glow);
    const angle = (index / 4) * Math.PI * 2;
    blade.position.set(Math.cos(angle) * 1.5, 2.8 + (index % 2) * 0.45, Math.sin(angle) * 0.7 - 0.55);
    blade.scale.set(0.58, 1.9, 0.52);
    blade.rotation.z = -angle * 0.35;
    blade.castShadow = true;
    root.add(blade);
    orbitBlades.push(blade);
  }

  if (cityId === "freiburg") {
    for (let side = -1; side <= 1; side += 2) {
      const branch = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.3, 5), toonMat(0x15803d, 0x4ade80, 0.4));
      branch.position.set(side * 0.8, 3.85, -0.35);
      branch.rotation.z = side * -0.55;
      root.add(branch);
    }
  }

  root.add(pelvis, torso, chestPlate, core, head, leftArm, rightArm, ...legs, halo, backRing);
  return { mesh: root, head, halo, leftArm, rightArm, orbitBlades };
}

function applyDamageToEnemy(m, amount, isCrit = false) {
  m.hp = Math.max(0, m.hp - amount);
  m.hitFlash = 0.18;
  sound.sfx("hit");
  screenShakeTimer = 0.12;
  gainBurstEnergy(14);
  spawnFloatingText(m.mesh.position.clone().add(new THREE.Vector3(0, 2.4, 0)), `-${amount}`, isCrit ? "crit" : "");

  if (m.hp === 0) {
    scene.remove(m.mesh);
    if (lockedTarget === m) lockedTarget = null;
    state.phantomsDefeated = (state.phantomsDefeated || 0) + 1;
    state.inventory.phantom_essenz = (state.inventory.phantom_essenz || 0) + 1;
    if (Math.random() < 0.45) state.inventory.sprachkristall = (state.inventory.sprachkristall || 0) + 1;
    addXp(50);
    toast(`${m.name} besiegt! (+50 XP & Loot erhalten)`);
  }
}

function applyDamageToBoss3D(amount, isCrit = false) {
  if (!activeBoss3D || activeBoss3D.hp <= 0) return;
  activeBoss3D.hp = Math.max(0, activeBoss3D.hp - amount);
  activeBoss3D.hitFlash = 0.18;
  sound.sfx("hit");
  screenShakeTimer = 0.16;
  gainBurstEnergy(18);
  spawnFloatingText(activeBoss3D.mesh.position.clone().add(new THREE.Vector3(0, 4.5, 0)), `-${amount}`, isCrit ? "crit" : "");

  if (activeBoss3D.hp <= activeBoss3D.maxHp * 0.5 && activeBoss3D.phase === 1) {
    activeBoss3D.phase = 2;
    toast(`PHASE 2! ${activeBoss3D.name} entfesselt seine ultimative B1-Aura!`);
    openBossQuizChallenge();
  }

  updateHud();

  if (activeBoss3D.hp === 0) {
    playArtworkEffect("bossDefeat", activeBoss3D.mesh.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 4.5, 1.4);
    scene.remove(activeBoss3D.mesh);
    bossAoeZones.forEach(z => scene.remove(z.mesh));
    bossAoeZones = [];
    if (!state.defeatedBosses.includes(state.cityId)) state.defeatedBosses.push(state.cityId);
    state.inventory.gold_relikt = (state.inventory.gold_relikt || 0) + 1;
    addXp(140);
    sound.startBgm("city");
    toast(`SIEG! ${activeBoss3D.name} wurde bezwungen! (+140 XP & Antikes Reichs-Relikt)`);
    activeBoss3D = null;
    lockedTarget = null;
    updateHud();
  }
}

function openBossQuizChallenge() {
  if (!activeBoss3D) return;
  const pool = CURRICULUM.grammatik.questions;
  const q = pool[Math.floor(Math.random() * pool.length)];
  const o = document.createElement("div");
    o.className = "dialog-overlay";
  o.innerHTML = `
    <div class="dialog" style="max-width:620px;">
      <h2>${ico("boss")} BOSS-KONTER: ${activeBoss3D.name}</h2>
      <p style="color:var(--cyan); margin-bottom:10px;">Beantworte die B1-Frage richtig, um den Ultimate-Angriff des Bosses zu brechen!</p>
      <div class="rpg-card">
        <p style="font-weight:700; margin-bottom:10px;">${q.question}</p>
        <div style="display:grid; gap:8px;">
          ${q.answers.map((a, i) => `<button class="game-button" data-bq="${i}" style="text-align:left;">${a}</button>`).join("")}
        </div>
      </div>
    </div>
  `;
  document.body.append(o);
  o.querySelectorAll("[data-bq]").forEach(btn => btn.onclick = () => {
    const picked = Number(btn.dataset.bq);
    o.remove();
    if (picked === q.correct) {
      sound.sfx("correct");
      toast("KONTER ERFOLGREICH! Massiver Resonanzschaden am Boss!");
      applyDamageToBoss3D(95, true);
    } else {
      damagePlayer(24);
    }
  });
}

function enterBossArena3D() {
  const city = CITIES[state.cityId];
  state.interiorRoom = "BossArena3D";
  startWorld();
  sound.startBgm("boss");
  toast(`3D BOSS-ARENA: ${city.boss.name} erscheint!`);
}

function init3DScene() {
  const city = CITIES[state.cityId];
  const host = document.querySelector("#world");
  const graphics = GRAPHICS_PRESETS[state.graphicsQuality] || GRAPHICS_PRESETS.high;
  worldAbortCtrl = new AbortController();
  const { signal } = worldAbortCtrl;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(city.skyColor);
  scene.fog = new THREE.Fog(city.skyColor, state.weather === "fog" ? 14 : 52, state.weather === "fog" ? 72 : 185);

  camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 300);
  renderer = new THREE.WebGLRenderer({ antialias: graphics.antialias });
  renderer.setPixelRatio(Math.min(devicePixelRatio, graphics.pixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = state.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  host.append(renderer.domElement);

  if (!LOW_POWER_RENDERING && graphics.postProcessing) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight),
      0.32,
      0.55,
      0.85
    ));
    composer.addPass(new OutputPass());
  } else {
    composer = null;
  }

  hemiLight = new THREE.HemisphereLight(0xffffff, 0x3f5469, 1.55);
  scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xffe5b8, 2.1);
  sunLight.position.set(-28, 48, 24);
  sunLight.castShadow = state.shadows;
  sunLight.shadow.mapSize.width = graphics.shadowMapSize;
  sunLight.shadow.mapSize.height = graphics.shadowMapSize;
  scene.add(sunLight);

  colliders = [];
  buildingMeshes = [];
  interactables = [];
  vehicles = [];
  streetLights = [];
  npcMeshes = [];
  enemyMonsters = [];
  projectiles = [];
  fountainDrops = [];
  waterfallDrops = [];
  waterMeshes = [];
  fireflies = null;
  activeBoss3D = null;
  bossAoeZones = [];
  lockedTarget = null;

  if (state.interiorRoom === "BossArena3D") {
    buildBossArena3DScene(city);
  } else if (state.interiorRoom) {
    buildInteriorScene(state.interiorRoom, city);
  } else {
    buildExteriorCityScene(city);
  }

  const backgroundArtwork = state.interiorRoom === "BossArena3D"
    ? cityArenaArtwork()
    : state.interiorRoom ? null : cityBackgroundArtwork();
  loadSceneArtwork(backgroundArtwork, scene);

  rainSystem = null;
  if (state.weather === "rain" && !state.interiorRoom) {
    const rainGeo = new THREE.BufferGeometry();
    const rainCount = 1100;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount * 3; i += 3) {
      rainPos[i] = (Math.random() - 0.5) * 95;
      rainPos[i + 1] = Math.random() * 28;
      rainPos[i + 2] = (Math.random() - 0.5) * 95;
    }
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    rainSystem = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbbeeff, size: 0.18, transparent: true, opacity: 0.78 }));
    scene.add(rainSystem);
  }

  playerRig = create3DCharacter(state.character, 1.0);
  playerObj = playerRig.root;
  if (state.interiorRoom === "BossArena3D") {
    playerObj.position.set(0, 0, 13);
  } else if (state.interiorRoom) {
    playerObj.position.set(0, 0, 7.5);
  } else {
    playerObj.position.set(state.playerPos.x || 0, 0, state.playerPos.z || 12);
  }
  scene.add(playerObj);

  lexiRig = create3DLexi();
  lexiObj = lexiRig.root;
  lexiObj.position.set(playerObj.position.x + 1.1, 1.8, playerObj.position.z);
  scene.add(lexiObj);

  clock = new THREE.Clock();
  lastRenderedAt = 0;
  worldReady = true;
  updateHud();
  animateLoop();

  renderer.domElement.addEventListener("pointerdown", e => {
    if (e.button === 0) {
      isChargingAttack = true;
      chargeHoldTime = 0;
    }
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  }, { signal });

  window.addEventListener("pointerup", e => {
    if (e.button === 0 && isChargingAttack && worldReady) {
      if (chargeHoldTime >= 0.45) triggerNormalOrChargedAttack(true);
      isChargingAttack = false;
      chargeHoldTime = 0;
    }
    dragging = false;
  }, { signal });

  window.addEventListener("pointermove", e => {
    if (!dragging || !worldReady) return;
    yaw -= (e.clientX - lastX) * state.camSensitivity;
    pitch = Math.max(0.05, Math.min(0.85, pitch + (e.clientY - lastY) * (state.camSensitivity * 0.7)));
    lastX = e.clientX;
    lastY = e.clientY;
  }, { signal });

  renderer.domElement.addEventListener("wheel", e => {
    if (!worldReady) return;
    state.camDistance = THREE.MathUtils.clamp(state.camDistance + e.deltaY * 0.005, 4.5, 14);
  }, { signal, passive: true });

  window.addEventListener("keydown", e => {
    if (!worldReady) return;
    const dialog = document.querySelector(".dialog-overlay");
    if (e.key === "Escape") {
      if (dialog) {
        dialog.remove();
      } else {
        saveGame();
        home();
      }
      return;
    }
    if (dialog) return;
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (e.code === "Space" && isGrounded) {
      velY = 7.4;
      isGrounded = false;
      sound.sfx("jump");
    }
    if (e.key === "Tab") { e.preventDefault(); toggleLockOn(); }
    if (k === "f" && !isChargingAttack) {
      isChargingAttack = true;
      chargeHoldTime = 0;
      triggerNormalOrChargedAttack(false);
    }
    if (k === "1") triggerElementalSkill();
    if (k === "r" || k === "2") triggerElementalBurst();
    if (k === "q") triggerPlayerDash();
    if (k === "h") useQuickPotion();
    if (k === "e" && activeInteract) handleInteraction(activeInteract);
  }, { signal });

  window.addEventListener("keyup", e => {
    const k = e.key.toLowerCase();
    keys[k] = false;
    if (k === "f" && isChargingAttack && worldReady) {
      if (chargeHoldTime >= 0.45) triggerNormalOrChargedAttack(true);
      isChargingAttack = false;
      chargeHoldTime = 0;
    }
  }, { signal });
}

function buildBossArena3DScene(city) {
  scene.background = new THREE.Color(0x130b24);
  scene.fog = new THREE.Fog(0x130b24, 22, 65);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(22, 48),
    new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.55 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const arenaRing = new THREE.Mesh(
    new THREE.RingGeometry(21.2, 22.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
  );
  arenaRing.rotation.x = -Math.PI / 2;
  arenaRing.position.y = 0.04;
  scene.add(arenaRing);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const px = Math.cos(ang) * 20;
    const pz = Math.sin(ang) * 20;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 8, 10), toonMat(0x312e81, 0x6366f1, 0.3));
    pillar.position.set(px, 4, pz);
    scene.add(pillar);
  }

  const bossRig = build3DBossModel(state.cityId);
  bossRig.mesh.position.set(0, 0, -6);
  scene.add(bossRig.mesh);

  const maxHp = (city.boss.hp || 260) + state.level * 40;
  activeBoss3D = {
    ...bossRig,
    name: city.boss.name,
    level: state.level + 2,
    phase: 1,
    hp: maxHp,
    maxHp,
    hitFlash: 0,
    attackTimer: 2.2
  };
  lockedTarget = activeBoss3D;

  const bossPortrait = document.querySelector("#boss3DPortrait");
  if (bossPortrait) {
    loadTransparentArtwork(cityBossArtwork(), (texture) => {
      bossPortrait.src = texture.image.toDataURL("image/png");
      bossPortrait.hidden = false;
      texture.dispose();
    }, scene);
  }
  playArtworkEffect("bossSpawn", new THREE.Vector3(0, 2.2, -7.5), 4.2, 1.5);

  const exitPad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.5, 0.15, 24),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2 })
  );
  exitPad.position.set(0, 0.08, 17);
  scene.add(exitPad);
  interactables.push({
    type: "custom",
    label: `Boss-Arena verlassen → Zurück nach ${city.name}`,
    pos: new THREE.Vector3(0, 0, 17),
    action: () => exitInterior()
  });
}

function buildExteriorCityScene(city) {
  const groundGeo = new THREE.PlaneGeometry(240, 240, 48, 48);
  const posAttr = groundGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const gx = posAttr.getX(i);
    const gy = posAttr.getY(i);
    const distFromCenter = Math.hypot(gx, gy);
    if (distFromCenter > 34) {
      const hill = Math.sin(gx * 0.09) * Math.cos(gy * 0.09) * 2.2;
      posAttr.setZ(i, hill);
    }
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshStandardMaterial({ color: state.exploreMode ? 0x2d5a3c : 0x475569, roughness: 0.88 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(11, 140), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }));
  roadNS.rotation.x = -Math.PI / 2;
  roadNS.position.set(0, 0.02, -10);
  scene.add(roadNS);

  const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(140, 11), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }));
  roadEW.rotation.x = -Math.PI / 2;
  roadEW.position.set(0, 0.02, 2);
  scene.add(roadEW);

  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, 24);
  [-4.8, 4.8].forEach(gx => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.2, 9.5, 2.2), toonMat(0x64748b));
    tower.position.set(gx, 4.75, 0);
    gateGroup.add(tower);
  });
  const arch = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.8, 2.4), toonMat(0x334155, 0x38bdf8, 0.25));
  arch.position.set(0, 9.2, 0);
  gateGroup.add(arch);
  scene.add(gateGroup);

  const lakeWater = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 68),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.45, roughness: 0.15, transparent: true, opacity: 0.88 })
  );
  lakeWater.rotation.x = -Math.PI / 2;
  lakeWater.position.set(31, 0.05, -6);
  scene.add(lakeWater);
  waterMeshes.push(lakeWater);

  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(26, 0.45, 7.5), toonMat(0x94a3b8));
  bridgeDeck.position.set(31, 0.35, 2);
  scene.add(bridgeDeck);

  const cliff = new THREE.Mesh(new THREE.BoxGeometry(22, 14, 6), toonMat(0x475569));
  cliff.position.set(31, 7, -40);
  scene.add(cliff);

  for (let i = 0; i < 24; i++) {
    const wf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
    scene.add(wf);
    waterfallDrops.push({ mesh: wf, xOffset: (Math.random() - 0.5) * 10, phase: Math.random() });
  }

  const ruinGroup = new THREE.Group();
  ruinGroup.position.set(-29, 0, 26);
  [[-3, -3, 5.5], [3, -3, 4.2], [-3, 3, 6.2], [3, 3, 3.5]].forEach(([rx, rz, rh]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, rh, 10), toonMat(0x94a3b8));
    col.position.set(rx, rh / 2, rz);
    ruinGroup.add(col);
  });
  const altar = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), toonMat(0x34d399, 0x10b981, 1.3));
  altar.position.set(0, 1.8, 0);
  ruinGroup.add(altar);
  scene.add(ruinGroup);

  const plaza = new THREE.Mesh(new THREE.CircleGeometry(15, 64), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.025, -18);
  scene.add(plaza);

  const fountainBasin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.65, 24), toonMat(0xcbd5e1));
  fountainBasin.position.set(0, 0.32, -12.5);
  const fountainWater = new THREE.Mesh(new THREE.CircleGeometry(2.45, 24), toonMat(0x38bdf8, 0x0284c7, 0.75));
      fountainWater.rotation.x = -Math.PI / 2;
  fountainWater.position.set(0, 0.66, -12.5);
  scene.add(fountainBasin, fountainWater);
  colliders.push({ x: 0, z: -12.5, rx: 2.8, rz: 2.8 });

  for (let i = 0; i < 18; i++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
    scene.add(drop);
    fountainDrops.push({ mesh: drop, angle: (i / 18) * Math.PI * 2, phase: i * 0.35 });
  }

  [[-7.5, -14.5, 0], [7.5, -14.5, Math.PI], [-7.5, -5.5, 0], [7.5, -5.5, Math.PI]].forEach(([bx, bz, rot]) => {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 2.2), toonMat(0x92400e));
    seat.position.y = 0.52;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 2.2), toonMat(0x78350f));
    back.position.set(-0.3, 0.85, 0);
    bench.add(seat, back);
    bench.position.set(bx, 0, bz);
    bench.rotation.y = rot;
    scene.add(bench);
  });

  const noticeBoard = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 0.25), toonMat(0x78350f, 0xfacc15, 0.25));
  noticeBoard.position.set(6.5, 1.1, 7.5);
  scene.add(noticeBoard);
  interactables.push({
    type: "custom",
    label: "Stadt-Schwarzes Brett (Aufträge & Hinweise lesen)",
    pos: new THREE.Vector3(6.5, 0, 7.5),
    action: () => openQuestPanel()
  });

  buildDetailedBuilding({
    x: -16, z: -16, w: 9, h: 13, d: 11,
    wallColor: 0xe2e8f0, roofColor: 0x1e3a8a,
    doorFace: "east",
    doorLabel: "Hauptbahnhof (Stasiun Kereta Antarkota) betreten",
    doorTarget: () => enterInterior("Hauptbahnhof")
  });

  buildDetailedBuilding({
    x: 16, z: -16, w: 9, h: 15, d: 11,
    wallColor: 0xcbd5e1, roofColor: 0x0f766e,
    doorFace: "west",
    doorLabel: "Stadtbibliothek (Perpustakaan B1) betreten",
    doorTarget: () => enterInterior("Stadtbibliothek")
  });

  buildDetailedBuilding({
    x: -16, z: 16, w: 8, h: 9, d: 9,
    wallColor: 0xfde68a, roofColor: 0x78350f,
    doorFace: "east",
    doorLabel: "Café Zukunft (Gasthaus & Erholung) betreten",
    doorTarget: () => enterInterior("Café Zukunft")
  });

  buildDetailedBuilding({ x: 16, z: 16, w: 9, h: 17, d: 10, wallColor: 0x94a3b8, roofColor: 0x334155 });
  buildDetailedBuilding({ x: -18, z: -34, w: 10, h: 19, d: 10, wallColor: 0x64748b, roofColor: 0x1e293b });
  buildDetailedBuilding({ x: 18, z: -34, w: 10, h: 14, d: 10, wallColor: 0xd6d3d1, roofColor: 0x44403c });

  for (let i = 0; i < 16; i++) {
    const tx = (i % 2 === 0 ? -1 : 1) * (8.4 + (i % 4) * 1.4);
    const tz = -32 + i * 4.2;
    if (Math.abs(tz - 2) < 6) continue;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.4, 8), toonMat(0x5c4033));
    trunk.position.set(tx, 1.2, tz);
    trunk.castShadow = true;
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), toonMat(0x15803d));
    crown.position.set(tx, 3.2, tz);
    crown.castShadow = true;
    scene.add(crown);
    colliders.push({ x: tx, z: tz, rx: 0.7, rz: 0.7 });
  }

  [[-6.5, -24], [6.5, -24], [-6.5, -6], [6.5, -6], [-6.5, 12], [6.5, 12]].forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.2, 8), toonMat(0x0f172a));
    pole.position.set(lx, 2.6, lz);
    scene.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.8 }));
    bulb.position.set(lx, 5.3, lz);
    scene.add(bulb);
    const pLight = new THREE.PointLight(0xfef08a, 0, 18);
    pLight.position.set(lx, 5.1, lz);
    scene.add(pLight);
    streetLights.push(pLight);
  });

  const ffGeo = new THREE.BufferGeometry();
  const ffCount = 90;
  const ffPos = new Float32Array(ffCount * 3);
  for (let i = 0; i < ffCount * 3; i += 3) {
    ffPos[i] = (Math.random() - 0.5) * 65;
    ffPos[i + 1] = 0.8 + Math.random() * 4.5;
    ffPos[i + 2] = (Math.random() - 0.5) * 65;
  }
  ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPos, 3));
  fireflies = new THREE.Points(ffGeo, new THREE.PointsMaterial({ color: 0xfacc15, size: 0.22, transparent: true, opacity: 0 }));
  scene.add(fireflies);

  [0xef4444, 0x3b82f6, 0xf59e0b].forEach((carColor, idx) => {
    const car = new THREE.Group();
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 3.8), toonMat(carColor));
    chassis.position.y = 0.58;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.68, 2.05), toonMat(0xe2e8f0));
    cabin.position.set(0, 1.23, -0.18);
    cabin.castShadow = true;
    car.add(chassis, cabin);

    const glassMaterial = new THREE.MeshStandardMaterial({
      color: 0x164e63,
      emissive: 0x082f49,
      emissiveIntensity: 0.22,
      metalness: 0.25,
      roughness: 0.2
    });
    const sideWindowGeometry = new THREE.BoxGeometry(0.035, 0.38, 0.78);
    [-1, 1].forEach(side => {
      const sideWindow = new THREE.Mesh(sideWindowGeometry, glassMaterial);
      sideWindow.position.set(side * 0.79, 1.29, -0.17);
      car.add(sideWindow);
    });
    const frontWindow = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.36, 0.035), glassMaterial);
    frontWindow.position.set(0, 1.3, -1.22);
    const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.36, 0.035), glassMaterial);
    rearWindow.position.set(0, 1.3, 0.86);
    car.add(frontWindow, rearWindow);

    const headlightMaterial = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfacc15,
      emissiveIntensity: 0.7
    });
    const tailLightMaterial = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.45
    });
    [-0.62, 0.62].forEach(x => {
      const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.07), headlightMaterial);
      headlight.position.set(x, 0.67, -1.92);
      const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.17, 0.07), tailLightMaterial);
      tailLight.position.set(x, 0.64, 1.92);
      car.add(headlight, tailLight);
    });

    const wheels = [];
    [-1, 1].forEach(side => {
      [-1.22, 1.22].forEach(axleZ => {
        const wheel = new THREE.Group();
        wheel.position.set(side * 0.9, 0.38, axleZ);
        const tire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.36, 0.24, 20),
          new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 })
        );
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true;
        tire.receiveShadow = true;
        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.21, 0.21, 0.26, 16),
          toonMat(0x94a3b8, 0x475569)
        );
        rim.rotation.z = Math.PI / 2;
        const hub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.075, 0.075, 0.28, 12),
          toonMat(0xcbd5e1, 0x64748b)
        );
        hub.rotation.z = Math.PI / 2;
        wheel.add(tire, rim, hub);
        car.add(wheel);
        wheels.push(wheel);
      });
    });

    const laneX = idx % 2 === 0 ? -2.6 : 2.6;
    const dir = laneX < 0 ? 1 : -1;
    car.position.set(laneX, 0, -50 + idx * 35);
    car.rotation.y = dir > 0 ? Math.PI : 0;
    scene.add(car);
    vehicles.push({ mesh: car, wheels, dir, speed: 7 + idx * 1.5 });
  });

  const terminalMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 2.3, 16), toonMat(0x38bdf8, 0x0284c7, 1.3));
  terminalMesh.position.set(-7.2, 1.15, -10);
  scene.add(terminalMesh);
  interactables.push({ type: "terminal", label: "B1-Wissens-Terminal öffnen", pos: new THREE.Vector3(-7.2, 0, -10) });

  const chestId = `${state.cityId}_chest`;
  if (!state.openedChests.includes(chestId)) {
    const chestMesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.9), toonMat(0xfacc15, 0xb45309, 0.8));
    chestMesh.position.set(10.5, 0.45, -26);
    scene.add(chestMesh);
    interactables.push({ type: "chest", id: chestId, mesh: chestMesh, label: "Versteckte Schatztruhe öffnen", pos: new THREE.Vector3(10.5, 0, -26) });
  }

  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.24, 16, 64), toonMat(0x38bdf8, 0x0ea5e9, 1.8));
  ring.position.set(0, 3.8, -32);
  ring.name = "bossPortalRing";
  scene.add(ring);
  playArtworkEffect("portal", new THREE.Vector3(0, 2.2, -32), 3.8, 1.15);
  interactables.push({ type: "boss", label: `3D Boss-Arena betreten (${city.boss.name})`, pos: new THREE.Vector3(0, 0, -31) });

  buildCityLandmark(state.cityId);

  city.npcs.forEach((nData, idx) => {
    const rig = create3DCharacter(nData.id, 1.0);
    rig.root.position.set(nData.pos[0], 0, nData.pos[2]);

    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    marker.position.y = 2.55;
    rig.root.add(marker);

    scene.add(rig.root);
    npcMeshes.push({
      data: nData,
      rig,
      mesh: rig.root,
      marker,
      homeX: nData.pos[0],
      homeZ: nData.pos[2],
      phase: idx * 1.7
    });
  });

  if (state.exploreMode) {
    spawnEnemyMonster(-9.5, 8.5, 0);
    spawnEnemyMonster(9.5, -4.5, 1);
    spawnEnemyMonster(22.0, 10.0, 2);
  }
}

function buildInteriorScene(roomName, city) {
  scene.background = new THREE.Color(0x0f172a);
  scene.fog = new THREE.Fog(0x0f172a, 18, 45);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshStandardMaterial({ color: roomName === "Café Zukunft" ? 0x78350f : 0x334155, roughness: 0.6 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMat = toonMat(0x1e293b);
  [[0, -11, 24, 7, 0.6], [-11.5, 0, 0.6, 7, 24], [11.5, 0, 0.6, 7, 24]].forEach(([wx, wz, ww, wh, wd]) => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), wallMat);
    w.position.set(wx, wh / 2, wz);
    scene.add(w);
    colliders.push({ x: wx, z: wz, rx: ww / 2 + 0.5, rz: wd / 2 + 0.5 });
  });

  const desk = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.2, 1.6), toonMat(0xd97706));
  desk.position.set(0, 0.6, -5);
  scene.add(desk);
  colliders.push({ x: 0, z: -5, rx: 3.5, rz: 1.0 });

  if (roomName === "Hauptbahnhof") {
    interactables.push({
      type: "custom",
      label: "Fahrkartenautomat (Reise in andere Städte öffnen)",
      pos: new THREE.Vector3(0, 0, -3.2),
      action: () => openWorldMapModal()
    });
  } else if (roomName === "Stadtbibliothek") {
    interactables.push({
      type: "custom",
      label: "B1-Lernarchiv (Alle 6 Kompetenzen öffnen)",
      pos: new THREE.Vector3(0, 0, -3.2),
      action: () => openLearningModal("lesen")
    });
  } else {
    interactables.push({
      type: "custom",
      label: "Kaffee & Apfelstrudel bestellen (+100 HP & Stamina)",
      pos: new THREE.Vector3(0, 0, -3.2),
      action: () => {
        state.hp = state.maxHp;
        state.stamina = state.maxStamina;
        sound.sfx("correct");
        triggerScreenPulse("rgba(74, 222, 128, 0.5)");
        updateHud();
        toast("HP und Stamina wurden vollständig aufgefüllt!");
      }
    });
  }

  const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 0.4), toonMat(0x38bdf8, 0x0284c7, 0.9));
  exitDoor.position.set(0, 1.6, 10.5);
  scene.add(exitDoor);
  interactables.push({
    type: "custom",
    label: `Gebäude verlassen → Zurück nach ${city.name}`,
    pos: new THREE.Vector3(0, 0, 9.2),
    action: () => exitInterior()
  });
}

function enterInterior(roomName) {
  sound.sfx("door");
  state.interiorRoom = roomName;
  startWorld();
  toast(`${roomName} betreten`);
}

function exitInterior() {
  sound.sfx("door");
  state.interiorRoom = null;
  startWorld();
}

function handleInteraction(target) {
  if (target.kind === "npc") {
    openNpcDialog(target.data);
  } else if (target.kind === "obj") {
    const obj = target.data;
    if (obj.action) { obj.action(); return; }
    if (obj.type === "terminal") {
      sound.sfx("click");
      openLearningModal("lesen");
    } else if (obj.type === "boss") {
      sound.sfx("click");
      enterBossArena3D();
    } else if (obj.type === "chest") {
      state.openedChests.push(obj.id);
      scene.remove(obj.mesh);
      interactables = interactables.filter(x => x.id !== obj.id);
      state.inventory.sprachtrank = (state.inventory.sprachtrank || 0) + 1;
      state.inventory.gold_relikt = (state.inventory.gold_relikt || 0) + 1;
      addXp(75);
      playArtworkEffect("chest", obj.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 2.8, 0.9);
      triggerScreenPulse("rgba(250, 204, 21, 0.55)");
      toast("Schatztruhe geöffnet! +75 XP, +1 Sprachtrank & +1 Antikes Relikt!");
      saveGame();
    }
  }
}

function checkCollision(nx, nz) {
  const bound = state.interiorRoom === "BossArena3D" ? 19.5 : state.interiorRoom ? 10.2 : 42;
  if (Math.abs(nx) > bound || Math.abs(nz) > bound) return true;
  for (const c of colliders) {
    if (Math.abs(nx - c.x) < c.rx && Math.abs(nz - c.z) < c.rz) return true;
  }
  return false;
}

function drawMinimap() {
  const cv = document.querySelector("#minimapCanvas");
  if (!cv || !playerObj) return;
  const ctx = cv.getContext("2d");
  const w = cv.width, h = cv.height, cx = w / 2, cy = h / 2, scale = 1.55;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = "rgba(10, 18, 32, 0.88)";
  ctx.beginPath(); ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2); ctx.fill();

  if (!state.interiorRoom) {
    ctx.fillStyle = "#334155";
    ctx.fillRect(cx - playerObj.position.x * scale - 4, 0, 8, h);
    ctx.fillRect(0, cy + (2 - playerObj.position.z) * scale - 4, w, 8);

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.arc(cx + (0 - playerObj.position.x) * scale, cy + (-32 - playerObj.position.z) * scale, 5, 0, Math.PI * 2); ctx.fill();

    npcMeshes.forEach(n => {
      ctx.fillStyle = "#facc15";
      ctx.beginPath(); ctx.arc(cx + (n.mesh.position.x - playerObj.position.x) * scale, cy + (n.mesh.position.z - playerObj.position.z) * scale, 4, 0, Math.PI * 2); ctx.fill();
    });

    enemyMonsters.forEach(e => {
      if (e.hp <= 0) return;
      ctx.fillStyle = "#fb7185";
      ctx.beginPath(); ctx.arc(cx + (e.mesh.position.x - playerObj.position.x) * scale, cy + (e.mesh.position.z - playerObj.position.z) * scale, 4, 0, Math.PI * 2); ctx.fill();
    });
  } else if (activeBoss3D && activeBoss3D.hp > 0) {
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath(); ctx.arc(cx + (activeBoss3D.mesh.position.x - playerObj.position.x) * scale, cy + (activeBoss3D.mesh.position.z - playerObj.position.z) * scale, 6, 0, Math.PI * 2); ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-playerObj.rotation.y);
  ctx.fillStyle = "#4ade80";
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(5, 5);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const camRaycaster = new THREE.Raycaster();

// ============================================================================
// 9. REAL-TIME ANIMATION & GAMEPLAY LOOP
// ============================================================================
function animateLoop(timestamp = performance.now()) {
  if (!worldReady) return;
  animFrameId = requestAnimationFrame(animateLoop);
  const fpsLimit = Number(state.fpsLimit) || 0;
  const frameInterval = fpsLimit > 0 ? 1000 / fpsLimit : 0;
  if (frameInterval && timestamp - lastRenderedAt < frameInterval - 0.5) return;
  lastRenderedAt = timestamp;

  const dt = Math.min(clock.getDelta(), 0.04);
  const t = clock.elapsedTime;
  updateArtworkEffects(dt);

  attackCooldown = Math.max(0, attackCooldown - dt);
  skillCooldown = Math.max(0, skillCooldown - dt);
  dashCooldown = Math.max(0, dashCooldown - dt);
  attackAnimTimer = Math.max(0, attackAnimTimer - dt);
  skillAnimTimer = Math.max(0, skillAnimTimer - dt);
  burstAnimTimer = Math.max(0, burstAnimTimer - dt);
  screenShakeTimer = Math.max(0, screenShakeTimer - dt);
  comboResetTimer = Math.max(0, comboResetTimer - dt);
  if (comboResetTimer === 0) comboStep = 0;
  if (isChargingAttack) chargeHoldTime += dt;

  const portalRing = scene.getObjectByName("bossPortalRing");
  if (portalRing) portalRing.rotation.z = t * 0.9;

  fountainDrops.forEach(fd => {
    const cycle = (t * 1.4 + fd.phase) % 1;
    const r = cycle * 1.85;
    const h = 0.75 + Math.sin(cycle * Math.PI) * 1.65;
    fd.mesh.position.set(Math.cos(fd.angle) * r, h, -12.5 + Math.sin(fd.angle) * r);
  });

  waterfallDrops.forEach(wd => {
    const cycle = (t * 1.6 + wd.phase) % 1;
    wd.mesh.position.set(31 + wd.xOffset, 13.5 * (1 - cycle), -36.8 + cycle * 2.2);
  });

  if (!state.interiorRoom) {
    state.timeOfDay = (state.timeOfDay + dt * 0.08) % 24;
    const isNight = state.timeOfDay >= 19.5 || state.timeOfDay < 6.0;
    const isSunset = state.timeOfDay >= 16.5 && state.timeOfDay < 19.5;
    const daylight = Math.max(0.22, Math.sin((state.timeOfDay / 24) * Math.PI));

    if (sunLight && hemiLight) {
      sunLight.intensity = 0.35 + daylight * 1.9;
      hemiLight.intensity = 0.45 + daylight * 1.3;
      if (isNight) {
        updateSceneSky(0x090d16);
        streetLights.forEach(l => l.intensity = 1.6);
        if (fireflies) fireflies.material.opacity = 0.85;
      } else if (isSunset) {
        updateSceneSky(0x3b2645);
        streetLights.forEach(l => l.intensity = 0.7);
        if (fireflies) fireflies.material.opacity = 0.35;
      } else {
        const baseSky = CITIES[state.cityId]?.skyColor || 0x162b45;
        updateSceneSky(baseSky);
        streetLights.forEach(l => l.intensity = 0);
        if (fireflies) fireflies.material.opacity = 0;
      }
    }
    if (Math.floor(t * 2) % 2 === 0) updateHud();
  }

  const forward = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
  const strafe = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
  const moving = forward !== 0 || strafe !== 0;
  const sprinting = moving && keys["shift"] && state.stamina > 2;

  if (sprinting) {
    state.stamina = Math.max(0, state.stamina - 18 * dt);
  } else {
    state.stamina = Math.min(state.maxStamina, state.stamina + 12 * dt);
  }
  const stamBar = document.querySelector("#hudStamBar");
  if (stamBar) stamBar.style.width = `${(state.stamina / state.maxStamina) * 100}%`;

  const speed = sprinting ? 11.8 : 7.0;
  if (moving) {
    const moveAngle = yaw + Math.atan2(-strafe, -forward);
    const dx = Math.sin(moveAngle) * speed * dt;
    const dz = Math.cos(moveAngle) * speed * dt;

    if (!checkCollision(playerObj.position.x + dx, playerObj.position.z)) playerObj.position.x += dx;
    if (!checkCollision(playerObj.position.x, playerObj.position.z + dz)) playerObj.position.z += dz;
    playerObj.rotation.y = moveAngle;

    const freq = sprinting ? 15.5 : 10.0;
    const swing = Math.sin(t * freq);
    const stride = sprinting ? 0.78 : 0.48;

    playerRig.hips.position.y = 1.02 + Math.abs(swing) * (sprinting ? 0.11 : 0.06);
    playerRig.chest.rotation.x = sprinting ? 0.22 : 0.08;
    playerRig.chest.rotation.y = -swing * 0.10;
    playerRig.capePivot.rotation.x = sprinting ? 0.55 : 0.28 + Math.abs(swing) * 0.12;

    playerRig.leftLeg.rotation.x = swing * stride;
    playerRig.rightLeg.rotation.x = -swing * stride;
    playerRig.leftKnee.rotation.x = Math.max(0, -swing * stride * 1.1);
    playerRig.rightKnee.rotation.x = Math.max(0, swing * stride * 1.1);

    playerRig.leftArm.rotation.x = -swing * (stride * 0.85);
    playerRig.leftElbow.rotation.x = -0.25;
    if (attackAnimTimer <= 0 && skillAnimTimer <= 0 && burstAnimTimer <= 0) {
      playerRig.rightArm.rotation.x = swing * (stride * 0.85);
      playerRig.rightElbow.rotation.x = -0.30;
    }
  } else {
    const breath = Math.sin(t * 2.5);
    playerRig.hips.position.y = 1.02 + breath * 0.025;
    playerRig.chest.rotation.x *= 0.85;
    playerRig.chest.rotation.y *= 0.85;
    playerRig.capePivot.rotation.x = 0.12 + breath * 0.04;
    playerRig.headGroup.rotation.y = Math.sin(t * 1.1) * 0.09;

    playerRig.leftLeg.rotation.x *= 0.82;
    playerRig.rightLeg.rotation.x *= 0.82;
    playerRig.leftKnee.rotation.x *= 0.82;
    playerRig.rightKnee.rotation.x *= 0.82;
    playerRig.leftArm.rotation.x = breath * 0.05;
    playerRig.leftElbow.rotation.x = -0.15;
    if (attackAnimTimer <= 0 && skillAnimTimer <= 0 && burstAnimTimer <= 0) {
      playerRig.rightArm.rotation.x = -breath * 0.05;
      playerRig.rightElbow.rotation.x = -0.22;
    }
  }

  if (burstAnimTimer > 0) {
    playerRig.rightArm.rotation.x = -2.4;
    playerRig.leftArm.rotation.x = -2.4;
    playerRig.chest.rotation.x = -0.18;
  } else if (skillAnimTimer > 0) {
    playerRig.rightArm.rotation.x = -1.55;
    playerRig.rightElbow.rotation.x = -0.1;
  } else if (attackAnimTimer > 0) {
    const slashProgress = 1 - attackAnimTimer / 0.28;
    playerRig.rightArm.rotation.x = -1.7 + slashProgress * 2.2;
    playerRig.chest.rotation.y = (comboStep % 2 === 0 ? -1 : 1) * 0.35;
  }

  if (!isGrounded) {
    velY -= 19.5 * dt;
    playerObj.position.y += velY * dt;
    playerRig.leftKnee.rotation.x = 0.45;
    playerRig.rightKnee.rotation.x = 0.25;
    if (playerObj.position.y <= 0) {
      playerObj.position.y = 0;
      velY = 0;
      isGrounded = true;
    }
  }

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
            p.mesh.position.x += p.vx * dt;
    p.mesh.position.z += p.vz * dt;
    let hit = false;

    for (const m of enemyMonsters) {
      if (m.hp > 0 && p.mesh.position.distanceTo(m.mesh.position.clone().add(new THREE.Vector3(0, 1.35, 0))) < 1.3) {
        hit = true;
        applyDamageToEnemy(m, p.dmg, p.isCrit);
        break;
      }
    }
    if (!hit && activeBoss3D && activeBoss3D.hp > 0 && p.mesh.position.distanceTo(activeBoss3D.mesh.position.clone().add(new THREE.Vector3(0, 2.4, 0))) < 2.1) {
      hit = true;
      applyDamageToBoss3D(p.dmg, p.isCrit);
    }

    if (hit || p.life <= 0) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
    }
  }

  enemyMonsters.forEach(m => {
    if (m.hp <= 0) return;
    m.hitFlash = Math.max(0, m.hitFlash - dt);
    m.torso.position.y = 1.35 + Math.sin(t * 3 + m.phase) * 0.08;
    m.leftArm.rotation.x = Math.sin(t * 4 + m.phase) * 0.35;
    m.rightArm.rotation.x = -Math.sin(t * 4 + m.phase) * 0.35;

    const dist = m.mesh.position.distanceTo(playerObj.position);
    if (dist < 11.5 && dist > 1.65) {
      const ang = Math.atan2(playerObj.position.x - m.mesh.position.x, playerObj.position.z - m.mesh.position.z);
      m.mesh.rotation.y = ang;
      m.mesh.position.x += Math.sin(ang) * 3.0 * dt;
      m.mesh.position.z += Math.cos(ang) * 3.0 * dt;
    } else if (dist <= 1.65) {
      m.attackTimer -= dt;
      if (m.attackTimer <= 0) {
        m.attackTimer = 1.65;
        damagePlayer(m.dmg);
      }
    } else {
      m.mesh.position.x = m.homeX + Math.sin(t * 1.0 + m.phase) * 2.6;
    }
  });

  if (activeBoss3D && activeBoss3D.hp > 0) {
    activeBoss3D.halo.rotation.z += dt * 1.8;
    activeBoss3D.leftArm.rotation.x = Math.sin(t * 2.5) * 0.4;
    activeBoss3D.rightArm.rotation.x = -Math.sin(t * 2.5) * 0.4;

    const angToPlayer = Math.atan2(playerObj.position.x - activeBoss3D.mesh.position.x, playerObj.position.z - activeBoss3D.mesh.position.z);
    activeBoss3D.mesh.rotation.y = angToPlayer;

    const distToBoss = activeBoss3D.mesh.position.distanceTo(playerObj.position);
    if (distToBoss > 3.6) {
      activeBoss3D.mesh.position.x += Math.sin(angToPlayer) * (activeBoss3D.phase === 2 ? 3.8 : 2.6) * dt;
      activeBoss3D.mesh.position.z += Math.cos(angToPlayer) * (activeBoss3D.phase === 2 ? 3.8 : 2.6) * dt;
    }

    activeBoss3D.attackTimer -= dt;
    if (activeBoss3D.attackTimer <= 0) {
      activeBoss3D.attackTimer = activeBoss3D.phase === 2 ? 2.4 : 3.2;
      const zoneMesh = new THREE.Mesh(
        new THREE.CircleGeometry(3.2, 32),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
      );
      zoneMesh.rotation.x = -Math.PI / 2;
      zoneMesh.position.set(playerObj.position.x, 0.06, playerObj.position.z);
      scene.add(zoneMesh);
      bossAoeZones.push({ mesh: zoneMesh, timer: 1.15, radius: 3.2 });
    }
  }

  for (let i = bossAoeZones.length - 1; i >= 0; i--) {
    const z = bossAoeZones[i];
    z.timer -= dt;
    z.mesh.material.opacity = 0.25 + (1 - z.timer / 1.15) * 0.55;
    if (z.timer <= 0) {
      const dx = playerObj.position.x - z.mesh.position.x;
      const dz = playerObj.position.z - z.mesh.position.z;
      if (Math.hypot(dx, dz) <= z.radius) damagePlayer(20);
      scene.remove(z.mesh);
      z.mesh.geometry.dispose();
      z.mesh.material.dispose();
      bossAoeZones.splice(i, 1);
    }
  }

  const targetLx = playerObj.position.x + Math.cos(t * 1.6) * 1.15;
  const targetLz = playerObj.position.z + Math.sin(t * 1.6) * 1.15;
  const targetLy = playerObj.position.y + 2.05 + Math.sin(t * 3) * 0.16;
  lexiObj.position.lerp(new THREE.Vector3(targetLx, targetLy, targetLz), 0.12);
  lexiObj.rotation.y += dt * 1.4;
  lexiRig.ring.rotation.z += dt * 2.2;
  lexiRig.wingL.rotation.y = Math.sin(t * 8) * 0.35;
  lexiRig.wingR.rotation.y = -Math.sin(t * 8) * 0.35;
  lexiRig.armL.rotation.x = Math.sin(t * 4) * 0.18;
  lexiRig.armR.rotation.x = -Math.sin(t * 4) * 0.18;
  lexiRig.legL.rotation.x = Math.sin(t * 4) * 0.12;
  lexiRig.legR.rotation.x = -Math.sin(t * 4) * 0.12;

  npcMeshes.forEach(n => {
    const dist = playerObj.position.distanceTo(n.mesh.position);
    n.marker.rotation.y += dt * 2.2;
    n.marker.position.y = 2.55 + Math.sin(t * 3 + n.phase) * 0.08;
    n.rig.hips.position.y = 1.02 + Math.sin(t * 2.4 + n.phase) * 0.02;

    if (dist < 4.5) {
      const lookAngle = Math.atan2(playerObj.position.x - n.mesh.position.x, playerObj.position.z - n.mesh.position.z);
      n.mesh.rotation.y = lookAngle;
      n.rig.leftLeg.rotation.x *= 0.82;
      n.rig.rightLeg.rotation.x *= 0.82;
      n.rig.rightArm.rotation.x = Math.sin(t * 4 + n.phase) * 0.25 - 0.3;
    } else {
      const patrolOffset = Math.sin(t * 0.7 + n.phase) * 1.5;
      n.mesh.position.x = n.homeX + patrolOffset;
      const walkWave = Math.sin(t * 6 + n.phase);
      n.rig.leftLeg.rotation.x = walkWave * 0.35;
      n.rig.rightLeg.rotation.x = -walkWave * 0.35;
      n.rig.leftArm.rotation.x = -walkWave * 0.28;
      n.rig.rightArm.rotation.x = walkWave * 0.28;
      n.mesh.rotation.y = Math.cos(t * 0.7 + n.phase) > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  });

  vehicles.forEach(v => {
    v.mesh.position.z += v.dir * v.speed * dt;
    v.wheels.forEach(wheel => {
      wheel.rotation.x += v.dir * v.speed * dt * Math.cos(v.mesh.rotation.y) / 0.36;
    });
    if (v.dir > 0 && v.mesh.position.z > 55) v.mesh.position.z = -55;
    if (v.dir < 0 && v.mesh.position.z < -55) v.mesh.position.z = 55;
  });

  if (rainSystem) {
    const arr = rainSystem.geometry.attributes.position.array;
    for (let i = 1; i < arr.length; i += 3) {
      arr[i] -= 24 * dt;
      if (arr[i] < 0) arr[i] = 28;
    }
    rainSystem.geometry.attributes.position.needsUpdate = true;
  }

  const targetCenter = new THREE.Vector3(playerObj.position.x, playerObj.position.y + 1.65, playerObj.position.z);
  const desiredCam = new THREE.Vector3(
    targetCenter.x + Math.sin(yaw) * Math.cos(pitch) * state.camDistance,
    Math.max(1.1, targetCenter.y + Math.sin(pitch) * state.camDistance),
    targetCenter.z + Math.cos(yaw) * Math.cos(pitch) * state.camDistance
  );
  if (screenShakeTimer > 0) {
    desiredCam.x += (Math.random() - 0.5) * 0.28;
    desiredCam.y += (Math.random() - 0.5) * 0.28;
  }

  const camDir = desiredCam.clone().sub(targetCenter);
  const maxDist = camDir.length();
  camRaycaster.set(targetCenter, camDir.normalize());
  const hits = camRaycaster.intersectObjects(buildingMeshes, false);
  if (hits.length > 0 && hits[0].distance < maxDist) {
    desiredCam.copy(targetCenter).addScaledVector(camDir, Math.max(1.5, hits[0].distance - 0.5));
  }
  camera.position.lerp(desiredCam, 0.22);
  camera.lookAt(targetCenter);
  if (sceneArtworkBackdrop) {
    const distance = 220;
    const viewHeight = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const viewWidth = viewHeight * camera.aspect;
    const imageAspect = sceneArtworkBackdrop.material.map.image.width / sceneArtworkBackdrop.material.map.image.height;
    const backdropHeight = Math.max(viewHeight, viewWidth / imageAspect);
    const backdropWidth = Math.max(viewWidth, viewHeight * imageAspect);
    sceneArtworkBackdrop.scale.set(backdropWidth, backdropHeight, 1);
    sceneArtworkBackdrop.quaternion.copy(camera.quaternion);
    sceneArtworkBackdrop.position.copy(camera.position).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), distance);
  }

  activeInteract = null;
  let minDist = 3.3;
  for (const n of npcMeshes) {
    const d = playerObj.position.distanceTo(n.mesh.position);
        if (d < minDist) {
      minDist = d;
      activeInteract = { kind: "npc", data: n.data, label: `Mit ${n.data.name} (${n.data.role}) sprechen` };
    }
  }
  for (const obj of interactables) {
    const d = playerObj.position.distanceTo(obj.pos);
    if (d < minDist) {
      minDist = d;
      activeInteract = { kind: "obj", data: obj, label: obj.label };
    }
  }

  const promptEl = document.querySelector("#interactPrompt");
  if (promptEl) {
    if (activeInteract) {
      promptEl.innerHTML = `Drücke <b>E</b>: ${activeInteract.label}`;
      promptEl.style.display = "block";
    } else {
      promptEl.style.display = "none";
    }
  }

  drawMinimap();
  if (composer) composer.render();
  else renderer.render(scene, camera);
}

// ============================================================================
// 10. NPC DIALOGUE WITH CHOICES, B1 TERMINAL, INVENTORY 8 CATEGORIES & PANELS
// ============================================================================
function openNpcDialog(npc) {
  const line = npc.dialog || npc.line || `Willkommen in ${CITIES[state.cityId].name}, Traveller!`;
  const qKey = `${state.cityId}_${npc.id}`;
  const questDone = (state.completedNpcQuests || []).includes(qKey);

  speakGermanWithSubtitle(line, { id: npc.transId || "", en: npc.transEn || "" });
  const o = document.createElement("div");
  o.className = "dialog-overlay";
  const portraitPath = NPC_ARTWORK[npc.id];
  const portrait = portraitPath
    ? `<img class="npc-portrait" data-npc-artwork="${encodeURIComponent(`assets/npcs/${portraitPath}`)}" alt="${npc.name}" loading="lazy">`
    : "";
  o.innerHTML = `
    <div class="dialog npc-dialog" style="max-width:680px;">
      <h2>${ico("chat")} ${npc.name} · ${npc.role || "Stadtbewohner"}</h2>
      ${portrait}
      <p style="font-size:1.02rem; color:var(--text-main);">„${line}“</p>
      ${npc.transId ? `<p style="color:var(--cyan); font-size:0.86rem; margin-top:4px;">ID: ${npc.transId}</p>` : ""}

      <div class="rpg-card" style="margin:12px 0;">
        <strong>Dialog-Antwort wählen:</strong>
        <div style="display:grid; gap:7px; margin-top:6px;">
          <button class="game-button" id="choice1" style="text-align:left;">1. „Guten Tag! Ich möchte mein Deutsch auf B1-Niveau verbessern.“</button>
          <button class="game-button" id="choice2" style="text-align:left;">2. „Welche Gefahren lauern hier in ${CITIES[state.cityId].name}?“</button>
        </div>
        <div id="npcChoiceReply" style="margin-top:8px; color:#bae6fd; font-size:0.88rem;"></div>
      </div>

      <div class="rpg-card" style="margin:10px 0;">
        <strong>Stadt-Aufgabe von ${npc.name}</strong>
        <p style="font-size:0.85rem; margin:4px 0;">Löse mindestens 1 B1-Frage oder besiege 1 Monster in dieser Region.</p>
        ${questDone
          ? `<span style="color:var(--success); font-weight:700;">Aufgabe abgeschlossen!</span>`
          : `<button class="game-button primary" id="npcClaimQuestBtn" style="margin-top:6px;">Belohnung abholen (+50 XP & +1 Sprachtrank)</button>`
        }
      </div>

      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:14px;">
        <button class="game-button" id="npcSpeakBtn">${ico("audio")} Anhören</button>
        <button class="game-button primary" id="npcTrainBtn">${ico("book")} B1-Training</button>
        <button class="back-button" id="npcCloseBtn">Verabschieden</button>
      </div>
    </div>
  `;
  document.body.append(o);
  const portraitImage = o.querySelector("[data-npc-artwork]");
  if (portraitImage) {
    const artworkPath = decodeURIComponent(portraitImage.dataset.npcArtwork);
    prepareTransparentArtwork(artworkPath).then(({ canvas }) => {
      if (!portraitImage.isConnected) return;
      portraitImage.src = canvas.toDataURL("image/png");
    }).catch(() => console.warn(`NPC artwork could not be loaded: ${artworkPath}`));
  }

  o.querySelector("#choice1").onclick = () => {
    const reply = `Ausgezeichnet! Nutze das B1-Training oder die Stadtbibliothek, um deinen Wortschatz zu stärken.`;
    o.querySelector("#npcChoiceReply").textContent = `„${reply}“`;
    speakGermanWithSubtitle(reply);
  };
  o.querySelector("#choice2").onclick = () => {
    const reply = `Syntax-Wraiths und Grammatik-Golems streifen durch die Straßen. Halte deine Waffe bereit!`;
    o.querySelector("#npcChoiceReply").textContent = `„${reply}“`;
    speakGermanWithSubtitle(reply);
  };
  o.querySelector("#npcSpeakBtn").onclick = () => speakGermanWithSubtitle(line, { id: npc.transId || "", en: npc.transEn || "" });
  o.querySelector("#npcTrainBtn").onclick = () => { o.remove(); openLearningModal(npc.tab || "lesen"); };

  const claimBtn = o.querySelector("#npcClaimQuestBtn");
  if (claimBtn) {
    claimBtn.onclick = () => {
      if (state.solvedTotal < 1 && (state.phantomsDefeated || 0) < 1) {
        toast("Löse zuerst mindestens 1 B1-Frage oder besiege 1 Monster!");
        return;
      }
      state.completedNpcQuests = [...(state.completedNpcQuests || []), qKey];
      state.inventory.sprachtrank = (state.inventory.sprachtrank || 0) + 1;
      if (playerObj) playArtworkEffect("quest", playerObj.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 3.8, 1.1);
      addXp(50);
      sound.sfx("levelup");
      toast(`Aufgabe von ${npc.name} abgeschlossen! (+50 XP & +1 Sprachtrank)`);
      o.remove();
    };
  }
  o.querySelector("#npcCloseBtn").onclick = () => o.remove();
}

function findWritingOriginalityIssue(text, referenceText) {
  const normalize = value => value
    .normalize("NFKC")
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const normalizedText = normalize(text);
  const words = normalizedText.split(" ");
  const referenceWords = normalize(referenceText).split(" ");
  const copiedPhraseLength = 8;

  for (let index = 0; index <= referenceWords.length - copiedPhraseLength; index++) {
    const phrase = referenceWords.slice(index, index + copiedPhraseLength).join(" ");
    if (normalizedText.includes(phrase)) {
      return "Ada frasa panjang yang sama dengan materi contoh. Tulis ulang dengan kata-katamu sendiri.";
    }
  }

  const seenPhrases = new Set();
  const repeatedPhraseLength = 7;
  for (let index = 0; index <= words.length - repeatedPhraseLength; index++) {
    const phrase = words.slice(index, index + repeatedPhraseLength).join(" ");
    if (seenPhrases.has(phrase)) {
      return "Ada rangkaian kata yang berulang. Tulis ulang bagian tersebut dengan kata-katamu sendiri.";
    }
    seenPhrases.add(phrase);
  }

  return "";
}

function openLearningModal(activeTab = "lesen") {
  const tabKeys = Object.keys(CURRICULUM);
  const currentKey = CURRICULUM[activeTab] ? activeTab : tabKeys[0];
  const tab = CURRICULUM[currentKey];
  const qIdx = (state.tabProgress[currentKey] || 0) % tab.questions.length;
  const q = tab.questions[qIdx];

  const o = document.createElement("div");
  o.className = "dialog-overlay";
  o.innerHTML = `
    <div class="dialog" style="max-width:780px;">
      <h2>${ico("book")} NEUROREISE B1-Akademie</h2>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px;">
        ${tabKeys.map(k => `<button class="game-button ${k === currentKey ? "primary" : ""}" data-tab="${k}">${CURRICULUM[k].title || k.toUpperCase()}</button>`).join("")}
      </div>
      <div class="rpg-card" style="margin-bottom:12px;">
        <strong>${tab.title || currentKey.toUpperCase()}</strong>
        <p style="white-space:pre-line; line-height:1.55; margin-top:6px;">${tab.article}</p>
        <button class="game-button" id="readArticleBtn" style="margin-top:8px;">${ico("audio")} Text vorlesen (Deutsch)</button>
      </div>
      ${currentKey === "schreiben" ? `
        <div class="rpg-card">
          <strong>Freies B1-Schreiben (Struktur- & Konnektoren-Prüfung)</strong>
          <p style="font-size:0.88rem; color:var(--text-muted); margin:6px 0;">Schreibe mindestens 45 Wörter auf Deutsch mit Konnektoren (weil, obwohl, deshalb, außerdem).</p>
          <textarea id="schreibenInput" rows="5" style="width:100%;" placeholder="Sehr geehrte Damen und Herren, ..."></textarea>
          <p style="margin-top:8px;">
            <label>
              <input type="checkbox" id="schreibenOwnWords">
              Saya menulis dengan kata-kata sendiri.
            </label>
          </p>
          <small style="color:var(--text-muted); display:block; margin-top:6px;">
            Pemeriksaan lokal hanya menemukan frasa yang disalin atau diulang. Ini bukan detektor AI yang pasti; teks tidak dikirim ke layanan lain.
          </small>
          <button class="game-button primary" id="checkSchreibenBtn" style="margin-top:8px;">Text prüfen (+60 XP)</button>
          <div id="schreibenFeedback" style="margin-top:8px;"></div>
        </div>
      ` : `
        <div class="rpg-card">
          <small style="color:var(--cyan);">Frage ${q.id} / ${tab.questions.length}</small>
          <p style="font-weight:600; margin:6px 0 10px;">${q.question}</p>
          <div style="display:grid; gap:8px;">
            ${q.answers.map((ans, idx) => `<button class="game-button" data-ans="${idx}" style="text-align:left;">${String.fromCharCode(65 + idx)}. ${ans}</button>`).join("")}
          </div>
          <div id="quizFeedback" style="margin-top:10px;"></div>
        </div>
      `}
      <button class="back-button" id="closeLearnBtn" style="margin-top:12px;">Schließen</button>
    </div>
  `;
  document.body.append(o);

  o.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
    sound.sfx("click");
    o.remove();
    openLearningModal(b.dataset.tab);
  });
  o.querySelector("#readArticleBtn").onclick = () => speakGermanWithSubtitle(tab.article.slice(0, 320));
  let answered = false;
  o.querySelectorAll("[data-ans]").forEach(btn => btn.onclick = () => {
    if (answered) return;
    answered = true;
    o.querySelectorAll("[data-ans]").forEach(answerBtn => { answerBtn.disabled = true; });
    const picked = Number(btn.dataset.ans);
    const fb = o.querySelector("#quizFeedback");
    if (picked === q.correct) {
      sound.sfx("correct");
      state.solvedTotal += 1;
      state.tabProgress[currentKey] = (state.tabProgress[currentKey] || 0) + 1;
      gainBurstEnergy(20);
      addXp(30);
      fb.innerHTML = `<span style="color:var(--success)">Richtig! (+30 XP & +20% Burst-Energie)</span><br><small>${q.explanation}</small><br><button class="game-button primary" id="nextQBtn" style="margin-top:8px;">Nächste Frage</button>`;
      o.querySelector("#nextQBtn").onclick = () => { o.remove(); openLearningModal(currentKey); };
    } else {
      const dmg = damagePlayer(12);
      fb.innerHTML = `<span style="color:var(--danger)">Leider falsch (-${dmg} HP).</span><br><small>${q.explanation}</small>`;
    }
  });

  const schBtn = o.querySelector("#checkSchreibenBtn");
  if (schBtn) {
    const feedback = o.querySelector("#schreibenFeedback");
    if (state.schreibenPassed) {
      schBtn.disabled = true;
      feedback.innerHTML = `<span style="color:var(--success)">B1-Schreibprüfung bereits bestanden.</span>`;
    }

    schBtn.onclick = () => {
      if (state.schreibenPassed) return;

      const txt = o.querySelector("#schreibenInput").value.trim();
      if (!o.querySelector("#schreibenOwnWords").checked) {
        sound.sfx("wrong");
        feedback.innerHTML = `<span style="color:var(--danger)">Konfirmasi bahwa kamu menulis teks ini dengan kata-katamu sendiri.</span>`;
        return;
      }

      const originalityIssue = findWritingOriginalityIssue(txt, tab.article);
      if (originalityIssue) {
        sound.sfx("wrong");
        feedback.innerHTML = `<span style="color:var(--danger)">${originalityIssue}</span>`;
        return;
      }

      const words = txt.split(/\s+/).filter(Boolean);
      const hasConn = /\b(weil|obwohl|deshalb|außerdem|dass|wenn)\b/i.test(txt);
      const hasSentenceEnd = /[.!?]$/.test(txt);
      const passed = words.length >= 45 && hasConn && hasSentenceEnd;

      if (passed) {
        sound.sfx("correct");
        state.schreibenPassed = true;
        state.solvedTotal += 2;
        addXp(60);
        feedback.innerHTML = `<span style="color:var(--success)">B1-Schreibprüfung bestanden! (${words.length} Wörter, +60 XP)</span><br><small>Die lokale Prüfung kann nicht sicher feststellen, ob ein Text von einer KI stammt.</small>`;
        schBtn.disabled = true;
      } else {
        sound.sfx("wrong");
        feedback.innerHTML = `<span style="color:var(--danger)">Mindestens 45 Wörter (aktuell: ${words.length}), B1-Konnektoren (weil, obwohl, deshalb, außerdem, dass) und ein Satzzeichen am Ende erforderlich.</span>`;
      }
    };
  }
  o.querySelector("#closeLearnBtn").onclick = () => o.remove();
}

function openInventoryPanel(filterCat = "All", sortBy = "rarity") {
  const categories = ["All", "Weapon", "Artifact", "Potion", "Food", "Material", "Monster Drop", "Quest Item", "Treasure"];
  let entries = Object.entries(state.inventory)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ ...(ITEM_CATALOG[id] || { id, name: id, category: "Material", rarity: 3, desc: "" }), count }));

  if (filterCat !== "All") entries = entries.filter(it => it.category === filterCat);
  if (sortBy === "rarity") entries.sort((a, b) => b.rarity - a.rarity);
  if (sortBy === "name") entries.sort((a, b) => a.name.localeCompare(b.name));

  const o = document.createElement("div");
  o.className = "dialog-overlay";
  o.innerHTML = `
    <div class="dialog" style="max-width:760px;">
      <h2>${ico("bag")} Inventar & Ausrüstung</h2>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
        ${categories.map(c => `<button class="game-button ${c === filterCat ? "primary" : ""}" data-cat="${c}" style="padding:6px 10px; font-size:0.76rem;">${c}</button>`).join("")}
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
        <small style="color:var(--cyan);">Ausgerüstete Waffe: <b>${ITEM_CATALOG[state.equipped.weapon]?.name || "Keine"}</b></small>
        <select id="invSortSel">
          <option value="rarity" ${sortBy === "rarity" ? "selected" : ""}>Sortieren: Seltenheit</option>
          <option value="name" ${sortBy === "name" ? "selected" : ""}>Sortieren: Name</option>
        </select>
      </div>
      <div class="grid-cards">
        ${entries.map(item => {
          const isEquipped = state.equipped.weapon === item.id || state.equipped.amulet === item.id;
          return `
            <div class="rpg-card rarity-${item.rarity}">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong style="font-size:0.9rem;">${item.name}</strong>
                <span style="color:var(--gold); font-size:0.75rem;">${item.rarity}★</span>
              </div>
              <small style="color:var(--cyan);">${item.category} · Anzahl: ${item.count}</small>
              <small style="color:var(--text-muted); font-size:0.76rem;">${item.desc}</small>
              <div style="display:flex; gap:6px; margin-top:6px;">
                ${(item.category === "Weapon" || item.category === "Artifact")
                  ? `<button class="game-button ${isEquipped ? "" : "primary"}" data-eq="${item.id}" style="padding:6px 10px; font-size:0.78rem;">${isEquipped ? "Ablegen" : "Ausrüsten"}</button>`
                  : ""}
                ${(item.category === "Potion" || item.category === "Food")
                  ? `<button class="game-button primary" data-use="${item.id}" style="padding:6px 10px; font-size:0.78rem;">Benutzen</button>`
                  : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>
      <button class="back-button" id="closeInvBtn" style="margin-top:14px;">Schließen</button>
          </div>
  `;
  document.body.append(o);

  o.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => { o.remove(); openInventoryPanel(b.dataset.cat, sortBy); });
  o.querySelector("#invSortSel").onchange = e => { o.remove(); openInventoryPanel(filterCat, e.target.value); };

  o.querySelectorAll("[data-eq]").forEach(b => b.onclick = () => {
    const id = b.dataset.eq;
    const item = ITEM_CATALOG[id];
    if (item.category === "Weapon") {
      state.equipped.weapon = state.equipped.weapon === id ? null : id;
      updatePlayerWeaponModel();
    } else if (item.category === "Artifact") {
      state.equipped.amulet = state.equipped.amulet === id ? null : id;
    }
    sound.sfx("click");
    saveGame();
    o.remove();
    openInventoryPanel(filterCat, sortBy);
  });

  o.querySelectorAll("[data-use]").forEach(b => b.onclick = () => {
    const id = b.dataset.use;
    const item = ITEM_CATALOG[id];
    if ((state.inventory[id] || 0) > 0) {
      state.inventory[id] -= 1;
      state.hp = Math.min(state.maxHp, state.hp + (item.heal || 35));
      sound.sfx("correct");
      triggerScreenPulse("rgba(74, 222, 128, 0.45)");
      saveGame();
      updateHud();
      toast(`${item.name} benutzt (+${item.heal || 35} HP)`);
      o.remove();
      openInventoryPanel(filterCat, sortBy);
    }
  });

  o.querySelector("#closeInvBtn").onclick = () => o.remove();
}

function openWorldMapModal() {
  const o = document.createElement("div");
  o.className = "dialog-overlay";
  o.innerHTML = `
    <div class="dialog" style="max-width:680px;">
      <h2>${ico("map")} Deutschland-Reisekarte (6 Zukunftsstädte)</h2>
      <div class="grid-cards">
        ${Object.entries(CITIES).map(([id, c]) => `
          <div class="rpg-card">
            <strong>${c.name} ${state.defeatedBosses.includes(id) ? "[Besiegt]" : ""}</strong>
            <small style="color:var(--cyan);">${c.subtitle || ""}</small>
            <small>Boss: ${c.boss.name}</small>
            <button class="game-button ${state.cityId === id ? "primary" : ""}" data-city="${id}" style="margin-top:8px;">
              ${state.cityId === id ? "Aktueller Ort" : "Hinreisen"}
            </button>
          </div>
        `).join("")}
      </div>
      <button class="back-button" id="closeMapBtn" style="margin-top:12px;">Schließen</button>
    </div>
  `;
  document.body.append(o);
  o.querySelectorAll("[data-city]").forEach(b => b.onclick = () => {
    state.cityId = b.dataset.city;
    state.interiorRoom = null;
    state.playerPos = { x: 0, y: 0, z: 12 };
    sound.sfx("door");
    triggerScreenPulse("rgba(56, 189, 248, 0.5)");
    saveGame();
    o.remove();
    startWorld();
    toast(`Angekommen in ${CITIES[state.cityId].name}!`);
  });
  o.querySelector("#closeMapBtn").onclick = () => o.remove();
}

function openProfileModal() {
  const wItem = ITEM_CATALOG[state.equipped.weapon];
  const o = document.createElement("div");
  o.className = "dialog-overlay";
  o.innerHTML = `
    <div class="dialog" style="max-width:540px;">
      <h2>${ico("user")} Charakter & Waffe: ${state.character}</h2>
      <p style="line-height:1.6;">
        Level: <b>${state.level}</b> (${state.xp} XP)<br>
        HP: <b>${state.hp}/${state.maxHp}</b> · Stamina: <b>${Math.round(state.stamina)}/${state.maxStamina}</b><br>
        Angriffskraft: <b>${getPlayerAttackDamage(1.0)} ATK</b> (${wItem ? `${wItem.name} · ${wItem.element}` : "Keine Waffe"})<br>
        Gelöste B1-Fragen: <b>${state.solvedTotal}</b> · Besiegte Monster: <b>${state.phantomsDefeated || 0}</b><br>
        Besiegte Stadt-Bosse: <b>${state.defeatedBosses.length}/6</b> · Schreiben: <b>${state.schreibenPassed ? "Bestanden" : "Offen"}</b>
      </p>
      <div style="display:flex; gap:10px; margin-top:12px;">
        <button class="game-button primary" id="openWeaponMenuBtn">${ico("sword")} Waffe wechseln</button>
        <button class="back-button" id="closeProfBtn">Schließen</button>
      </div>
    </div>
  `;
  document.body.append(o);
  o.querySelector("#openWeaponMenuBtn").onclick = () => { o.remove(); openInventoryPanel("Weapon"); };
  o.querySelector("#closeProfBtn").onclick = () => o.remove();
}

function openQuestPanel() {
  const o = document.createElement("div");
  o.className = "dialog-overlay";
  o.innerHTML = `
    <div class="dialog" style="max-width:620px;">
      <h2>${ico("quest")} Hauptmissionen (Main Quests)</h2>
      <div style="display:grid; gap:10px;">
        ${MAIN_QUESTS.map(q => {
          const done = state.solvedTotal >= q.reqQuizzes && state.defeatedBosses.length >= q.reqBosses;
          return `
            <div class="rpg-card">
              <strong>[${done ? "ERLEDIGT" : "AKTIV"}] ${q.title}</strong>
              <p style="font-size:0.88rem; margin:4px 0;">${q.desc}</p>
              <small style="color:var(--cyan);">Belohnung: +${q.rewardXp} XP</small>
            </div>
          `;
        }).join("")}
      </div>
      <button class="back-button" id="closeQuestBtn" style="margin-top:12px;">Schließen</button>
    </div>
  `;
  document.body.append(o);
  o.querySelector("#closeQuestBtn").onclick = () => o.remove();
}

function openSkillTreePanel() {
  const o = document.createElement("div");
  o.className = "dialog-overlay";
  const list = [
    { key: "shield", name: "Grammatik-Schild", desc: "-3 Schaden pro Stufe" },
    { key: "wisdom", name: "Lexikon-Weisheit", desc: "+15% XP pro Stufe" },
    { key: "vitality", name: "Ausdauer-Vitalität", desc: "+6 Max-HP pro Level-Up" }
  ];
    o.innerHTML = `
    <div class="dialog" style="max-width:560px;">
      <h2>${ico("skill")} Skill-Tree (Verfügbare Punkte: ${state.skillPoints})</h2>
      <div style="display:grid; gap:10px;">
        ${list.map(s => `
          <div class="rpg-card">
            <strong>${s.name} (Stufe ${state.skills[s.key] || 0})</strong>
            <small>${s.desc}</small>
            <button class="game-button primary" data-sk="${s.key}" ${state.skillPoints <= 0 ? "disabled" : ""} style="margin-top:6px;">+ Verbessern</button>
          </div>
        `).join("")}
      </div>
      <button class="back-button" id="closeSkillBtn" style="margin-top:12px;">Schließen</button>
    </div>
  `;
  document.body.append(o);
  o.querySelectorAll("[data-sk]").forEach(b => b.onclick = () => {
    if (state.skillPoints > 0) {
      state.skillPoints -= 1;
      state.skills[b.dataset.sk] = (state.skills[b.dataset.sk] || 0) + 1;
      sound.sfx("levelup");
      saveGame();
      o.remove();
      openSkillTreePanel();
    }
  });
  o.querySelector("#closeSkillBtn").onclick = () => o.remove();
}

function openAchievementPanel() {
  const o = document.createElement("div");
  o.className = "dialog-overlay";
  const achs = [
    { title: "Erste Schritte in B1", done: state.solvedTotal >= 1 },
    { title: "B1-Fleißarbeiter (15 Fragen)", done: state.solvedTotal >= 15 },
    { title: "Syntax-Jäger (5 Monster besiegt)", done: (state.phantomsDefeated || 0) >= 5 },
    { title: "Erster Stadt-Boss besiegt", done: state.defeatedBosses.length >= 1 },
    { title: "Meister der 6 Städte", done: state.defeatedBosses.length >= 6 },
    { title: "Wortkünstler (Schreibprüfung)", done: state.schreibenPassed }
  ];
  o.innerHTML = `
    <div class="dialog" style="max-width:540px;">
      <h2>${ico("trophy")} Erfolge (Achievements)</h2>
      <div style="display:grid; gap:8px;">
        ${achs.map(a => `<div class="rpg-card"><strong>[${a.done ? "FREIGESCHALTET" : "GESPERRT"}] ${a.title}</strong></div>`).join("")}
      </div>
      <button class="back-button" id="closeAchBtn" style="margin-top:12px;">Schließen</button>
    </div>
  `;
  document.body.append(o);
  o.querySelector("#closeAchBtn").onclick = () => o.remove();
}


window.addEventListener("resize", () => {
  if (!renderer || !camera) return;

  const width = window.innerWidth;
  const height = window.innerHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);

  if (composer) {
    composer.setSize(width, height);
  }
});

home();