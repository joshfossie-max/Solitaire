import { useReducer } from "react";
import { legalMoves, summarize } from "../../engine/src/api";
import { cardLabel, SUITS } from "../../engine/src/cards";
import {
  money,
  reduceSale,
  start,
  value,
  type Play,
  type Table,
} from "./practiceSale";
import "./practice.css";

function Face({ id }: { id: number }) {
  const label = cardLabel(id);
  return (
    <span className={"face " + (/[♥♦]/.test(label) ? "ruby" : "")}>
      <b>{label}</b>
      <i aria-hidden="true">{label.slice(-1)}</i>
    </span>
  );
}

function labelFor(m: Play, b: Table["board"]) {
  if (m.type === "draw") return "Draw " + b.drawCount;
  if (m.type === "recycle") return "Recycle waste";
  const source =
    m.type === "move_ft"
      ? b.foundations[m.fromPile].at(-1)!
      : m.type === "move_tt"
        ? b.tableau[m.fromPile][m.fromIndex]
        : m.type === "move_tf"
          ? b.tableau[m.fromPile].at(-1)!
          : b.waste[0];
  const dst = "toPile" in m ? b.tableau[m.toPile].at(-1) : undefined;
  return (
    cardLabel(source) +
    " → " +
    ("toPile" in m
      ? dst === undefined
        ? "Column " + (m.toPile + 1)
        : cardLabel(dst)
      : "Foundation")
  );
}

export default function PracticeTable() {
  const [s, send] = useReducer(reduceSale, "A" as const, (hand) => start(hand));
  const { board: b, owner: actor, listing, receipt } = s;
  const moves = legalMoves(b);
  const stock = moves.find((m) => m.type === "draw" || m.type === "recycle");
  const plays = moves.filter((m) => m !== stock);
  const won = summarize(b).completed;
  const play = (move: Play) => send({ type: "play", actor, move });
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
          <button onClick={() => send({ type: "reset", hand: s.hand })}>
            Restart
          </button>
          <button onClick={() => send({ type: "reset", hand: other })}>
            Reset to Hand {other}
          </button>
        </div>
        <div className="layout">
          <section className="felt" aria-label="Game board">
            <div className="stats">
              <strong>
                {won
                  ? "Hand complete"
                  : listing
                    ? "Listed · Play paused"
                    : receipt
                      ? "Buyer’s turn"
                      : "Seller’s turn"}
              </strong>
              <span>
                {b.score} points · {b.foundations.flat().length}/52 home
              </span>
            </div>
            <div className="grid">
              <button
                className={"stock " + (b.stock.length ? "back" : "")}
                disabled={!!listing || !stock}
                aria-label="Stock"
                onClick={() => stock && play(stock)}
              >
                {b.stock.length || (stock ? "↻" : "")}
              </button>
              <div className="waste">
                {b.waste
                  .slice(0, 3)
                  .reverse()
                  .map((id) => (
                    <Face key={id} id={id} />
                  ))}
              </div>
              {b.foundations.map((p, i) => (
                <div className="slot" key={i}>
                  {p.length ? <Face id={p[p.length - 1]} /> : SUITS[i]}
                </div>
              ))}
            </div>
            <div className="grid piles">
              {b.tableau.map((p, i) => (
                <div className="pile" key={i}>
                  {p.map((id, j) =>
                    j < p.length - b.tableauFaceUp![i] ? (
                      <div className="back" key={id} />
                    ) : (
                      <Face key={id} id={id} />
                    ),
                  )}
                </div>
              ))}
            </div>
            <div className="actions">
              <button
                className="draw"
                disabled={!stock || !!listing}
                onClick={() => stock && play(stock)}
              >
                {stock ? labelFor(stock, b) : "Stock empty"}
              </button>
              <button
                disabled={!!listing || !b.history.length}
                onClick={() => send({ type: "undo", actor })}
              >
                Undo
              </button>
              <span>
                {b.history.length} reversible{" "}
                {b.history.length === 1 ? "move" : "moves"}
              </span>
            </div>
            <div className="plays">
              {listing
                ? "Withdraw the listing or buy to resume."
                : won
                  ? "All four suits complete."
                  : plays.length
                    ? plays.map((move, i) => (
                        <button key={i} onClick={() => play(move)}>
                          {labelFor(move, b)}
                        </button>
                      ))
                    : stock
                      ? "Use the stock to continue."
                      : "No moves left."}
            </div>
          </section>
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
