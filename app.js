// Saksi Pasar (Market Witness) — a Solana token research agent.
// The agent runs visible investigation steps over public data and writes a
// structured brief where every claim carries its data source, plus an explicit
// "not verified" section. Data: CoinGecko API (search + coins/solana/contract)
// + GeckoTerminal (CoinGecko's onchain product) + Solana RPC read-only.
// No wallet, no signing, no API key in the browser. If live sources fail we
// show a clearly-labeled sample brief, never fake-live data.

const CG = "https://api.coingecko.com/api/v3";
const GT = "https://api.geckoterminal.com/api/v2";
const RPCS = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];
const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const T = {
  id: {
    tagline: "Agen riset token Solana. Sebut nama, simbol, atau alamat mint — agen menyelidiki langkah demi langkah dan menulis brief yang setiap klaimnya ditempel sumber, termasuk hal yang belum bisa diverifikasi.",
    qLabel: "Token apa yang mau diselidiki?", run: "Selidiki", tryLabel: "Contoh:",
    hint: "Tanpa connect wallet, tanpa tanda tangan, tanpa dana. Agen hanya membaca data publik CoinGecko, GeckoTerminal, dan Solana RPC.",
    traceTitle: "Jejak penyelidikan agen",
    steps: ["Mengidentifikasi token", "Harga, market cap & volume", "Likuiditas & umur pool (onchain)",
      "Mint/freeze authority & holder (Solana RPC)", "Menyusun brief"],
    brief: ["Ringkasan", "Sinyal positif", "Red flag", "Belum terverifikasi"],
    conf: "Skor keyakinan data", confNote: "Mengukur kelengkapan & kesepakatan sumber data — bukan peluang harga naik.",
    copy: "Salin brief", copied: "Tersalin ✓", live: "data live", sample: "contoh data (API limit)",
    notFound: "Agen tidak menemukan token itu di CoinGecko/GeckoTerminal/Solana. Coba alamat mint lengkapnya.",
    how: "Cara agen bekerja",
    howList: [
      "Identifikasi: nama/simbol dicocokkan ke CoinGecko, lalu alamat mint Solana-nya diambil; alamat mint langsung dipakai apa adanya.",
      "Pasar: harga, market cap, volume 24 jam, dan perubahan harga dari CoinGecko API.",
      "Onchain: likuiditas pool terbesar, umur pool, dan arus beli/jual 24 jam dari GeckoTerminal, produk onchain CoinGecko.",
      "Kontrak: mint/freeze authority, suplai, dan konsentrasi 10 holder terbesar dibaca langsung dari Solana RPC (read-only).",
      "Sintesis: klaim dipisah jadi ringkasan, sinyal positif, red flag, dan hal yang belum terverifikasi — yang tidak terbaca tidak ditebak.",
    ],
    warn: "Brief ini alat bantu riset, bukan saran keuangan. Skor keyakinan menilai datanya, bukan tokennya. Selalu verifikasi sendiri sebelum mengambil keputusan.",
    none: "Tidak ada yang menonjol dari data yang terbaca.",
    unknownAlways: [
      "Identitas & rekam jejak tim di balik token tidak diperiksa agen ini.",
      "Apakah likuiditas dikunci/dibakar tidak terbaca dari sumber yang dipakai.",
      "Aktivitas media sosial dan kepemilikan wallet yang saling terkait (cluster) tidak dianalisis.",
    ],
  },
  en: {
    tagline: "A Solana token research agent. Give it a name, symbol, or mint address — it investigates step by step and writes a brief where every claim carries its source, including what it could not verify.",
    qLabel: "Which token should the agent investigate?", run: "Investigate", tryLabel: "Try:",
    hint: "No wallet connection, no signing, no funds. The agent only reads public CoinGecko, GeckoTerminal, and Solana RPC data.",
    traceTitle: "Agent investigation trace",
    steps: ["Identifying the token", "Price, market cap & volume", "Pool liquidity & age (onchain)",
      "Mint/freeze authority & holders (Solana RPC)", "Writing the brief"],
    brief: ["Summary", "Positive signals", "Red flags", "Not verified"],
    conf: "Data confidence score", confNote: "Measures how complete and consistent the data sources are — not the chance the price goes up.",
    copy: "Copy brief", copied: "Copied ✓", live: "live data", sample: "sample data (API limited)",
    notFound: "The agent could not find that token on CoinGecko/GeckoTerminal/Solana. Try the full mint address.",
    how: "How the agent works",
    howList: [
      "Identify: a name/symbol is matched on CoinGecko and its Solana mint resolved; a mint address is used as-is.",
      "Market: price, market cap, 24h volume, and price change from the CoinGecko API.",
      "Onchain: top-pool liquidity, pool age, and 24h buy/sell flow from GeckoTerminal, CoinGecko's onchain product.",
      "Contract: mint/freeze authority, supply, and top-10 holder concentration read directly from Solana RPC (read-only).",
      "Synthesis: claims are split into summary, positives, red flags, and not-verified — unreadable data is never guessed.",
    ],
    warn: "This brief is a research aid, not financial advice. The confidence score rates the data, not the token. Always verify yourself before deciding.",
    none: "Nothing notable in the data that could be read.",
    unknownAlways: [
      "The identity and track record of the team behind the token are not checked by this agent.",
      "Whether liquidity is locked or burned is not readable from the sources used.",
      "Social activity and linked-wallet clusters are not analyzed.",
    ],
  },
};
let lang = "id";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmt$ = n => n == null || isNaN(n) ? "—" :
  n >= 1e9 ? "$" + (n/1e9).toFixed(2) + "B" : n >= 1e6 ? "$" + (n/1e6).toFixed(2) + "M" :
  n >= 1e3 ? "$" + (n/1e3).toFixed(1) + "K" : "$" + Number(n).toFixed(2);
