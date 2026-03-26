import type { Equalizer } from "./types";

export function buildDrawtextPosition(position: string): string {
  const map: Record<string, string> = {
    "top-left": "x=30:y=30",
    "top": "x=(w-tw)/2:y=30",
    "top-right": "x=w-tw-30:y=30",
    "left": "x=30:y=(h-th)/2",
    "center": "x=(w-tw)/2:y=(h-th)/2",
    "right": "x=w-tw-30:y=(h-th)/2",
    "bottom-left": "x=30:y=h-th-30",
    "bottom": "x=(w-tw)/2:y=h-th-30",
    "bottom-right": "x=w-tw-30:y=h-th-30",
  };
  return map[position] || map["top"];
}

export function buildEqualizerFilter(audioLabel: string, eq: Equalizer): string {
  const h = eq.height || 160;
  const w = eq.width || 200;
  const opacity = eq.opacity || "0.7";
  const colors = eq.colors || "white";
  const hw = Math.round(w / 2);
  const hh = Math.round(h / 2);
  return [
    `${audioLabel}showfreqs=s=${hw}x${hh}:mode=bar:ascale=cbrt:fscale=lin:colors=${colors}:win_size=128:win_func=hanning,format=rgba,colorchannelmixer=aa=${opacity},split[eqa][eqb]`,
    `[eqa]hflip[eqaf]`,
    `[eqaf][eqb]hstack[eqh]`,
    `[eqh]split[eqt][eqbb]`,
    `[eqbb]vflip[eqbf]`,
    `[eqt][eqbf]vstack[eq]`,
  ].join(";");
}
