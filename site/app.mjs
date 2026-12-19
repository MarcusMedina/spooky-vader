import { classify, tempBand, windClass, sunTimes } from "./classify.mjs";
import { pickScene } from "./scene.mjs";
import { moonSvg, moonPhase, PHASES_EN } from "./moon.mjs";
import { cloudsSvg } from "./clouds.mjs";
import { attachScare } from "./scare.mjs";
import { placeLabel } from "./places.mjs";
import { fetchForecast, upcoming, classifyEntry } from "./smhi.mjs";

const [rules, textsSv, textsEn] = await Promise.all(["rules.json", "texts.sv.json", "texts.en.json"].map((f) => fetch(f).then((r) => r.json())));
// Language: English by default, Swedish on request (?lang=sv or the button; the choice is remembered).
const TEXTS = { sv: textsSv, en: textsEn };
let lang = "en";
try { const q = new URLSearchParams(location.search).get("lang"), sv = localStorage.getItem("vadertroll-lang"); lang = q === "sv" || q === "en" ? q : sv === "sv" || sv === "en" ? sv : "en"; } catch {}
let texts = TEXTS[lang];
const UI = {
  en: { place: "Place", myLoc: "My location", install: "Install", frame: "The scene. Click a little man and he runs off, then gets beamed back after 15 seconds.", hours: "Coming hours", next: "Next 24 hours", pick: "Pick a time", manual: "Try your own weather", temperature: "Temperature", windLbl: "Wind", precipLbl: "Precipitation", skyLbl: "Sky", dayLbl: "Time of day", coffee: "☕ Buy me a coffee",
    doc: "Spooky Weather · Two little grey men dress for the Swedish weather", locale: "en-GB", loading: "Loading the weather…", none: "No weather data", now: "Now",
    pl: { temp: "Temp", wind: "Wind", precip: "Precipitation", sky: "Sky", sun: "Sun", clothes: "Clothes" },
    sunUp: "Midnight sun", sunDown: "The sun does not rise", rise: "sunrise", set: "sunset",
    away: "A little grey man ran off! The UFO will fetch him in a little while.",
    fetching: "Fetching the forecast from SMHI…", failed: "Could not fetch the forecast from SMHI right now. You can still try your own weather below.",
    noGeo: "Your browser has no location service.", asking: "Asking for your location…", denied: "No location access. Pick a city from the list.", here: "Your location", nearWord: "Near",
    moon: (w) => PHASES_EN[moonPhase(w).index],
    L: { temp: { freezing: "Freezing", cold: "Cold", cool: "Cool", mild: "Mild", warm: "Warm", hot: "Hot" }, wind: { calm: "Calm", breezy: "Breezy", windy: "Windy", storm: "Storm" },
      precip: { none: "Dry", rain: "Rain", snow: "Snow", sleet: "Sleet", thunder: "Thunder" }, sky: { sunny: "Sunny", partly: "Partly cloudy", cloudy: "Cloudy", fog: "Fog" }, day: { day: "Day", night: "Night" } },
    other: "Svenska", otherLang: "sv" },
  sv: { place: "Plats", myLoc: "Min plats", install: "Installera", frame: "Scenen. Klicka på en gubbe så springer den iväg och beamas tillbaka efter 15 sekunder.", hours: "Kommande timmar", next: "Kommande dygnet", pick: "Välj tid", manual: "Testa eget väder", temperature: "Temperatur", windLbl: "Vind", precipLbl: "Nederbörd", skyLbl: "Himmel", dayLbl: "Tid på dygnet", coffee: "☕ Bjud på en kaffe",
    doc: "Spooky väder · Två små grå gubbar klär sig efter vädret", locale: "sv-SE", loading: "Laddar vädret…", none: "Vädret saknas", now: "Nu",
    pl: { temp: "Temp", wind: "Vind", precip: "Nederbörd", sky: "Himmel", sun: "Sol", clothes: "Kläder" },
    sunUp: "Midnattssol", sunDown: "Solen når inte upp", rise: "upp", set: "ner",
    away: "En gubbe sprang iväg! UFO:n hämtar den om en liten stund.",
    fetching: "Hämtar prognos från SMHI…", failed: "Kunde inte hämta prognosen från SMHI just nu. Du kan fortfarande testa eget väder nedan.",
    noGeo: "Din webbläsare saknar platstjänst.", asking: "Frågar efter din plats…", denied: "Ingen platsåtkomst. Välj en stad i listan.", here: "Din plats", nearWord: "Nära",
    moon: (w) => moonPhase(w).name,
    L: { temp: { freezing: "Stark kyla", cold: "Kallt", cool: "Svalt", mild: "Milt", warm: "Varmt", hot: "Hett" }, wind: { calm: "Vindstilla", breezy: "Lite vind", windy: "Blåsigt", storm: "Storm" },
      precip: { none: "Uppehåll", rain: "Regn", snow: "Snö", sleet: "Snöblandat", thunder: "Åska" }, sky: { sunny: "Sol", partly: "Halvklart", cloudy: "Mulet", fog: "Dimma" }, day: { day: "Dag", night: "Natt" } },
    other: "English", otherLang: "en" },
};
let L = UI[lang].L;
const $ = (id) => document.getElementById(id);

