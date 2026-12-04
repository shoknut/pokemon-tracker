/**
 * Pokopia Scraper — Pokémon d'événement
 * Source : https://www.pokekalos.fr/jeux/switch2/pokopia/ (section « Pokédex d'événement »)
 * Ajoute les Pokémon manquants à pokemon-events.json et remplit les habitats vides
 * (même schéma que pokemon.json). Les fiches déjà remplies ne sont pas modifiées,
 * sauf avec l'option --all.
 * Usage : node scraper-evenements.mjs [--all]
 */

import * as cheerio from 'cheerio';
import { writeFileSync, readFileSync } from 'fs';

const BASE    = 'https://www.pokekalos.fr/jeux/switch2/pokopia';
const PBIP    = 'https://www.pokebip.com';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };
const DELAY   = 400;
const ZONE    = 'Toutes';
const FILE    = 'pokemon-events.json';
const ALL     = process.argv.includes('--all');
const sleep   = ms => new Promise(r => setTimeout(r, ms));

// ── Événements (noms officiels FR, heure de Paris) ──
const EVT = {
  hoppip:   'Des aigrettes pour Granivol (9-24 mars 2026)',
  sableye:  'Chasse aux gemmes de Ténéfix (29 avril - 14 mai 2026)',
  jirachi:  'Vœux de Jirachi (23 juin - 8 juillet 2026)',
  feebas:   'Des écailles pour Barpau (13-28 août 2026)',
  pumpkin:  'Les surprises sucrées de Pitrouille (17 octobre - 1er novembre 2026)',
  applin:   'Des pommes pour Verpom (16 novembre - 1er décembre 2026)',
  delibird: 'Les cadeaux de Cadoizo (11 décembre 2026 - 10 janvier 2027)',
};

// slug Pokékalos → n° Pokédex national + événement
const POKEMON = {
  granivol:     { dex: 187,  evt: EVT.hoppip },
  floravol:     { dex: 188,  evt: EVT.hoppip },
  cotovol:      { dex: 189,  evt: EVT.hoppip },
  tenefix:      { dex: 302,  evt: EVT.sableye },
  jirachi:      { dex: 385,  evt: EVT.jirachi },
  barpau:       { dex: 349,  evt: EVT.feebas },
  milobellus:   { dex: 350,  evt: EVT.feebas },
  pitrouille:   { dex: 710,  evt: EVT.pumpkin },
  banshitrouye: { dex: 711,  evt: EVT.pumpkin },
  verpom:       { dex: 840,  evt: EVT.applin },
  pomdrapi:     { dex: 841,  evt: EVT.applin },
  dratatin:     { dex: 842,  evt: EVT.applin },
  pomdramour:   { dex: 1011, evt: EVT.applin },
  pomdorochi:   { dex: 1019, evt: EVT.applin },
  cadoizo:      { dex: 225,  evt: EVT.delibird },
};

async function fetchPage(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  return res.text();
}

