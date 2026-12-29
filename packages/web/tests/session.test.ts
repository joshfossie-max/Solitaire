import { expect, it } from "vitest";
import { fresh, session, opening } from "../src/session";
import { value } from "../src/practiceSale";
const deal = {
  type: "deal",
  tier: 2,
  mode: 3,
  seed: "28b7bd766a0506a526c2c43204ad3c12",
} as const;
const draw = { type: "play", actor: "seller", move: { type: "draw" } } as const;
const buy = { type: "buy", id: 1 } as const;
const next = { type: "next" } as const;
const concede = { type: "concede" } as const;

it("charges once, carries consumed value through undo and pays only on sale", () => {
  const a = session(fresh(), deal);
  expect(a.balance).toBe(180000);
  expect(a.table?.board.stock.length).toBe(24);
  expect(session(a, deal)).toBe(a);
  expect(session(a, next)).toBe(a);
  const b = session(session(session(a, draw), draw), {
    type: "undo",
    actor: "seller",
  });
  expect(value(b.table!.terms)).toBe(19580);
  expect(b.balance).toBe(a.balance);
  const listed = session(b, { type: "list" });
  expect(session(listed, concede)).toBe(listed);
  const restored = JSON.parse(JSON.stringify(listed));
  const sold = session(restored, buy);
  expect(sold.balance).toBe(199580);
  expect(sold.receipts[0].result).toBe("Sold");
  expect(sold.table?.board.history).toEqual([]);
  expect(session(sold, buy).balance).toBe(199580);
  const buyer = session(sold, { ...draw, actor: "buyer" });
  expect(session(buyer, concede).receipts).toHaveLength(1);
  expect(session(session(buyer, next), deal).balance).toBe(179580);
});
it("settles a win once for the current owner", () => {
  for (const buyer of [false, true]) {
    let a = session(fresh(), deal);
    if (buyer) a = session(session(a, { type: "list" }), buy);
    const t = a.table!;
    const b = t.board;
    b.tableau = Array.from({ length: 7 }, () => []);
    b.tableauFaceUp = Array(7).fill(0);
    b.stock = [];
    b.waste = [51];
    b.foundations = Array.from({ length: 4 }, (_, i) =>
      Array.from({ length: i === 3 ? 12 : 13 }, (_, j) => 13 * i + j),
    );
    const win = session(a, {
      type: "play",
      actor: t.owner,
      move: { type: "place_f", from: "waste" },
    });
    expect(win.end).toBe("Won");
    expect(win.balance).toBe(buyer ? opening : 214000);
    expect(win.table?.wallets.buyer).toBe(buyer ? 64000 : 50000);
    expect(win.receipts).toHaveLength(1);
    expect(session(win, { type: "undo", actor: t.owner })).toBe(win);
    expect(session(win, concede)).toBe(win);
  }
});
it("carries four losses to zero, rejects overdrafts and resets explicitly", () => {
  let a = fresh();
  for (let i = 0; i < 4; i++)
    a = session(
      session(session(a, { ...deal, tier: 5, mode: 1 }), concede),
      next,
    );
  expect(a.balance).toBe(0);
  expect(a.receipts).toHaveLength(4);
  expect(session(a, deal)).toBe(a);
  expect(session(a, { type: "clear" })).toEqual(fresh());
});
