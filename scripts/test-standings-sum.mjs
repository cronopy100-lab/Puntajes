/** Verifica la regla de acumulado: mismos piloto+categoría entre fechas. */
import assert from "node:assert/strict";

function riderKey(name) {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function contestKey(name, fallbackId = "") {
  return riderKey(name) || fallbackId;
}

function accumulate(rows) {
  const map = new Map();
  for (const row of rows) {
    const key = `${contestKey(row.contest)}::${riderKey(row.name)}`;
    const prev = map.get(key) || { name: row.name, contest: row.contest, total: 0, byEvent: {} };
    prev.total += row.points;
    prev.byEvent[row.eventId] = (prev.byEvent[row.eventId] || 0) + row.points;
    map.set(key, prev);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

const rows = [
  { eventId: "1001", contest: "MX1", name: "Suyan Mocellin", points: 20 },
  { eventId: "1002", contest: "MX1", name: "Suyan Mocellin", points: 15 },
  { eventId: "1001", contest: "MX1", name: "Otro Piloto", points: 25 },
  { eventId: "1002", contest: "MX2", name: "Suyan Mocellin", points: 22 },
];

const standings = accumulate(rows);
const suyanMx1 = standings.find((row) => row.name === "Suyan Mocellin" && row.contest === "MX1");
assert.equal(suyanMx1.total, 35);
assert.equal(suyanMx1.byEvent["1001"], 20);
assert.equal(suyanMx1.byEvent["1002"], 15);
assert.equal(
  standings.find((row) => row.name === "Suyan Mocellin" && row.contest === "MX2").total,
  22,
);
console.log("ok: Suyan Mocellin MX1 = 35 (20+15); MX2 queda aparte");
