// Claude adapter: Card Golf. Rules questions, and adding up a player's 4 cards from a photo with the group's own rules
// (the same ones as How to play). Claude only reads the cards; the hole total is worked out here.
const GOLF_RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "Joker"];
const golfVal = rk => rk === "A" ? 1 : rk === "K" ? 0 : rk === "J" || rk === "Q" ? 10 : +rk;
// One player's cards, best total first: a pair scores 0, three of a kind −10, four −30, any other card its value.
// A joker counts as whatever card gives the lowest total, so every choice is tried.
function golfHand(ranks){
  const jokers = ranks.filter(r => r === "Joker").length, plain = GOLF_RANKS.slice(0, 13);
  let best = null;
  const score = cards => {
    const n = {}; cards.forEach(r => { n[r] = (n[r] || 0) + 1; });
    let total = 0; const sets = [];
    Object.entries(n).forEach(([r, k]) => { if (k === 1) total += golfVal(r); else { total += k === 2 ? 0 : k === 3 ? -10 : -30; sets.push({ r, k }); } });
    return { total, sets, as: cards.slice(cards.length - jokers) };
  };
  const pick = (from, as) => {
    if (as.length === jokers){ const s = score(ranks.filter(r => r !== "Joker").concat(as)); if (!best || s.total < best.total) best = s; return; }
    for (let i = from; i < plain.length; i++) pick(i, as.concat(plain[i]));
  };
  pick(0, []);
  return best;
}
const AI = {
  game: "Card Golf",
  situation: () => state.phase === "play" && state.holes.length ? `The game in the app right now: ${state.holes.length} of 9 holes played. Totals: ${state.players.map((p, i) => `${p} ${state.holes.reduce((a, h) => a + h[i], 0)}`).join(", ")}.` : "",
  examples: ["What do two 9s and a joker score?", "What's a pair of Queens worth?", "When does the hole end?", "Can a joker count as a King?"],
  count: {
    grid: {
      label: "📷 Count cards",
      title: i => `${state.players[i]}'s cards`,
      task: i => `This photo shows ${state.players[i]}'s Card Golf cards at the end of a hole: 4 playing cards, usually in one row. List every card in order, left to right (or top to bottom), with its rank. Use "Joker" for jokers and don't say what a joker stands for. If a card is face down, set "face_down" true and "rank" "A". Leave out the draw pile, the discard pile and other players' cards.
"found": false if the photo shows no playing cards. "note": anything you weren't sure about, in one short sentence, or "".`,
      schema: { type: "object", additionalProperties: false, required: ["found", "note", "cards"], properties: { found: { type: "boolean" }, note: { type: "string" },
        cards: { type: "array", items: { type: "object", additionalProperties: false, required: ["rank", "face_down"], properties: { rank: { type: "string", enum: GOLF_RANKS }, face_down: { type: "boolean" } } } } } },
      compute(r){
        const all = (Array.isArray(r.cards) ? r.cards : []).filter(c => c && GOLF_RANKS.includes(c.rank)).map(c => ({ rk: c.rank, down: !!c.face_down }));
        const extra = Math.max(0, all.length - 4), cards = all.slice(0, 4), up = cards.filter(c => !c.down).map(c => c.rk), down = cards.length - up.length;
        const best = golfHand(up);
        // which cards are in a set, and what each joker stands for, so the picture explains the total
        const as = best.as.slice();
        cards.forEach(c => { if (c.down) return; c.as = c.rk === "Joker" ? as.shift() : c.rk; c.set = best.sets.some(s => s.r === c.as); });
        const warn = extra ? `That photo shows ${all.length} cards, not 4. Only the first 4 are counted, so check them or use a closer photo.`
          : down ? `${down === 1 ? "1 card is" : down + " cards are"} still face down and not counted. Turn ${down === 1 ? "it" : "them"} over and use a new photo.`
          : cards.length < 4 ? `Only ${cards.length} of 4 cards could be read. Use a new photo, or type the total yourself.` : "";
        return { cards, up, sets: best.sets, total: best.total, jokers: up.filter(r => r === "Joker").length, note: String(r.note || "").trim().slice(0, 200), warn };
      },
      view: o => `<div class="cai-grid" style="grid-template-columns:repeat(${Math.max(1, o.cards.length)},52px)" role="img" aria-label="The cards as read from the photo: ${o.cards.map(c => c.down ? "face down" : c.rk).join(", ")}">${o.cards.map(c =>
          `<span class="${c.down ? "q" : ""}"${c.set ? ` style="box-shadow:inset 0 0 0 2px currentColor"` : ""}>${c.down ? "?" : c.rk === "Joker" ? `🃏<small>=${c.as}</small>` : c.rk}</span>`).join("")}</div>
        ${o.sets.map(s => `<p class="cai-hint">${s.k === 2 ? "Pair" : s.k === 3 ? "Three" : "Four"} of ${s.r}s: ${s.k === 2 ? "0" : s.k === 3 ? "−10" : "−30"}.</p>`).join("")}
        ${o.jokers ? `<p class="cai-hint">${o.jokers === 1 ? "The joker counts" : "Jokers count"} as whatever gives the lowest total.</p>` : ""}
        <dl class="cai-sum"><dt>Cards counted</dt><dd>${o.up.length}</dd><dt>Hole total</dt><dd class="cai-big">${minus(o.total)}</dd></dl>
        ${o.note ? `<p class="cai-hint">ℹ️ ${esc(o.note)}</p>` : ""}`,
      useLabel: (o, i) => `Use ${minus(o.total)} for ${state.players[i]}`,
      apply(i, o){ if (!entry || entry.raw[i] == null) return; entry.raw[i] = String(o.total); entry.error = ""; render(); }
    }
  }
};
