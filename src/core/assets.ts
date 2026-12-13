export interface SpriteSheetMeta {
  readonly cols: number;
  readonly rows: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly directions: number;
  readonly framesPerDir: number;
}

export interface SpriteManifestEntry {
  readonly id: string;
  readonly path: string;
  readonly category: string;
  readonly source: string;
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly facingDefault?: 1 | -1;
  readonly sheet?: SpriteSheetMeta;
}

export interface SpriteManifest {
  readonly schemaVersion: number;
  readonly generatedAt?: string;
  readonly basePath: string;
  readonly sprites: Record<string, SpriteManifestEntry>;
}

export interface LoadedSprite {
  readonly id: string;
  readonly image: HTMLImageElement;
  readonly entry: SpriteManifestEntry;
}

export const DEFAULT_SPRITE_MANIFEST_URL = './assets/sprites/manifest.json';

export const ESSENTIAL_WILDS_SPRITE_IDS: readonly string[] = [
  'boss_lv1',
  'boss_lv2',
  'boss_lv3',
  'node_fallen_branch',
  'node_stone_outcrop',
  'node_timber',
  'env_snow_pine',
  'wilds_berry_bush',
  'wilds_farm_sprout',
  'wilds_farm_ripe',
  'wilds_ranch_pen',
  'env_campfire_prop',
  'facility_straw_tent',
  'hq_era1',
  'animal_rabbit',
  'animal_boar',
  'animal_wolf',
  'animal_mammoth',
  'ally_pochi',
  'ally_tama',
  'enemy_punk_boy',
];

const MAX_IMAGE_RETRIES = 3;
const RETRY_DELAYS_MS = [300, 900, 1800] as const;

function joinAssetUrl(basePath: string, relativePath: string, cacheBust?: string): string {
  let url: string;
  if (/^(https?:)?\/\//.test(relativePath)) {
    url = relativePath;
  } else {
    const cleanRel = relativePath.replace(/^\/+/, '');
    const cleanBase = basePath.startsWith('./')
      ? basePath
      : `./${basePath.replace(/^\/+/, '')}`;
    const normalizedBase = cleanBase.endsWith('/') ? cleanBase : `${cleanBase}/`;
    url = `${normalizedBase}${cleanRel}`;
  }
  if (cacheBust) {
    url += (url.includes('?') ? '&' : '?') + cacheBust;
  }
  return url;
}

