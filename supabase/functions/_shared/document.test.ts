import { describe, expect, it } from "vitest";
import { delaiLecture, lireBorne } from "./document";

const flux = (...morceaux: string[]) => new Request("https://exemple.ch", {
  method: "POST", duplex: "half",
  body: new ReadableStream({ start(c) { for (const m of morceaux) c.enqueue(new TextEncoder().encode(m)); c.close(); } }),
} as RequestInit);

describe("recevoir une demande", () => {
  it("rend le texte entier, accents compris, même coupé en morceaux", async () => {
    expect(await lireBorne(flux('{"a":', '"é"}'), 100)).toBe('{"a":"é"}');
  });
  it("s'arrête au-delà de la limite, même sans taille annoncée", async () => {
    const r = flux("x".repeat(60), "x".repeat(60));
    expect(r.headers.get("content-length")).toBeNull();
    expect(await lireBorne(r, 100)).toBeNull();
  });
});

describe("le temps laissé à la lecture", () => {
  it("envoi et lecture ensemble finissent avant la coupure du serveur (150 s)", () => {
    expect(delaiLecture(0, 1_000)).toBe(120_000);
    for (const envoi of [0, 20_000, 60_000, 130_000]) expect(envoi + delaiLecture(0, envoi)).toBeLessThan(150_000);
  });
});
