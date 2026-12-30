import { egg, showEggExample } from "../src/demo/egg";
import { existsSync, statSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dataTypes, environments, homeFilm } from "../src/lib/homeMedia";

describe("homepage media", () => {
  it("ships every gallery image and its credit", () => {
    for (const item of [...dataTypes, ...environments]) {
      expect(item.alt.trim()).not.toBe("");
      expect(item.credit.trim()).not.toBe("");
      expect(item.source).toMatch(/^(https:\/\/|\/bounty\/|\/media\/)/);
      expect(item.src).toMatch(/^\/media\//);
      expect(existsSync(`public${item.src}`), item.src).toBe(true);
    }
  });

  it("ships the full landing film", () => {
    const bytes = (src: string) => statSync(`public${src}`).size;
    for (const src of Object.values(homeFilm)) expect(bytes(src)).toBeGreaterThan(0);
    function seconds(src: string) {
      const file = readFileSync(`public${src}`);
      const header = file.indexOf("mvhd");
      expect(header).toBeGreaterThan(0);
      expect(file[header + 4]).toBe(0);
      return file.readUInt32BE(header + 20) / file.readUInt32BE(header + 16);
    }
    expect(seconds(homeFilm.film)).toBeGreaterThan(52);
  });
});

describe("egg demo", () => {
  it("uses still frames for the two sample angles", () => {
    expect(egg.samples.firstPerson).not.toBe(egg.samples.external);
    for (const src of [egg.poster, ...Object.values(egg.samples)]) {
      expect(src).toMatch(/\.webp$/);
      expect(statSync(`public${src}`).size).toBeGreaterThan(0);
    }
  });

  it("respects search and never appears as a wallet-owned request", () => {
    expect(showEggExample("open", "")).toBe(true);
    expect(showEggExample("all", "EGG video")).toBe(true);
    expect(showEggExample("all", "stacking")).toBe(false);
    expect(showEggExample("mine", "egg")).toBe(false);
  });
});
