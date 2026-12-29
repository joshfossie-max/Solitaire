import {
  cloneEngineState,
  dispatchMove,
  init,
  legalMoves,
  summarize,
  undoLastMove,
} from "../../engine/src/api";
import {
  buildBuyerGameCopyPayloadV1,
  type BuyerGameCopySourceSnapshot,
} from "./buyerGameCopy";

export const deals = {
  A: "28b7bd766a0506a526c2c43204ad3c12",
  B: "fa3f3e63e5cce9f5c0172137d8f22c84",
};
type Board = ReturnType<typeof init>;
type Owner = "seller" | "buyer";
export type Play = ReturnType<typeof legalMoves>[number];
type Terms = { tier: 1 | 2 | 5; steps: number };
type Listing = {
  id: number;
  price: number;
  terms: Terms;
  source: BuyerGameCopySourceSnapshot;
};
export type Table = {
  hand: keyof typeof deals | "Random";
  owner: Owner;
  board: Board;
  terms: Terms;
  wallets: Record<Owner, number>;
  serial: number;
  listing: Listing | null;
  receipt: { id: number; price: number } | null;
  declined: boolean;
};

// One unit is $0.0001. This local simulation models only the transfer price.
export const money = (units: number) => "$" + (units / 10000).toFixed(4);
export const value = ({ tier, steps }: Terms) =>
  tier * Math.max(0, 10000 - 35 * steps);

export function start(
  hand: keyof typeof deals,
  tier: Terms["tier"] = 2,
  mode: 1 | 3 = 3,
): Table {
  const initial = init({
    seed: deals[hand],
    ruleset: "classic_v1",
    drawCount: mode,
  });
  const draw = { type: "draw3" } as const;
  return {
    hand,
    owner: "seller",
    board: dispatchMove(dispatchMove(initial, draw), draw),
    terms: { tier, steps: 2 * mode },
    wallets: { seller: 0, buyer: 50000 },
    serial: 0,
    listing: null,
    receipt: null,
    declined: false,
  };
}

export type Event =
  | { type: "reset"; hand: keyof typeof deals }
  | { type: "list" }
  | { type: "withdraw"; id: number }
  | { type: "buy"; id: number; simulateFailure?: boolean }
  | { type: "undo"; actor: Owner }
  | { type: "play"; actor: Owner; move: Play };

export function reduceSale(s: Table, e: Event): Table {
  if (e.type === "reset") return { ...start(e.hand), serial: s.serial };
  const listing = s.listing;
  if (e.type === "withdraw" || e.type === "buy") {
    if (!listing || listing.id !== e.id || s.owner !== "seller") return s;
    if (e.type === "withdraw") return { ...s, listing: null, declined: false };
    const { price, source, id, terms } = listing;
    if (e.simulateFailure || s.wallets.buyer < price)
      return { ...s, declined: true };

    // Stage a single local transition. Nothing is committed until the copy succeeds.
    const wallets = {
      seller: s.wallets.seller + price,
      buyer: s.wallets.buyer - price,
    };
    const copy = buildBuyerGameCopyPayloadV1(source, {
      authenticatedBuyerAccountId: "practice-buyer",
      purchaseSettlementConfirmed: true,
      ownershipTransferConfirmed: true,
    });
    return {
      ...s,
      owner: "buyer",
      board: copy.engineState,
      wallets,
      listing: null,
      terms: { tier: terms.tier, steps: copy.listingValue.valueSteps },
      receipt: { id, price },
      declined: false,
    };
  }
  if (listing) return s;
  if (e.type === "list") {
    const price = value(s.terms);
    if (s.owner !== "seller" || !price || summarize(s.board).completed)
      return s;
    const id = s.serial + 1;
    const source = {
      engineStateSnapshot: cloneEngineState(s.board),
      listingIdLabel: "practice-" + id,
      status: "Listed",
      valueSteps: s.terms.steps,
      currentListingValueLabel: money(price),
      remainingPercentLabel: (price / (100 * s.terms.tier)).toFixed(2) + "%",
    };
    return {
      ...s,
      serial: id,
      listing: { id, price, source, terms: { ...s.terms } },
    };
  }
  if (e.actor !== s.owner) return s;
  if (e.type === "undo") return { ...s, board: undoLastMove(s.board) };
  const move = legalMoves(s.board).find((candidate) =>
    Object.entries(candidate).every(
      ([key, expected]) => Reflect.get(e.move, key) === expected,
    ),
  );
  if (!move) return s;
  const board = dispatchMove(
    s.board,
    move.type === "draw" ? { type: "draw3" } : move,
  );
  if (board === s.board) return s;
  const steps = s.terms.steps + (move.type === "draw" ? board.drawCount : 0);
  return { ...s, board, terms: { ...s.terms, steps } };
}
