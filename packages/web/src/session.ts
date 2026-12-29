import { init, summarize } from "../../engine/src/api";
import { reduceSale, type Table, type Event } from "./practiceSale";

export const opening = 200000;
export type Tier = Table["terms"]["tier"];
type Mode = 1 | 3;
export type Result = "Won" | "Sold" | "Conceded";
type Receipt = {
  n: number;
  seed: string;
  mode: Mode;
  entry: number;
  credit: number;
  balance: number;
  steps: number;
  result: Result;
};
export type Session = {
  balance: number;
  receipts: Receipt[];
  seed: string;
  table: Table | null;
  end: "Won" | "Conceded" | null;
  serial: number;
};
export const fresh = (): Session => ({
  balance: opening,
  receipts: [],
  seed: "",
  table: null,
  end: null,
  serial: 0,
});
export const payout = (tier: Tier) => tier * 17000;
type Action =
  | Exclude<Event, { type: "reset" }>
  | { type: "deal"; seed: string; tier: Tier; mode: Mode }
  | { type: "concede" }
  | { type: "next" }
  | { type: "clear" };

export function session(s: Session, e: Action): Session {
  if (e.type === "clear") return fresh();
  const t = s.table;
  if (e.type === "deal") {
    const balance = s.balance - e.tier * 10000;
    if (
      t ||
      balance < 0 ||
      ![1, 2, 5].includes(e.tier) ||
      ![1, 3].includes(e.mode)
    )
      return s;
    return {
      ...s,
      balance,
      seed: e.seed,
      table: {
        hand: "Random",
        board: init({ seed: e.seed, drawCount: e.mode, ruleset: "classic_v1" }),
        owner: "seller",
        terms: { tier: e.tier, steps: 0 },
        wallets: { seller: balance, buyer: 50000 },
        serial: s.serial,
        listing: null,
        receipt: null,
        declined: false,
      },
    };
  }
  if (!t) return s;
  if (e.type === "next")
    return s.end || t.receipt ? { ...s, table: null, end: null, seed: "" } : s;
  if (s.end || (e.type === "concede" && t.listing)) return s;
  const table = e.type === "concede" ? t : reduceSale(t, e);
  const sold = t.owner === "seller" && table.owner === "buyer";
  const end =
    e.type === "concede"
      ? "Conceded"
      : summarize(table.board).completed
        ? "Won"
        : null;
  const next: Session = { ...s, serial: table.serial, table, end };
  if (!end && !sold) return next;
  const win = end === "Won" ? payout(t.terms.tier) : 0;
  if (t.owner === "buyer") {
    return {
      ...next,
      table: {
        ...table,
        wallets: { ...table.wallets, buyer: table.wallets.buyer + win },
      },
    };
  }
  const credit = sold ? table.receipt!.price : win;
  const balance = s.balance + credit;
  return {
    ...next,
    balance,
    table: { ...table, wallets: { ...table.wallets, seller: balance } },
    receipts: [
      ...s.receipts,
      {
        n: s.receipts.length + 1,
        seed: s.seed,
        mode: t.board.drawCount,
        entry: t.terms.tier * 10000,
        credit,
        balance,
        steps: table.terms.steps,
        result: sold ? "Sold" : end!,
      },
    ],
  };
}