function norm(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

// ── Icônes horaires / météo : URLs Pokébip déjà utilisées par l'app ──
const HORAIRES_MAP = {
  'matinee':    { label: 'Matin',   icon: `${PBIP}/pokedex-images/pokopia/horaires/matin.png` },
  'matin':      { label: 'Matin',   icon: `${PBIP}/pokedex-images/pokopia/horaires/matin.png` },
  'journee':    { label: 'Journée', icon: `${PBIP}/pokedex-images/pokopia/horaires/journee.png` },
  'soiree':     { label: 'Soir',    icon: `${PBIP}/pokedex-images/pokopia/horaires/soir.png` },
  'soir':       { label: 'Soir',    icon: `${PBIP}/pokedex-images/pokopia/horaires/soir.png` },
  'nuit':       { label: 'Nuit',    icon: `${PBIP}/pokedex-images/pokopia/horaires/nuit.png` },
};
const METEO_MAP = {
  'ensoleille': { label: 'Ensoleillé', icon: `${PBIP}/pokedex-images/pokopia/meteo/soleil.png` },
  'nuageux':    { label: 'Couvert',    icon: `${PBIP}/pokedex-images/pokopia/meteo/nuageux.png` },
  'couvert':    { label: 'Couvert',    icon: `${PBIP}/pokedex-images/pokopia/meteo/nuageux.png` },
  'pluvieux':   { label: 'Pluie',      icon: `${PBIP}/pokedex-images/pokopia/meteo/pluie.png` },
  'pluie':      { label: 'Pluie',      icon: `${PBIP}/pokedex-images/pokopia/meteo/pluie.png` },
  'neigeux':    { label: 'Neige',      icon: `${PBIP}/pokedex-images/pokopia/meteo/neige.png` },
  'neige':      { label: 'Neige',      icon: `${PBIP}/pokedex-images/pokopia/meteo/neige.png` },
};

// Les icônes grisées (classe iconDisabled) = condition non applicable
function extractIcons($, column, map) {
  const out = [], seen = new Set();
  $(column).find('img').each((_, img) => {
    if (($(img).attr('class') || '').includes('iconDisabled')) return;
    const title = norm($(img).attr('title') || $(img).attr('alt') || '');
    for (const [key, val] of Object.entries(map)) {
      if (title.includes(key) && !seen.has(val.icon)) { out.push(val); seen.add(val.icon); }
    }
  });
  return out;
}

const ZONES_MAP = {
  'toutes':             'Toutes',
  'ile-nuage':          'Île-Nuage',
  'ville-nouvelle':     'Ville-Nouvelle',
  'grisemer':           'Grisemer',
  'terrasec':           'Terrassec',
  'terrassec':          'Terrassec',
  'collinangle':        'Collinangle',
  'flotile-millefeux':  'Flotîles-Millefeux',
  'flotiles-millefeux': 'Flotîles-Millefeux',
  'fonds-bulleux':      'Fonds-Bulleux',
  'fonds bulleux':      'Fonds-Bulleux',
};

function parseZones(detail) {
  const m = /zone\s*:\s*(.+)$/i.exec(detail || '');
  if (!m) return ZONE;
  const zones = m[1].split(/[,/]/).map(z => ZONES_MAP[norm(z)] || z.trim()).filter(Boolean);
  return zones.length ? zones.join(', ') : ZONE;
}

function parseRarete(text) {
  const t = norm(text);
  if (t.includes('tres rare')) return { label: 'Très rare', etoiles: 3 };
  if (t.includes('rare'))      return { label: 'Rare',      etoiles: 2 };
  if (t.includes('commun'))    return { label: 'Commun',    etoiles: 1 };
  return { label: text.replace(/[★\s]+/g, ' ').trim(), etoiles: 0 };
}

// ── Étape 1 : liste du Pokédex d'événement ──
async function scrapeEventIndex() {
  const $ = cheerio.load(await fetchPage(`${BASE}/pokedex.html`));
  const list = [];
  $('#section-evenement a.pokedex-card').each((_, a) => {
    const href = ($(a).attr('href') || '').replace(/^\.\//, '');
    const slug = /^pokedex-(.+)\.html$/.exec(href)?.[1];
    if (slug) list.push({ slug, href, nom: $(a).attr('data-fr') || '', nom_en: $(a).attr('data-en') || '' });
  });
  return list;
}

// ── Étape 2 : page habitat → ressources + nom anglais ──
const habitatCache = new Map();
async function scrapeHabitat(href) {
  if (habitatCache.has(href)) return habitatCache.get(href);
  const $ = cheerio.load(await fetchPage(`${BASE}/${href}`));
  const items = [];
  $('.habitat-area-name-item').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').replace(/×/g, 'x').trim();
    if (txt) items.push(txt);
  });
  const data = {
    ressources: items.join(', '),
    nom_en: $('.pokedex-name-en').first().text().trim(),
  };
  habitatCache.set(href, data);
  await sleep(DELAY);
  return data;
}

