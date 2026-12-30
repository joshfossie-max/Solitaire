import { useEffect, useReducer, useState } from "react";
import Board from "./Board";
import { money, value } from "./practiceSale";
import {
  fresh,
  opening,
  payout,
  session,
  type Session,
  type Tier,
} from "./session";
import { record, csv as exportRows, type Study, readClock } from "./playtest";
import { useRef } from "react";
import "./practice.css";
import "./session.css";

const key = "solitaire.practice.session.v1";
const cash = (amount: number) => money(amount).replace(/(\.\d\d)00$/, "$1");
const delta = (amount: number) =>
  (amount < 0 ? "−" : amount > 0 ? "+" : "") + cash(Math.abs(amount));
function restore(initial?: Study): Study {
  try {
    const data = localStorage.getItem(key);
    if (data) {
      const s = JSON.parse(data);
      if (
        Array.isArray(s.receipts) &&
        Number.isSafeInteger(s.balance) &&
        s.balance >= 0 &&
        (!s.table || s.table.board?.stock)
      )
        return s;
    }
  } catch {
    /* Session remains available without browser storage. */
  }
  return initial ?? fresh();
}
function seed() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
function download(s: Session) {
  const csv = exportRows(s);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "Solitaire-results.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

export default function SessionTable({ initial }: { initial?: Study }) {
  const [s, dispatch] = useReducer(record, initial, restore);
  const clock = useRef(0);
  useEffect(() => {
    const restart = () => {
      clock.current = document.hidden ? 0 : readClock();
    };
    restart();
    document.addEventListener("visibilitychange", restart);
    return () => document.removeEventListener("visibilitychange", restart);
  }, []);
  function send(event: Parameters<typeof session>[1]) {
    const now = readClock();
    const ms = clock.current
      ? Math.max(0, Math.min(60000, now - clock.current))
      : 0;
    clock.current = document.hidden ? 0 : now;
    if (
      event.type === "deal" ||
      event.type === "clear" ||
      event.type === "next"
    )
      select(null);
    dispatch({ event, ms });
  }
  const [selection, select] = useState<number | null>(null);
  const index =
    selection ??
    (s.table && !s.end && s.table.owner === "seller"
      ? s.receipts.length
      : s.receipts.length - 1);
  const observation = s.observations?.[index];

  const { table: t, receipts: rows, end, balance } = s;
  const last = rows.at(-1);
  const [tier, setTier] = useState<Tier>(
    t?.terms.tier ??
      (last?.entry === 50000 ? 5 : last?.entry === 20000 ? 2 : 1),
  );
  const [mode, setMode] = useState<1 | 3>(
    t?.board.drawCount ?? last?.mode ?? 1,
  );
  const [saved, setSaved] = useState(true);
  const [confirm, setConfirm] = useState<"clear" | "give" | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(s));
      if (!saved) queueMicrotask(() => setSaved(true));
    } catch {
      if (saved) queueMicrotask(() => setSaved(false));
    }
  }, [s, saved]);
  const n = rows.length;
  const settled = last?.balance ?? opening;
  const buyer = t?.owner === "buyer";
  const listing = t?.listing;
  const price = t ? value(t.terms) : 0;
  const wins = rows.filter((r) => r.result === "Won").length;
  const sales = rows.filter((r) => r.result === "Sold").length;
  const terms = t?.terms.tier ?? tier;
  const entry = terms * 10000;
  const reward = payout(terms);
  const next = (
    <button
      className="primary"
      onClick={() => {
        setConfirm(null);
        send({ type: "next" });
      }}
    >
      Choose next deal
    </button>
  );
  return (
    <div className="practice session">
      <div className="sheet">
        <header>
          <strong>♠ Solitaire</strong>
          <span>Practice · Simulated funds</span>
        </header>
        <div className="totals">
          <div>
            <small>Your wallet</small>
            <h1>{cash(balance)}</h1>
          </div>
          <div>
            <small>Settled net</small>
            <strong>{delta(settled - opening)}</strong>
          </div>
          <div>
            <small>Played</small>
            <strong>{n}</strong>
          </div>
          <div>
            <small>Won</small>
            <strong>{wins}</strong>
          </div>
          <div>
            <small>Sold</small>
            <strong>{sales}</strong>
          </div>
          <div>
            <small>Conceded</small>
            <strong>{n - wins - sales}</strong>
          </div>
        </div>
        {!saved && (
          <p role="alert">
            Browser storage is unavailable. Keep this tab open and export
            results before leaving.
          </p>
        )}
        <div className="layout">
          {!t ? (
            <section className="felt deal">
              <small>Hand {n + 1} · Random deal</small>
              <h2>{!n ? "Your $20 table" : "Another hand?"}</h2>
              <div className="choice">Entry</div>
              <div className="choices">
                {([1, 2, 5] as const).map((k) => (
                  <button
                    key={k}
                    aria-pressed={tier === k}
                    onClick={() => setTier(k)}
                  >
                    ${k}
                  </button>
                ))}
              </div>
              <div className="choice">Stock</div>
              <div className="choices">
                {([1, 3] as const).map((k) => (
                  <button
                    key={k}
                    aria-pressed={mode === k}
                    onClick={() => setMode(k)}
                  >
                    Draw {k}
                  </button>
                ))}
              </div>
              <button
                className="go"
                disabled={balance < entry}
                onClick={() => send({ type: "deal", seed: seed(), tier, mode })}
              >
                Deal for {cash(entry)}
              </button>
              <div>
                {balance >= entry
                  ? "Wallet after entry · " + cash(balance - entry)
                  : balance < 10000
                    ? "Below the $1 minimum. Export your results or reset below."
                    : "Choose a smaller entry."}
              </div>
            </section>
          ) : (
            <Board s={t} locked={!!end} send={send} />
          )}
          <aside>
            {!t ? (
              <section>
                <small>Before you deal</small>
                <h2>{cash(reward)}</h2>
                <div className="sub">Total return on a win · 1.70×</div>
                <p>
                  Win for a net {delta(reward - entry)}, concede for{" "}
                  {delta(-entry)}, or sell for the value left.
                </p>
                <p>
                  Each Draw {mode} reduces sale value by{" "}
                  {money(35 * tier * mode)} down to zero. Recycling is free.
                  Undo never restores value.
                </p>
                <p>
                  Only entry comes out of your wallet. Draws leave your win
                  payout alone. No fees.
                </p>
              </section>
            ) : (
              <section aria-live="polite">
                <small>
                  Hand {n + (buyer || end ? 0 : 1)} · ${terms} entry · Draw{" "}
                  {t.board.drawCount}
                </small>
                {end ? (
                  <>
                    <h2>{end}</h2>
                    {buyer ? (
                      <p>
                        Buyer received {cash(end === "Won" ? reward : 0)}. Final
                        buyer balance {cash(t.wallets.buyer)}. Your sale stands.
                      </p>
                    ) : (
                      <p>
                        Your return was {cash(last!.credit)}. Hand net{" "}
                        <b>{delta(last!.credit - entry)}</b>.
                      </p>
                    )}
                    {next}
                  </>
                ) : buyer ? (
                  <>
                    <h2>Sold</h2>
                    <p className="paid">
                      You received {cash(t.receipt!.price)}. Net{" "}
                      {delta(t.receipt!.price - entry)}.
                    </p>
                    <p>
                      Play on as the buyer or leave this hand. The buyer has{" "}
                      {cash(t.wallets.buyer)} left from a separate $5. Their
                      result leaves your wallet unchanged.
                    </p>
                    <p>Buyer win pays {cash(reward)}.</p>
                    {next}
                  </>
                ) : (
                  <>
                    <h2>{money(price)}</h2>
                    <div className="sub">
                      {listing ? "Frozen offer" : "Sale value"} ·{" "}
                      {t.terms.steps} steps used
                    </div>
                    {listing ? (
                      <>
                        <p>
                          Your wallet will rise to {cash(balance + price)}. Your
                          net on this hand will be <b>{delta(price - entry)}</b>
                          .
                        </p>
                        <p>
                          A simulated buyer will take this exact position. You
                          can play their turn separately.
                        </p>
                        <button
                          className="primary"
                          onClick={() => send({ type: "buy", id: listing.id })}
                        >
                          Sell for {money(price)}
                        </button>
                        <button
                          onClick={() =>
                            send({ type: "withdraw", id: listing.id })
                          }
                        >
                          Withdraw and keep playing
                        </button>
                      </>
                    ) : (
                      <>
                        <p>
                          Entry paid. A win returns <b>{cash(reward)}</b>. Each
                          draw reduces sale value by{" "}
                          {money(35 * terms * t.board.drawCount)}, down to zero.
                        </p>
                        <button
                          className="primary"
                          disabled={!price}
                          onClick={() => send({ type: "list" })}
                        >
                          {price
                            ? "List for " + money(price)
                            : "No sale value left"}
                        </button>
                        <p>
                          Listing pauses play. Review the offer before selling.
                        </p>
                      </>
                    )}
                  </>
                )}
                {!end &&
                  !listing &&
                  (confirm === "give" ? (
                    <>
                      <p>
                        End this hand for $0?{" "}
                        {buyer
                          ? "Your sale is final."
                          : "You lose the " + cash(entry) + " entry."}
                      </p>
                      <button
                        onClick={() => {
                          setConfirm(null);
                          send({ type: "concede" });
                        }}
                      >
                        Confirm concession
                      </button>
                      <button onClick={() => setConfirm(null)}>
                        Keep playing
                      </button>
                    </>
                  ) : (
                    <button
                      className="minor"
                      onClick={() => setConfirm("give")}
                    >
                      Concede hand
                    </button>
                  ))}
              </section>
            )}
            {last && (
              <section>
                <small>Last receipt · Hand {last.n}</small>
                <div className="wallet">
                  {last.result}
                  <b>{delta(last.credit - last.entry)}</b>
                </div>
                <p>
                  {cash(last.credit)} returned on {cash(last.entry)} entry.
                  Wallet after settlement {cash(last.balance)}.
                </p>
              </section>
            )}
            {t && (
              <section>
                <small>At the table</small>
                <p>
                  Use the stock or choose a move below the cards. Undo restores
                  the board only. Finish all four suits to win.
                </p>
              </section>
            )}
          </aside>
        </div>
        {index >= 0 && (
          <details className="notes">
            <summary>Playtest journal · Hand {index + 1}</summary>
            <label>
              Hand{" "}
              <select
                value={index}
                onChange={(e) => select(Number(e.target.value))}
              >
                {Array.from(
                  { length: n + Number(Boolean(t && !end && !buyer)) },
                  (_, i) => (
                    <option key={i} value={i}>
                      {i + 1} · {rows[i]?.result ?? "In progress"}
                    </option>
                  ),
                )}
              </select>
            </label>
            {observation?.outcome && (
              <label>
                Buyer experience · {observation.outcome}
                <select
                  aria-label="Buyer value"
                  value={observation.rating ?? ""}
                  onChange={(e) =>
                    dispatch({ index, edit: { rating: e.target.value } })
                  }
                >
                  <option value="">How did the price feel?</option>
                  <option>Too expensive</option>
                  <option>Fair</option>
                  <option>A bargain</option>
                  <option>Unsure</option>
                </select>
              </label>
            )}
            <label>
              Optional notes
              <textarea
                placeholder="What made you keep playing, sell, or stop?"
                maxLength={1500}
                value={observation?.note ?? ""}
                onChange={(e) =>
                  dispatch({ index, edit: { note: e.target.value } })
                }
              />
            </label>
            <p>
              Notes stay in this browser and go into the CSV once your hand
              settles. Buyer time starts at sale. Timers count visible time
              between actions, up to 60 seconds per gap. Listing review is
              excluded.
            </p>
          </details>
        )}
        <section className="log">
          <div className="logtop">
            <strong>Session history</strong>
            <button disabled={!n} onClick={() => download(s)}>
              Export CSV
            </button>
            <button onClick={() => setConfirm("clear")}>Reset session</button>
          </div>
          {confirm === "clear" && (
            <div className="logtop">
              <span>Erase all hands and restore $20?</span>
              <button
                onClick={() => {
                  send({ type: "clear" });
                  setConfirm(null);
                }}
              >
                Erase and reset
              </button>
              <button onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          )}
          <p>
            {saved
              ? "Saved in this browser when storage is available. Use one tab and reopen the same file. "
              : ""}
            CSV includes settled hands, buyer results, timing, handoff positions
            and notes. Export before resetting. No data is sent automatically.
          </p>
          {n > 0 && (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Hand",
                      "Mode",
                      "Result",
                      "Buyer",
                      "Entry",
                      "Credit",
                      "Net",
                      "Wallet",
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...rows].reverse().map((r) => (
                    <tr key={r.n}>
                      <td>{r.n}</td>
                      <td>Draw {r.mode}</td>
                      <td>{r.result}</td>
                      <td>
                        {s.observations?.[r.n - 1]?.outcome ??
                          (r.result === "Sold" ? "Unknown" : "—")}
                      </td>
                      <td>{cash(r.entry)}</td>
                      <td>{cash(r.credit)}</td>
                      <td>{delta(r.credit - r.entry)}</td>
                      <td>{cash(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
