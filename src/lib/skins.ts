export type Skin = {
  id: string;
  name: string;
  tag: string;
  flavor: string;
  src: string;
  width: number;
  height: number;
};

const base = import.meta.env.BASE_URL;

export const SKINS: Skin[] = [
  {
    id: "default",
    name: "Default",
    tag: "DEFAULT",
    flavor: "Osnovni S2S lik",
    src: `${base}skins/default.svg`,
    width: 73,
    height: 114,
  },
  {
    id: "s2s",
    name: "S2S",
    tag: "S2S",
    flavor: "Zvanični S2S lik",
    src: `${base}skins/s2s.svg`,
    width: 70,
    height: 98,
  },
  {
    id: "joker",
    name: "Joker",
    tag: "JOKER",
    flavor: "Joker edicija",
    src: `${base}skins/joker.svg`,
    width: 127,
    height: 119,
  },
  {
    id: "petar",
    name: "Petar Nikolić",
    tag: "PETAR",
    flavor: "Petar Nikolić edicija",
    src: `${base}skins/petar.svg`,
    width: 108,
    height: 121,
  },
];

const DEFAULT_SKIN_ID = "default";

/**
 * Maps any stored avatar string to a valid skin id.
 *
 * Old/unknown avatar ids fall back to the default skin.
 */
function resolveSkinId(raw?: string | null): string {
  return SKINS.some((s) => s.id === raw) ? (raw as string) : DEFAULT_SKIN_ID;
}

export function getSkin(raw?: string | null): Skin {
  const id = resolveSkinId(raw);
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}

const imageCache = new Map<string, HTMLImageElement>();

export function getSkinImage(raw?: string | null): HTMLImageElement {
  const skin = getSkin(raw);

  let img = imageCache.get(skin.id);

  if (!img) {
    img = new Image();
    img.src = skin.src;
    imageCache.set(skin.id, img);
  }

  return img;
}

export function preloadSkins(): void {
  SKINS.forEach((s) => getSkinImage(s.id));
}
