import { strict as assert } from "node:assert";
import { it } from "vitest";
import {
  cloneEngineState,
  dispatchMove,
  init,
  legalMoves,
  undoLastMove,
} from "../../engine/src/api";
import { buildBuyerGameCopyPayloadV1 } from "../src/buyerGameCopy";

// The two Draw 3 deals from the Main 11 replay. Prices are listing fixtures.
// The transaction itself is outside this test.
const hands = [
  { name: "A", seed: "28b7bd766a0506a526c2c43204ad3c12", plays: 0 },
  { name: "B", seed: "fa3f3e63e5cce9f5c0172137d8f22c84", plays: 6 },
];

for (const { name, seed, plays } of hands) {
  it(`resumes hand ${name} and stops buyer undo at the listed position`, () => {
    const draw = { type: "draw3" } as const;
    const deal = init({ seed, ruleset: "classic_v1", drawCount: 3 });
    const seller = dispatchMove(dispatchMove(deal, draw), draw);
    const frozen = cloneEngineState(seller);
    const before = structuredClone(frozen);
    assert.equal(before.history.length, 2);

    const copy = buildBuyerGameCopyPayloadV1(
      {
        listingIdLabel: `preview-listing-${seed.slice(0, 8)}`,
        status: "Preview-only listing created locally",
        engineStateSnapshot: frozen,
        currentListingValueLabel: "$1.9580",
        valueSteps: 6,
        remainingPercentLabel: "97.90%",
      },
      {
        authenticatedBuyerAccountId: "test-buyer",
        purchaseSettlementConfirmed: true,
        ownershipTransferConfirmed: true,
      }
    );

    const buyer = copy.engineState;
    assert.deepEqual(buyer, { ...before, history: [], undos: 0 });
    assert.equal(copy.listingValue.valueSteps, 6);
    assert.equal(copy.listingValue.currentListingValueLabel, "$1.9580");
    assert.equal(legalMoves(buyer).filter(m => m.type !== "draw").length, plays);
    assert.deepEqual(undoLastMove(buyer), buyer);

    // Hand A must draw. Hand B moves the ace of diamonds to its foundation.
    const next = name === "A"
      ? dispatchMove(buyer, draw)
      : dispatchMove(buyer, { type: "move_tf", fromPile: 3 });
    assert.equal(next.tick, before.tick + 1);
    assert.equal(next.history.length, 1);
    if (name === "A") {
      assert.equal(next.stock.length, 15);
      assert.equal(next.waste.length, 9);
    } else {
      assert.deepEqual(next.foundations[1], [13]);
      assert.equal(next.score, before.score + 10);
    }

    const back = undoLastMove(next);
    assert.deepEqual(back, { ...before, history: [], undos: 1 });
    const boundary = structuredClone(back);
    assert.deepEqual(undoLastMove(back), boundary);
    assert.deepEqual(frozen, before);
    assert.deepEqual(seller, before);
  });
}
