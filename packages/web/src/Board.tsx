import { legalMoves, summarize } from "../../engine/src/api";
import { cardLabel, SUITS } from "../../engine/src/cards";
import type { Play, Table, Event } from "./practiceSale";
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

export default function Board({
  s,
  send,
  locked = false,
}: {
  s: Table;
  send: (e: Exclude<Event, { type: "reset" }>) => void;
  locked?: boolean;
}) {
  const { board: b, owner: actor, listing, receipt } = s;
  const moves = legalMoves(b);
  const stock = moves.find((m) => m.type === "draw" || m.type === "recycle");
  const plays = moves.filter((m) => m !== stock);
  const won = summarize(b).completed;
  const play = (move: Play) => send({ type: "play", actor, move });
  return (
    <section className="felt" aria-label="Game board">
      <div className="stats">
        <strong>
          {locked && !won
            ? "Hand conceded"
            : won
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
          disabled={locked || !!listing || !stock}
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
          disabled={locked || !stock || !!listing}
          onClick={() => stock && play(stock)}
        >
          {stock ? labelFor(stock, b) : "Stock empty"}
        </button>
        <button
          disabled={locked || !!listing || !b.history.length}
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
        {locked
          ? "This hand is settled."
          : listing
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
  );
}