const fmtPrice = n => n == null || isNaN(n) ? "—" : "$" + Number(n).toLocaleString(undefined, {maximumSignificantDigits: 4});
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJSON(url) {
  const r = await fetch(url, {headers: {"Accept": "application/json"}});
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.json();
}
async function rpc(method, params) {
  let lastErr;
  for (const base of RPCS) {
    try {
      const r = await fetch(base, {method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({jsonrpc: "2.0", id: 1, method, params})});
      const j = await r.json();
      if (j.result !== undefined) return j.result;
      lastErr = new Error(j.error?.message || "RPC error");
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// Labeled sample, used ONLY when every live source fails (demo / rate limit).
const SAMPLE = {sample: true, addr: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  name: "Bonk (sample)", symbol: "BONK", image: null, rank: 157, price: 0.0000019,
  mcap: 167000000, vol24: 247000, change24: -2.4, totalReserve: 1298101,
  topPool: {name: "Bonk / SOL", reserve: 183682, createdAt: "2026-05-01T00:00:04Z", buys24: 2986, sells24: 4078},
  mintAuthority: null, freezeAuthority: null, top10Pct: 18.2, sources: {cg: true, gt: true, rpc: true}};

function setStep(i, state, detail) {
  const li = $("trace").children[i];
  if (!li) return;
  li.className = state;
  li.innerHTML = esc(T[lang].steps[i]) + (detail ? `<span class="detail">${esc(detail)}</span>` : "");
}
function resetTrace() {
  $("trace").innerHTML = T[lang].steps.map(s => `<li>${esc(s)}</li>`).join("");
}

// Step 1: resolve name/symbol to a Solana mint via CoinGecko search + coin detail.
async function identify(q) {
  if (MINT_RE.test(q)) return {addr: q, via: "mint"};
  const s = await getJSON(`${CG}/search?query=${encodeURIComponent(q)}`);
  const coins = (s.coins || []).slice(0, 5);
  for (const c of coins) {
    try {
      const d = await getJSON(`${CG}/coins/${c.id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`);
      const addr = d.platforms?.solana;
      if (addr && MINT_RE.test(addr)) return {addr, via: c.name + " (" + c.symbol + ")"};
    } catch (e) { /* try next candidate */ }
  }
  return null;
}

async function investigate(q) {
  const t = T[lang], L = lang === "id";
  $("work").classList.remove("hidden");
  $("brief").classList.add("hidden");
  resetTrace(); $("status").textContent = ""; $("status").className = "status";
  $("run").disabled = true;
  const d = {sample: false, sources: {}};
  try {
    setStep(0, "doing");
    const idn = await identify(q).catch(() => null);
    if (!idn) { setStep(0, "fail"); $("status").textContent = t.notFound; $("status").classList.add("err"); return; }
    d.addr = idn.addr;
    setStep(0, "done", idn.via + " → " + d.addr.slice(0, 6) + "…" + d.addr.slice(-4));

    setStep(1, "doing");
    const [cgR, gtR, poolsR, mintR, largestR] = await Promise.allSettled([
      getJSON(`${CG}/coins/solana/contract/${d.addr}`),
      getJSON(`${GT}/networks/solana/tokens/${d.addr}`),
      getJSON(`${GT}/networks/solana/tokens/${d.addr}/pools?page=1`),
      rpc("getAccountInfo", [d.addr, {encoding: "jsonParsed"}]),
      rpc("getTokenLargestAccounts", [d.addr]),
    ]);
    const cg = cgR.status === "fulfilled" ? cgR.value : null;
    const gt = gtR.status === "fulfilled" ? gtR.value?.data?.attributes : null;
    const pools = poolsR.status === "fulfilled" ? (poolsR.value?.data || []) : [];
    const mint = mintR.status === "fulfilled" ? mintR.value?.value?.data?.parsed?.info : null;
    d.sources = {cg: !!cg, gt: !!gt, rpc: !!mint};
    if (!cg && !gt && !mint) { setStep(1, "fail"); render(SAMPLE); return; }

    d.name = cg?.name || gt?.name || "Unknown token";
    d.symbol = (cg?.symbol || gt?.symbol || "?").toUpperCase();
    d.image = cg?.image?.small || gt?.image_url || null;
    d.rank = cg?.market_cap_rank ?? null;
    d.price = cg?.market_data?.current_price?.usd ?? (gt?.price_usd ? Number(gt.price_usd) : null);
    d.mcap = cg?.market_data?.market_cap?.usd ?? (gt?.market_cap_usd ? Number(gt.market_cap_usd) : null);
    d.vol24 = cg?.market_data?.total_volume?.usd ?? (gt?.volume_usd?.h24 ? Number(gt.volume_usd.h24) : null);
    d.change24 = cg?.market_data?.price_change_percentage_24h ?? null;
    d.totalReserve = gt?.total_reserve_in_usd ? Number(gt.total_reserve_in_usd) : null;
    setStep(1, cg || gt ? "done" : "fail",
      `${d.name} (${d.symbol}) · ${fmtPrice(d.price)} · mcap ${fmt$(d.mcap)}`);
    await sleep(250);

    setStep(2, "doing");
    const top = pools.map(p => p.attributes).filter(Boolean)
      .sort((a, b) => Number(b.reserve_in_usd || 0) - Number(a.reserve_in_usd || 0))[0];
    d.topPool = top ? {name: top.name, reserve: Number(top.reserve_in_usd || 0),
      createdAt: top.pool_created_at, buys24: top.transactions?.h24?.buys ?? null,
      sells24: top.transactions?.h24?.sells ?? null} : null;
    setStep(2, d.topPool ? "done" : "fail",
      d.topPool ? `${d.topPool.name} · ${fmt$(d.topPool.reserve)}` : (L ? "tidak ada pool terbaca" : "no pool readable"));
    await sleep(250);

    setStep(3, "doing");
    d.mintAuthority = mint ? (mint.mintAuthority ?? null) : undefined;
    d.freezeAuthority = mint ? (mint.freezeAuthority ?? null) : undefined;
    const supply = mint?.supply ? Number(mint.supply) : null;
    d.top10Pct = null;
    if (largestR.status === "fulfilled" && supply) {
      const sum = (largestR.value?.value || []).reduce((a, x) => a + Number(x.amount || 0), 0);
      if (sum > 0) d.top10Pct = 100 * sum / supply;
    }
    setStep(3, mint ? "done" : "fail",
      mint ? `mint ${d.mintAuthority ? "ON" : "revoked"} · freeze ${d.freezeAuthority ? "ON" : "revoked"}` +
        (d.top10Pct != null ? ` · top10 ${d.top10Pct.toFixed(1)}%` : "")
        : (L ? "RPC tidak terbaca" : "RPC unreadable"));
    await sleep(250);

    setStep(4, "doing"); await sleep(350); setStep(4, "done");
    render(d);
  } catch (e) {
    render(SAMPLE);
  } finally { $("run").disabled = false; }
}

// Build sourced claims. Each claim: [text, sourceTag].
function buildBrief(d) {
  const L = lang === "id";
  const summary = [], positive = [], flags = [], unknown = [...T[lang].unknownAlways.map(x => [x, L ? "di luar cakupan" : "out of scope"])];
  let checks = 0, passed = 0;
  const check = ok => { checks++; if (ok) passed++; };

  summary.push([L ? `${d.name} (${d.symbol}) diperdagangkan di ${fmtPrice(d.price)} dengan market cap ${fmt$(d.mcap)} dan volume 24 jam ${fmt$(d.vol24)}.`
    : `${d.name} (${d.symbol}) trades at ${fmtPrice(d.price)} with a ${fmt$(d.mcap)} market cap and ${fmt$(d.vol24)} of 24h volume.`, "CoinGecko"]);
  if (d.rank) summary.push([L ? `Peringkat market cap global #${d.rank} di CoinGecko.` : `Global market-cap rank #${d.rank} on CoinGecko.`, "CoinGecko"]);
  if (d.change24 != null) summary.push([L ? `Perubahan harga 24 jam ${d.change24 >= 0 ? "+" : ""}${d.change24.toFixed(1)}%.`
    : `24h price change ${d.change24 >= 0 ? "+" : ""}${d.change24.toFixed(1)}%.`, "CoinGecko"]);
  if (d.mcap && d.vol24) {
    const ratio = 100 * d.vol24 / d.mcap;
    summary.push([L ? `Volume 24 jam setara ${ratio.toFixed(1)}% dari market cap — ${ratio >= 5 ? "perdagangan aktif" : ratio >= 1 ? "perdagangan moderat" : "perdagangan sepi"}.`
      : `24h volume equals ${ratio.toFixed(1)}% of market cap — ${ratio >= 5 ? "active trading" : ratio >= 1 ? "moderate trading" : "quiet trading"}.`, "CoinGecko"]);
  }

  const liq = d.topPool?.reserve ?? d.totalReserve;
  if (liq == null) { unknown.push([L ? "Likuiditas pool tidak terbaca — kedalaman pasar belum terverifikasi." : "Pool liquidity unreadable — market depth unverified.", "GeckoTerminal"]); }
  else {
    check(liq >= 10000);
    if (liq >= 100000) positive.push([L ? `Likuiditas pool teratas ${fmt$(liq)} (${d.topPool?.name || ""}) — cukup dalam untuk keluar-masuk wajar.` : `Top-pool liquidity ${fmt$(liq)} (${d.topPool?.name || ""}) — deep enough for normal exits.`, "GeckoTerminal"]);
    else if (liq >= 10000) flags.push([L ? `Likuiditas hanya ${fmt$(liq)} — order agak besar bisa menggerakkan harga keras.` : `Liquidity is only ${fmt$(liq)} — a modest order can move the price hard.`, "GeckoTerminal"]);
    else flags.push([L ? `Likuiditas sangat tipis (${fmt$(liq)}) — risiko terjebak tidak bisa keluar.` : `Very thin liquidity (${fmt$(liq)}) — exit-trap risk.`, "GeckoTerminal"]);
  }
  const ageDays = d.topPool?.createdAt ? (Date.now() - new Date(d.topPool.createdAt)) / 864e5 : null;
  if (ageDays == null) unknown.push([L ? "Umur pool tidak terbaca." : "Pool age unreadable.", "GeckoTerminal"]);
  else {
    check(ageDays >= 7);
    if (ageDays >= 90) positive.push([L ? `Pool teratas sudah berumur ${Math.floor(ageDays)} hari — bukan token yang baru lahir.` : `Top pool is ${Math.floor(ageDays)} days old — not a newborn token.`, "GeckoTerminal"]);
    else if (ageDays < 7) flags.push([L ? `Pool berumur kurang dari seminggu — fase paling rawan rug.` : `Pool under a week old — highest rug-risk phase.`, "GeckoTerminal"]);
    else summary.push([L ? `Pool teratas berumur ${Math.floor(ageDays)} hari.` : `Top pool is ${Math.floor(ageDays)} days old.`, "GeckoTerminal"]);
  }
  const b = d.topPool?.buys24, s = d.topPool?.sells24;
  if (b != null && s != null && b + s > 0) {
    const sellPct = 100 * s / (b + s); check(sellPct <= 70);
    if (sellPct > 70) flags.push([L ? `Tekanan jual berat: ${sellPct.toFixed(0)}% transaksi 24 jam adalah penjualan (${b.toLocaleString()} beli / ${s.toLocaleString()} jual).` : `Heavy sell pressure: ${sellPct.toFixed(0)}% of 24h trades are sells (${b.toLocaleString()} buys / ${s.toLocaleString()} sells).`, "GeckoTerminal"]);
    else if (sellPct <= 55) positive.push([L ? `Arus 24 jam seimbang (${sellPct.toFixed(0)}% jual dari ${b.toLocaleString()} beli / ${s.toLocaleString()} jual).` : `Balanced 24h flow (${sellPct.toFixed(0)}% sells; ${b.toLocaleString()} buys / ${s.toLocaleString()} sells).`, "GeckoTerminal"]);
  } else unknown.push([L ? "Arus beli/jual 24 jam tidak terbaca." : "24h buy/sell flow unreadable.", "GeckoTerminal"]);

  if (d.mintAuthority === undefined && d.freezeAuthority === undefined)
    unknown.push([L ? "Mint/freeze authority tidak terbaca dari RPC — jangan anggap sudah dimatikan." : "Mint/freeze authority unreadable from RPC — do not assume revoked.", "Solana RPC"]);
  else {
    check(!d.mintAuthority && !d.freezeAuthority);
    if (!d.mintAuthority && !d.freezeAuthority)
      positive.push([L ? "Mint dan freeze authority dimatikan — pembuatnya tidak bisa mencetak token baru atau membekukan wallet." : "Mint and freeze authority revoked — creator cannot print more or freeze wallets.", "Solana RPC"]);
    else {
      if (d.mintAuthority) flags.push([L ? "Mint authority masih aktif — suplai bisa ditambah pembuatnya kapan saja." : "Mint authority still active — supply can be inflated by the creator.", "Solana RPC"]);
      if (d.freezeAuthority) flags.push([L ? "Freeze authority masih aktif — wallet pemegang bisa dibekukan." : "Freeze authority still active — holder wallets can be frozen.", "Solana RPC"]);
    }
  }
  if (d.top10Pct == null) unknown.push([L ? "Konsentrasi holder tidak terbaca (batas RPC publik)." : "Holder concentration unreadable (public RPC limits).", "Solana RPC"]);
  else {
    check(d.top10Pct <= 55);
    if (d.top10Pct <= 30) positive.push([L ? `10 wallet terbesar memegang ${d.top10Pct.toFixed(1)}% suplai — cukup tersebar.` : `Top 10 wallets hold ${d.top10Pct.toFixed(1)}% of supply — reasonably spread.`, "Solana RPC"]);
    else flags.push([L ? `10 wallet terbesar memegang ${d.top10Pct.toFixed(1)}% suplai — terkonsentrasi, satu dump bisa menjatuhkan harga.` : `Top 10 wallets hold ${d.top10Pct.toFixed(1)}% of supply — concentrated; one dump can crash the price.`, "Solana RPC"]);
  }
  // Confidence: source coverage (60%) + checks passed share (40%).
  const coverage = [d.sources?.cg, d.sources?.gt, d.sources?.rpc].filter(Boolean).length / 3;
  const conf = Math.round(100 * (0.6 * coverage + 0.4 * (checks ? passed / checks : 0)));
  return {summary, positive, flags, unknown, conf};
}

let lastData = null, lastBrief = null;
function claimList(el, claims) {
  el.innerHTML = claims.length
    ? claims.map(([text, src]) => `<li>${esc(text)}<span class="src">${esc(src)}</span></li>`).join("")
    : `<li>${esc(T[lang].none)}</li>`;
}
function render(d) {
  lastData = d;
  const brief = buildBrief(d); lastBrief = brief;
  $("token-name").textContent = `${d.name} (${d.symbol})`;
  $("token-meta").textContent = `${fmtPrice(d.price)} · mcap ${fmt$(d.mcap)} · vol 24h ${fmt$(d.vol24)}`;
  $("token-addr").textContent = d.addr;
  const img = $("token-img");
  if (d.image) { img.src = d.image; img.classList.remove("hidden"); } else img.classList.add("hidden");
  const badge = $("data-badge");
  badge.textContent = d.sample ? T[lang].sample : T[lang].live;
  badge.className = "badge" + (d.sample ? " sample" : "");
  $("conf-num").textContent = brief.conf + "/100";
  $("conf-fill").style.width = brief.conf + "%";
  claimList($("summary"), brief.summary);
  claimList($("positive"), brief.positive);
  claimList($("flags"), brief.flags);
  claimList($("unknown"), brief.unknown);
  $("brief").classList.remove("hidden");
}

function applyLang() {
  const t = T[lang];
  document.documentElement.lang = lang;
  $("tagline").textContent = t.tagline;
  $("q-label").textContent = t.qLabel;
  $("run").textContent = t.run;
  $("try-label").textContent = t.tryLabel;
  $("hint").textContent = t.hint;
  $("trace-title").textContent = t.traceTitle;
  [$("h-summary"), $("h-positive"), $("h-flags"), $("h-unknown")].forEach((el, i) => el.textContent = t.brief[i]);
  $("conf-label").textContent = t.conf;
  $("conf-note").textContent = t.confNote;
  $("copy").textContent = t.copy;
  $("how-title").textContent = t.how;
  $("how-list").innerHTML = t.howList.map(x => `<li>${esc(x)}</li>`).join("");
  $("warn").textContent = t.warn;
  $("lang").textContent = lang === "id" ? "EN" : "ID";
  if (lastData) { resetTrace(); render(lastData); }
}
$("run").onclick = () => { const q = $("q").value.trim(); if (q) investigate(q); };
$("q").addEventListener("keydown", e => { if (e.key === "Enter") $("run").click(); });
document.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => { $("q").value = b.dataset.preset; investigate(b.dataset.preset); });
$("lang").onclick = () => { lang = lang === "id" ? "en" : "id"; applyLang(); };
$("copy").onclick = () => {
  if (!lastData || !lastBrief) return;
  const t = T[lang];
  const sec = (title, claims) => `\n${title}:\n` + claims.map(([x, s]) => `• ${x} [${s}]`).join("\n");
  const text = `Saksi Pasar — ${lastData.name} (${lastData.symbol})\n${lastData.addr}\n${t.conf}: ${lastBrief.conf}/100` +
    sec(t.brief[0], lastBrief.summary) + sec(t.brief[1], lastBrief.positive) +
    sec(t.brief[2], lastBrief.flags) + sec(t.brief[3], lastBrief.unknown) +
    `\nData: CoinGecko API + GeckoTerminal + Solana RPC. ${lang === "id" ? "Bukan saran keuangan." : "Not financial advice."}`;
  navigator.clipboard.writeText(text).then(() => $("copy").textContent = t.copied);
};
applyLang();
const params = new URLSearchParams(location.search);
if (params.get("demo")) { // labeled sample for offline screenshots / API-down preview
  $("q").value = "BONK"; $("work").classList.remove("hidden"); resetTrace();
  T[lang].steps.forEach((_, i) => setStep(i, "done"));
  render(SAMPLE);
} else if (params.get("token")) { // deep link ?token=<mint-or-name>
  $("q").value = params.get("token"); investigate(params.get("token"));
}