function isValidManifest(value: unknown): value is SpriteManifest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj['basePath'] !== 'string') return false;
  if (typeof obj['sprites'] !== 'object' || obj['sprites'] === null || Array.isArray(obj['sprites'])) {
    return false;
  }
  return true;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SpriteAssetManager {
  private readonly manifestUrl: string;
  private manifest: SpriteManifest | null = null;
  private manifestVersionTag = '';
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly loadingPromises = new Map<string, Promise<boolean>>();
  private readonly failedAt = new Map<string, number>();
  private loadPromise: Promise<boolean> | null = null;
  private priorityIds: string[] = [...ESSENTIAL_WILDS_SPRITE_IDS];

  public constructor(manifestUrl = DEFAULT_SPRITE_MANIFEST_URL) {
    this.manifestUrl = manifestUrl;
  }

  public loadManifest(prioritySpriteIds?: readonly string[]): Promise<boolean> {
    if (prioritySpriteIds && prioritySpriteIds.length > 0) {
      this.priorityIds = [...new Set([...prioritySpriteIds, ...ESSENTIAL_WILDS_SPRITE_IDS])];
    }
    if (this.manifest) return Promise.resolve(true);
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = this.fetchAndPreload().then((ok) => {
      if (!ok) this.loadPromise = null;
      return ok;
    });
    return this.loadPromise;
  }

  public async waitForSprites(ids: readonly string[], timeoutMs = 4000): Promise<void> {
    const manifestOk = await Promise.race([
      this.loadManifest(ids),
      delay(timeoutMs).then(() => false),
    ]);
    if (!manifestOk || !this.manifest || typeof Image === 'undefined') return;

    const waiters: Promise<boolean>[] = [];
    for (const id of ids) {
      if (this.manifest.sprites[id]) {
        waiters.push(this.ensureLoaded(id, true));
      }
    }
    if (waiters.length === 0) return;
    await Promise.race([Promise.allSettled(waiters), delay(timeoutMs)]);
  }

  public getSprite(id: string): LoadedSprite | null {
    if (!this.manifest) return null;
    const entry = this.manifest.sprites[id];
    if (!entry) return null;

    const image = this.images.get(id);
    if (image && image.complete && image.naturalWidth > 0) {
      return { id, image, entry };
    }

    if (!this.loadingPromises.has(id) && typeof Image !== 'undefined') {
      const lastFail = this.failedAt.get(id);
      if (lastFail === undefined || Date.now() - lastFail > 8000) {
        void this.ensureLoaded(id, true);
      }
    }
    return null;
  }

  public hasManifest(): boolean {
    return this.manifest !== null;
  }

  public getLoadedCount(): number {
    let count = 0;
    for (const img of this.images.values()) {
      if (img.complete && img.naturalWidth > 0) count += 1;
    }
    return count;
  }

  private async fetchAndPreload(): Promise<boolean> {
    if (typeof fetch !== 'function') return false;
    let data: unknown = null;
    for (let attempt = 0; attempt <= 2; attempt++) {
      try {
        const url = attempt === 0 ? this.manifestUrl : `${this.manifestUrl}?r=${attempt}`;
        const response = await fetch(url, { cache: 'no-cache' });
        if (response.ok) {
          data = await response.json();
          break;
        }
      } catch {
        // retry
      }
      if (attempt < 2) await delay(RETRY_DELAYS_MS[attempt]);
    }
    if (!isValidManifest(data)) return false;

    this.manifest = data;
    this.manifestVersionTag = data.generatedAt
      ? `v=${encodeURIComponent(data.generatedAt.slice(0, 19))}`
      : '';

    if (typeof Image !== 'undefined') {
      void this.preloadInPriorityTiers(data);
    }
    return true;
  }

  private async preloadInPriorityTiers(manifest: SpriteManifest): Promise<void> {
    const allKeys = Object.keys(manifest.sprites);
    const tier0 = this.priorityIds.filter((id) => id in manifest.sprites);
    const tier0Set = new Set(tier0);
    const rest = allKeys.filter((k) => !tier0Set.has(k) && k !== 'ui_title_keyart');

    await Promise.allSettled(tier0.map((id) => this.ensureLoaded(id, true)));
    for (let i = 0; i < rest.length; i += 6) {
      await Promise.allSettled(rest.slice(i, i + 6).map((id) => this.ensureLoaded(id, false)));
    }
  }

  private ensureLoaded(id: string, highPriority: boolean): Promise<boolean> {
    const existing = this.images.get(id);
    if (existing && existing.complete && existing.naturalWidth > 0) {
      return Promise.resolve(true);
    }
    const inflight = this.loadingPromises.get(id);
    if (inflight) return inflight;
    const entry = this.manifest?.sprites[id];
    if (!this.manifest || !entry || !entry.path) return Promise.resolve(false);

    const basePath = this.manifest.basePath;
    const promise = this.loadImageWithRetry(id, basePath, entry.path, highPriority).finally(() => {
      this.loadingPromises.delete(id);
    });
    this.loadingPromises.set(id, promise);
    return promise;
  }

  private async loadImageWithRetry(
    id: string,
    basePath: string,
    relativePath: string,
    highPriority: boolean
  ): Promise<boolean> {
    for (let attempt = 0; attempt <= MAX_IMAGE_RETRIES; attempt++) {
      const bust =
        attempt === 0
          ? this.manifestVersionTag || undefined
          : `${this.manifestVersionTag ? `${this.manifestVersionTag}&` : ''}r=${attempt}`;
      const url = joinAssetUrl(basePath, relativePath, bust);
      const ok = await this.loadSingleImage(id, url, highPriority);
      if (ok) {
        this.failedAt.delete(id);
        return true;
      }
      if (attempt < MAX_IMAGE_RETRIES) {
        await delay(RETRY_DELAYS_MS[attempt] ?? 1500);
      }
    }
    this.failedAt.set(id, Date.now());
    return false;
  }

  private loadSingleImage(id: string, url: string, highPriority: boolean): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const img = new Image();
        img.decoding = highPriority ? 'sync' : 'async';
        let settled = false;
        const finish = (ok: boolean): void => {
          if (settled) return;
          settled = true;
          if (!ok && this.images.get(id) === img) {
            this.images.delete(id);
          }
          resolve(ok);
        };
        img.onload = () => {
          if (img.naturalWidth > 0) {
            this.images.set(id, img);
            finish(true);
          } else {
            finish(false);
          }
        };
        img.onerror = () => finish(false);
        this.images.set(id, img);
        img.src = url;
        if (img.complete && img.naturalWidth > 0) finish(true);
      } catch {
        resolve(false);
      }
    });
  }
}

export function createSpriteAssetManager(
  manifestUrl = DEFAULT_SPRITE_MANIFEST_URL
): SpriteAssetManager {
  return new SpriteAssetManager(manifestUrl);
}