// ── Étape 3 : page Pokémon → spécialités, horaires, météo, habitats ──
async function scrapePokemon(href) {
  const $ = cheerio.load(await fetchPage(`${BASE}/${href}`));

  const materiaux = [];
  $('.spec-name').each((_, el) => {
    const s = $(el).text().replace(/\s+/g, ' ').trim();
    if (s && !materiaux.includes(s)) materiaux.push(s);
  });

  const columns  = $('.conditions-bar-time').first().find('.condition-column');
  const horaires = extractIcons($, columns.get(0), HORAIRES_MAP);
  const meteo    = extractIcons($, columns.get(1), METEO_MAP);

  const bubbles = [];
  $('a.habitat-bubble').each((_, a) => {
    const link = $(a).attr('href') || '';
    if (!/^habitat-\d+\.html$/.test(link)) return;
    const nom = $(a).find('.habitat-area-name').first().text().replace(/\s+/g, ' ').trim();
    if (!nom) return;
    bubbles.push({
      nom, link,
      image:  $(a).find('img.habitat-mini-img').first().attr('src') || '',
      rarete: parseRarete($(a).find('.habitat-rarity').first().text()),
      detail: $(a).find('.habitat-detail').first().text().replace(/\s+/g, ' ').trim(),
    });
  });

  const habitats = [];
  for (const b of bubbles) {
    const { ressources, nom_en } = await scrapeHabitat(b.link);
    habitats.push({
      nom: b.nom, image: b.image, ressources, horaires, meteo,
      rarete: b.rarete, zones: parseZones(b.detail), _nom_en: nom_en,
    });
  }
  return { materiaux, habitats };
}

// ── MAIN ──
async function main() {
  const pokemons = JSON.parse(readFileSync(FILE, 'utf8'));
  console.log(`📂 ${pokemons.length} Pokémon dans ${FILE}`);

  const index = await scrapeEventIndex();
  console.log(`📋 ${index.length} Pokémon dans le Pokédex d'événement Pokékalos\n`);

  const habEn = new Map();
  let nextId = Math.max(1000, ...pokemons.map(p => p.id)) + 1;

  for (const entry of index) {
    let p = pokemons.find(x => x.slug === entry.slug || norm(x.nom) === norm(entry.nom));
    const meta = POKEMON[entry.slug];
    if (!p) {
      if (!meta) { console.log(`  ⚠️  ${entry.nom} : n° Pokédex inconnu, à ajouter dans POKEMON`); continue; }
      p = {
        id: nextId++,
        pokedexId: String(meta.dex),
        nom: entry.nom,
        nom_en: entry.nom_en,
        slug: entry.slug,
        image: `${PBIP}/pokedex-images/300/${meta.dex}.png?v=1.0`,
        materiaux: [],
        evenement: meta.evt,
        habitats: [],
        trouve: false,
      };
      pokemons.push(p);
      console.log(`  ➕ ${p.nom} ajouté (id ${p.id})`);
    }
    if (meta && p.evenement !== meta.evt) p.evenement = meta.evt;

    if (p.habitats?.length && !ALL) continue;
    process.stdout.write(`  🔎 ${p.nom}... `);
    try {
      const { materiaux, habitats } = await scrapePokemon(entry.href);
      if (materiaux.length) p.materiaux = materiaux;
      p.habitats = habitats.map(({ _nom_en, ...h }) => {
        if (_nom_en) habEn.set(h.nom, _nom_en);
        return h;
      });
      console.log(`✅ ${p.habitats.length} hab | ${materiaux.join(', ') || 'spécialité inconnue'}`);
    } catch (e) {
      console.log(`⚠️  ${e.message}`);
    }
    await sleep(DELAY);
  }

  writeFileSync(FILE, JSON.stringify(pokemons, null, 2) + '\n');
  const withHab = pokemons.filter(p => p.habitats?.length).length;
  console.log(`\n✅ ${withHab}/${pokemons.length} Pokémon avec habitats — ${FILE} mis à jour`);

  const lines = [...habEn.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fr'))
    .map(([fr, en]) => `    '${fr.replace(/'/g, "\\'")}': '${en.replace(/'/g, "\\'")}',`);
  if (lines.length) {
    console.log(`\n🌐 Habitats à ajouter dans translations.js :\n${lines.join('\n')}`);
  }
}

main().catch(console.error);
