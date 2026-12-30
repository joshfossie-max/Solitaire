import { it, expect } from "vitest";
import { record, csv, type Study } from "../src/playtest";
import { fresh, session } from "../src/session";
const act = (s: Study, event: Parameters<typeof session>[1]) =>
  record(s, { event, ms: 2500 });
const draw = { type: "play", actor: "seller", move: { type: "draw" } } as const;
const deal = {
  type: "deal",
  tier: 1,
  mode: 1,
  seed: "28b7bd766a0506a526c2c43204ad3c12",
} as const;
function sold() {
  let s = act(fresh(), deal);
  s = act(s, draw);
  s = act(s, { type: "list" });
  return act(s, { type: "buy", id: 1 });
}
it("keeps a detached sale position and independent role counts", () => {
  const a = sold();
  const b = act(a, { ...draw, actor: "buyer" });
  const c = act(b, { type: "undo", actor: "buyer" });
  const s = act(c, { type: "concede" });
  const row = s.observations![0];
  expect(row.seller).toMatchObject({ draws: 1, moves: 1, ms: 5000 });
  expect(row.buyer).toMatchObject({ draws: 1, moves: 1, undos: 1, ms: 7500 });
  expect(row.outcome).toBe("Conceded");
  expect(row.position?.stock).toHaveLength(23);
  expect(row.position).not.toHaveProperty("history");
  expect(s.balance).toBe(a.balance);
  expect(csv(s)).toContain("Conceded,0.0000,-0.9965");
});
it("distinguishes skipping from leaving and from an open turn", () => {
  const s = sold();
  expect(s.observations![0].outcome).toBe("Open");
  expect(act(s, { type: "next" }).observations![0].outcome).toBe("Skipped");
  const left = act(act(s, { ...draw, actor: "buyer" }), { type: "next" });
  expect(left.observations![0].outcome).toBe("Unfinished");
  expect(csv(left)).toContain("Unfinished,,,");
});
it("preserves quoted notes, keeps old rows unmeasured and clears on reset", () => {
  const s = record(sold(), {
    index: 0,
    edit: { note: '=test,"hand"', rating: "Fair" },
  });
  expect(csv(s)).toContain(`"Fair","'=test,""hand"""`);
  const old = JSON.parse(JSON.stringify(s));
  delete old.observations;
  expect(csv(old)).toContain("Unknown");
  expect(act(s, { type: "clear" })).toEqual(fresh());
});
