import { legalMoves } from "../../engine/src/api";
import { fresh, session, payout, type Session } from "./session";
import type { Table } from "./practiceSale";

const counters = () => ({
  ms: 0,
  draws: 0,
  recycles: 0,
  moves: 0,
  undos: 0,
  flips: 0,
  placements: 0,
});
type Counts = ReturnType<typeof counters>;
type Buyer =
  "Open" | "Skipped" | "Unfinished" | "Won" | "Conceded" | "Reported loss";
type Observation = {
  seller?: Counts;
  buyer?: Counts;
  outcome?: Buyer;
  note?: string;
  rating?: string;
  position?: Omit<Table["board"], "history">;
  options?: number;
  home?: number;
};
export type Study = Session & { observations?: Observation[] };
type Action = Parameters<typeof session>[1];
type Input =
  | { event: Action; ms: number }
  | { index: number; edit: Pick<Observation, "note" | "rating"> };
export function record(s: Study, input: Input): Study {
  const logs = [...(s.observations ?? [])];
  if ("index" in input) {
    logs[input.index] = { ...logs[input.index], ...input.edit };
    return { ...s, observations: logs };
  }
  const { event: e, ms } = input;
  const next = session(s, e);
  if (e.type === "clear") return fresh();
  if (next === s) return s;
  if (e.type === "deal") {
    logs[s.receipts.length] = { seller: counters() };
    return { ...next, observations: logs };
  }
  const t = s.table;
  if (!t || s.end) return next;
  const buyer = t.owner === "buyer";
  const i = s.receipts.length - Number(buyer);
  const row = { ...logs[i] };
  const counts = row[t.owner];
  if (counts) {
    const c = { ...counts };
    if (!t.listing) c.ms += ms;
    if (e.type === "play" && next.table && next.table.board !== t.board) {
      const b = next.table.board;
      c.moves++;
      if (e.move.type === "draw") c.draws++;
      else if (e.move.type === "recycle") c.recycles++;
      else {
        const down = (board: Table["board"]) =>
          board.tableau.reduce(
            (n, p, j) => n + p.length - (board.tableauFaceUp?.[j] ?? 0),
            0,
          );
        c.flips += Math.max(0, down(t.board) - down(b));
        c.placements++;
      }
    }
    if (e.type === "undo" && next.table?.board !== t.board) c.undos++;
    row[t.owner] = c;
  }
  if (!buyer && next.table?.owner === "buyer") {
    const b = next.table.board;
    // Buyer history starts empty. Retain only the position, never seller undo history.
    const position = { ...b };
    Reflect.deleteProperty(position, "history");
    row.position = position;
    row.options = legalMoves(b).filter(
      (m) => m.type !== "draw" && m.type !== "recycle",
    ).length;
    row.home = b.foundations.flat().length;
    row.buyer = counters();
    row.outcome = "Open";
  }
  if (buyer) {
    if (next.end) row.outcome = next.end;
    else if (e.type === "next")
      row.outcome = !counts
        ? "Unfinished"
        : counts.moves
          ? "Unfinished"
          : "Skipped";
  }
  logs[i] = row;
  return { ...next, observations: logs };
}
const dollars = (n: number) => (n / 10000).toFixed(4);
const fields = [
  "Seconds",
  "Moves",
  "Draws",
  "Recycles",
  "Placements",
  "Flips",
  "Undos",
];
function cells(c?: Counts) {
  return c
    ? [
        (c.ms / 1000).toFixed(1),
        c.moves,
        c.draws,
        c.recycles,
        c.placements,
        c.flips,
        c.undos,
      ]
    : fields.map(() => "");
}
function quote(str: string) {
  const safe = /^[\s]*[=+@-]/.test(str) ? "'" + str : str;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function csv(s: Study) {
  const header = [
    "Hand",
    "Mode",
    "Result",
    "Entry",
    "Credit",
    "Net",
    "Balance",
    "Value steps",
    "Deal",
    ...fields.map((f) => "Seller " + f),
    "Buyer result",
    "Buyer credit",
    "Buyer net",
    ...fields.map((f) => "Buyer " + f),
    "Home at sale",
    "Non-stock plays at sale",
    "Sale position JSON",
    "Buyer value rating",
    "Notes",
  ];
  const rows = s.receipts.map((r, i) => {
    const o = s.observations?.[i];
    const paid =
      o?.outcome === "Won"
        ? payout((r.entry / 10000) as 1 | 2 | 5)
        : o?.outcome === "Conceded"
          ? 0
          : null;
    return [
      r.n,
      r.mode,
      r.result,
      ...[r.entry, r.credit, r.credit - r.entry, r.balance].map(dollars),
      r.steps,
      "deal-" + r.seed,
      ...cells(o?.seller),
      o?.outcome ?? (r.result === "Sold" ? "Unknown" : ""),
      paid === null ? "" : dollars(paid),
      paid === null ? "" : dollars(paid - r.credit),
      ...cells(o?.buyer),
      o?.home ?? "",
      o?.options ?? "",
      o?.position ? quote(JSON.stringify(o.position)) : "",
      quote(o?.rating ?? ""),
      quote(o?.note ?? ""),
    ];
  });
  return [header, ...rows].map((row) => row.join(",")).join("\r\n");
}
export const readClock = () => performance.now();
