import { expect, it } from "vitest";
import {
  reduceSale,
  start,
  value,
  type Event,
  type Table,
} from "../src/practiceSale";

const list = { type: "list" } as const;
const draw = { type: "play", actor: "buyer", move: { type: "draw" } } as const;
const buy = { type: "buy", id: 1 } as const;
const undo = { type: "undo", actor: "buyer" } as const;

it("locks seller play, preserves funds on failure and invalidates withdrawn listings", () => {
  const initial = start("A");
  const held = reduceSale(initial, list);
  const failed = reduceSale(held, { ...buy, simulateFailure: true });
  expect(failed).toEqual({ ...held, declined: true });
  const poor = { ...held, wallets: { buyer: 19579, seller: 0 } };
  expect(reduceSale(poor, buy)).toEqual({ ...poor, declined: true });
  expect(reduceSale(held, { ...draw, actor: "seller" })).toBe(held);
  expect(reduceSale(held, { ...undo, actor: "seller" })).toBe(held);
  const withdrawn = reduceSale(failed, { type: "withdraw", id: 1 });
  expect(withdrawn).toEqual({ ...initial, serial: 1 });
  const relisted = reduceSale(withdrawn, list);
  expect(relisted.listing?.id).toBe(2);
  expect(reduceSale(relisted, buy)).toBe(relisted);
  const fresh = reduceSale(
    reduceSale(held, { type: "reset", hand: "B" }),
    list,
  );
  expect(reduceSale(fresh, buy)).toBe(fresh);
});

it("transfers the frozen hand once and keeps the buyer's draw cost after undo", () => {
  const held = reduceSale(start("A"), list);
  expect(held.listing?.price).toBe(19580);
  const sold = reduceSale(held, buy);
  expect(sold.owner).toBe("buyer");
  expect(sold.wallets).toEqual({ seller: 19580, buyer: 30420 });
  expect(sold.board).toEqual({ ...held.board, history: [], undos: 0 });
  expect(sold.listing).toBeNull();
  expect(sold.receipt).toEqual({ id: 1, price: 19580 });
  const blocked: Event[] = [
    buy,
    list,
    { ...draw, actor: "seller" },
    { ...undo, actor: "seller" },
  ];
  for (const event of blocked) expect(reduceSale(sold, event)).toBe(sold);
  const next = reduceSale(sold, draw);
  expect(next.board.stock).toHaveLength(15);
  const back = reduceSale(next, undo);
  expect(back.board).toEqual({ ...sold.board, undos: 1 });
  expect(reduceSale(back, undo)).toEqual(back);
  expect(back.terms).toEqual({ tier: 2, steps: 9 });
  expect(value(back.terms)).toBe(19370);
  expect(back.wallets).toEqual(sold.wallets);
});

it("preserves the listed tier and mode across transfer", () => {
  for (const tier of [1, 2, 5] as const)
    for (const mode of [1, 3] as const) {
      const initial: Table = start("B", tier, mode);
      const sold = reduceSale(reduceSale(initial, list), buy);
      const next = reduceSale(sold, draw);
      expect(next.board.drawCount).toBe(mode);
      expect(next.terms).toEqual({ tier, steps: mode * 3 });
      expect(next.wallets.seller + next.wallets.buyer).toBe(50000);
    }
});

it("lets the buyer score with the ace of diamonds without spending a draw", () => {
  const sold = reduceSale(reduceSale(start("B"), list), buy);
  const played = reduceSale(sold, {
    type: "play",
    actor: "buyer",
    move: { type: "move_tf", fromPile: 3 },
  });
  expect(played.board.score).toBe(10);
  expect(played.terms).toEqual(sold.terms);
  expect(reduceSale(played, undo).board).toEqual({ ...sold.board, undos: 1 });
});