const CITIES = [
  ["Kungsbacka", 57.4872, 12.076], ["Göteborg", 57.7089, 11.9746], ["Stockholm", 59.3293, 18.0686], ["Malmö", 55.605, 13.0038],
  ["Uppsala", 59.8586, 17.6389], ["Västerås", 59.6099, 16.5448], ["Örebro", 59.2753, 15.2134], ["Linköping", 58.4109, 15.6216],
  ["Helsingborg", 56.0465, 12.6945], ["Halmstad", 56.6745, 12.8578], ["Jönköping", 57.7826, 14.1618], ["Växjö", 56.8777, 14.8091],
  ["Kalmar", 56.6634, 16.3568], ["Visby", 57.6348, 18.2948], ["Karlstad", 59.3793, 13.5036], ["Sundsvall", 62.3908, 17.3069],
  ["Östersund", 63.1792, 14.6357], ["Umeå", 63.8258, 20.263], ["Luleå", 65.5848, 22.1547], ["Kiruna", 67.8558, 20.2253],
];
const hhmm = (iso) => new Date(iso).toLocaleTimeString(UI[lang].locale, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" });
// ?datum=2026-12-31T23:45:00+01:00 forces the date (testing xmas hats / fireworks)
const forced = new URLSearchParams(location.search).get("datum");
const clock = () => (forced && !isNaN(new Date(forced)) ? new Date(forced) : new Date());
const fmtT = (t) => `${Math.round(t)}°`;

const sunText = (when) => {
  const s = sunTimes(when, place.lat, place.lon);
  return s.kind === "always-up" ? UI[lang].sunUp : s.kind === "always-down" ? UI[lang].sunDown
    : `${UI[lang].rise} ${hhmm(s.sunrise)} · ${UI[lang].set} ${hhmm(s.sunset)}`;
};

function show(c, extra = {}) {
  const p = pickScene(c, rules, extra.when ?? clock()), tx = texts.activities[p.activity];
  scare.reset(); // new scene: figures are home again
  const layers = { sceneBg: "bg", sceneGnd: "gnd", sceneF: "f", sceneM: "m", scene: "top" };
  for (const [id, ext] of Object.entries(layers)) {
    const el = $(id); el.classList.add("swap");
    el.onload = () => el.classList.remove("swap");
    el.src = `scenes/${p.scene}.${ext}.svg`;
  }
  const img = $("scene");
  $("clouds").innerHTML = p.activity === "hide-thunder" ? "" : cloudsSvg(c.sky, c.daylight); // thunder scenes bring their own storm clouds
  img.alt = `${tx.label}, ${texts.outfits[p.outfit].toLowerCase()}`;
  const when = extra.when ?? clock(), moon = $("moon"), frame = $("frame");
  frame.dataset.daylight = c.daylight; // sky colour follows the sun at the chosen place
  frame.toggleAttribute("data-overcast", c.sky === "cloudy" || c.sky === "fog" || c.precip !== "none");
  moon.hidden = c.daylight === "day" || ["sunbathe", "fireworks"].includes(p.activity); // sun / fireworks own that part of the sky
  if (!moon.hidden) { moon.innerHTML = moonSvg(when); moon.title = UI[lang].moon(when); }
  $("act").textContent = tx.label;
  $("line").textContent = tx.line + (p.season === "xmas" ? " " + texts.seasons.xmas : "");
  $("pills").innerHTML = [[UI[lang].pl.temp, L.temp[c.tempBand] + (extra.t !== undefined ? ` ${fmtT(extra.t)}` : "")], [UI[lang].pl.wind, L.wind[c.wind]],
    [UI[lang].pl.precip, L.precip[c.precip]], [UI[lang].pl.sky, L.sky[c.sky]], [UI[lang].pl.sun, sunText(when)], [UI[lang].pl.clothes, texts.outfits[p.outfit]]]
    .map(([a, b]) => `<span class="pill">${a}: <b>${b}</b></span>`).join("");
  lastPick = p;
  return p;
}

const scare = attachScare($("frame"), {
  onAway: () => ($("line").textContent = UI[lang].away),
  onBack: () => { const p = lastPick; if (p) $("line").textContent = texts.activities[p.activity].line + (p.season === "xmas" ? " " + texts.seasons.xmas : ""); },
});
let lastPick = null;

// ---- forecast ------------------------------------------------------------
let lastEntries = null;
let place = { name: "Kungsbacka", lat: 57.4872, lon: 12.076 }, forecast = null, picked = 0;
const setStatus = (s) => ($("status").textContent = s);

function renderTimeline(entries) {
  const el = $("timeline"); el.innerHTML = "";
  entries.forEach((e, i) => {
    const r = classifyEntry(e, place.lat, place.lon), p = pickScene(r.class, rules, forced ? clock() : new Date(e.time));
    const b = document.createElement("button"); b.type = "button"; b.className = "slot";
    b.setAttribute("aria-pressed", i === picked);
    b.innerHTML = `<span class="tm">${i === 0 ? UI[lang].now : hhmm(e.time)}</span><span class="tp">${r.params.t === undefined ? "–" : fmtT(r.params.t)}</span><span class="ac">${texts.activities[p.activity].label}</span>`;
    b.onclick = () => { picked = i; renderTimeline(entries); show(r.class, { t: r.params.t, when: forced ? clock() : new Date(e.time) }); };
    el.appendChild(b);
  });
}
async function load() {
  setStatus(UI[lang].fetching);
  try {
    forecast = await fetchForecast(place.lat, place.lon);
    const now = new Date(), all = upcoming(forecast, now, 30);
    const entries = all.filter((e, i) => i === 0 || (new Date(e.time) - new Date(all[0].time)) % (3 * 36e5) === 0).slice(0, 10);
    picked = 0; lastEntries = entries; renderTimeline(entries);
    const r = classifyEntry(entries[0], place.lat, place.lon);
    show(r.class, { t: r.params.t, when: forced ? clock() : new Date(entries[0].time) }); setStatus("");
  } catch (err) {
    console.error(err);
    setStatus(UI[lang].failed);
    $("act").textContent = UI[lang].none; $("line").textContent = ""; $("manual").open = true; manualRender();
  }
}

// ---- place ---------------------------------------------------------------
const sel = $("city");
CITIES.forEach(([n], i) => sel.add(new Option(n, i)));
try { const s = localStorage.getItem("vadertroll-city"); if (s && CITIES[+s]) sel.value = s; } catch {}
const geoOpt = () => sel.querySelector('option[value="geo"]');
const useCity = () => { if (sel.value === "geo") return; geoOpt()?.remove(); // a city was picked: drop "Din plats"
  const [name, lat, lon] = CITIES[+sel.value]; place = { name, lat, lon };
  try { localStorage.setItem("vadertroll-city", sel.value); } catch {} load(); };
sel.onchange = useCity;
$("geo").onclick = () => {
  if (!navigator.geolocation) return setStatus(UI[lang].noGeo);
  setStatus(UI[lang].asking);
  navigator.geolocation.getCurrentPosition(
    async (p) => {
      const { latitude: lat, longitude: lon } = p.coords;
      let name = UI[lang].here;
      try { name = placeLabel(await fetch("places.json").then((r) => r.json()), lat, lon, { nearWord: UI[lang].nearWord, here: UI[lang].here }); } catch {} // bundled list: the position never leaves the browser except to SMHI
      place = { name, lat, lon };
      (geoOpt() ?? sel.add(new Option(name, "geo"), 0)); geoOpt().textContent = name; sel.value = "geo"; load(); }, // not saved: the position stays in memory only
    () => setStatus(UI[lang].denied), { timeout: 8000, maximumAge: 600000 });
};

// ---- manual weather ------------------------------------------------------
const S = { t: 0, w: 1, precip: "none", sky: "partly", day: "day" };
function seg(id, key, opts) { const el = $(id); el.innerHTML = "";
  for (const k of Object.keys(opts)) { const b = document.createElement("button"); b.type = "button"; b.textContent = opts[k];
    b.setAttribute("aria-pressed", S[key] === k); b.onclick = () => { S[key] = k; manualRender(); }; el.appendChild(b); } }
function manualRender() {
  $("t").value = S.t; $("w").value = S.w; $("tOut").textContent = `${S.t} °C`; $("wOut").textContent = `${S.w} m/s`;
  seg("precip", "precip", L.precip); seg("sky", "sky", L.sky); seg("day", "day", L.day);
  show({ tempBand: tempBand(S.t), precip: S.precip, wind: windClass(S.w), sky: S.sky, daylight: S.day }, { t: S.t });
}
$("t").oninput = (e) => { S.t = +e.target.value; manualRender(); };
$("w").oninput = (e) => { S.w = +e.target.value; manualRender(); };
$("manual").addEventListener("toggle", () => { if ($("manual").open) manualRender(); else if (forecast) load(); });

function applyLang() {
  const u = UI[lang]; texts = TEXTS[lang]; L = u.L;
  document.documentElement.lang = lang; document.title = u.doc;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = u[el.dataset.i18n] ?? el.textContent; });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", u[el.dataset.i18nAria]));
  document.querySelectorAll("[data-lang]").forEach((el) => { el.hidden = el.dataset.lang !== lang; });
  const b = $("lang"); b.textContent = u.other; b.lang = u.otherLang;
  if ($("manual").open) manualRender();
  else if (lastEntries) { renderTimeline(lastEntries); const r = classifyEntry(lastEntries[picked], place.lat, place.lon); show(r.class, { t: r.params.t, when: forced ? clock() : new Date(lastEntries[picked].time) }); }
  else $("act").textContent = u.loading;
}
$("lang").onclick = () => { lang = UI[lang].otherLang; try { localStorage.setItem("vadertroll-lang", lang); } catch {} applyLang(); };
applyLang();
useCity();

// ---- install (PWA) -------------------------------------------------------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((e) => console.warn("sw", e));
let installEvt = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; $("install").hidden = false; });
addEventListener("appinstalled", () => { installEvt = null; $("install").hidden = true; });
$("install").onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; $("install").hidden = true; };
