import { useReducer } from "react";
import { summarize } from "../../engine/src/api";
import Board from "./Board";
import { money, reduceSale, start, value } from "./practiceSale";
import "./practice.css";

export default function PracticeTable() {
  const [s, send] = useReducer(reduceSale, "A" as const, (hand) => start(hand));
  const { listing, receipt, board: b } = s;
  const won = summarize(b).completed;
  const price = value(s.terms);
  const other = s.hand === "A" ? "B" : "A";
  return (
    <div className="practice">
      <div className="sheet">
        <header>
          <strong>♠ Solitaire</strong>
          <span>Practice table / Simulated funds</span>
        </header>
        <div className="intro">
          <h1>Hand {s.hand}</h1>
          <span>
            ${s.terms.tier} entry · Draw {b.drawCount}
          </span>
          <button
            onClick={() =>
              send({ type: "reset", hand: s.hand === "B" ? "B" : "A" })
            }
          >
            Restart
          </button>
          <button onClick={() => send({ type: "reset", hand: other })}>
            Reset to Hand {other}
          </button>
        </div>
        <div className="layout">
          <Board s={s} send={send} />
          <aside>
            <section aria-live="polite">
              <small>
                {listing
                  ? "Buyer review"
                  : receipt
                    ? "Buyer owns this hand"
                    : "Seller owns this hand"}
              </small>
              <h2>{money(price)}</h2>
              <div className="sub">
                Remaining value · {s.terms.steps} steps used
              </div>
              {listing ? (
                <>
                  <p>
                    Listing #{listing.id} holds this exact position. Buy it to
                    take the next turn with a fresh undo history.
                  </p>
                  {s.declined && (
                    <p role="alert">
                      Sale declined. The seller still owns this hand. Both
                      balances are unchanged.
                    </p>
                  )}
                  <button
                    className="primary"
                    onClick={() => send({ type: "buy", id: listing.id })}
                  >
                    Buy for {money(listing.price)}
                  </button>
                  <button
                    onClick={() => send({ type: "withdraw", id: listing.id })}
                  >
                    Withdraw listing
                  </button>
                  <button
                    className="minor"
                    onClick={() =>
                      send({
                        type: "buy",
                        id: listing.id,
                        simulateFailure: true,
                      })
                    }
                  >
                    Try a failed sale
                  </button>
                </>
              ) : receipt ? (
                <>
                  <p className="paid">
                    ✓ Sold for {money(receipt.price)} · #{receipt.id}
                  </p>
                  <p>
                    Play as the buyer. You can only undo your own moves. Undo
                    never refunds a draw.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Keep playing or list this hand. Each full draw reduces its
                    value by {money(35 * s.terms.tier * b.drawCount)}.
                  </p>
                  <button
                    className="primary"
                    disabled={won || !price}
                    onClick={() => send({ type: "list" })}
                  >
                    List for {money(price)}
                  </button>
                </>
              )}
            </section>
            <section>
              <small>Practice balances</small>
              <div className="wallet">
                Seller <b>{money(s.wallets.seller)}</b>
              </div>
              <div className="wallet">
                Buyer <b>{money(s.wallets.buyer)}</b>
              </div>
              <p>
                Only the sale moves funds. Restarting or switching hands resets
                both balances.
              </p>
            </section>
          </aside>
        </div>
        <footer>
          Choose a move below the cards. Both hands start after two draws.
          Refreshing clears this session.
        </footer>
      </div>
    </div>
  );
}
