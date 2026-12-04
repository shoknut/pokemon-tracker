/**
 * Pokopia Scraper — DLC 1 « Fonds bulleux »
 * Source : https://www.pokekalos.fr/jeux/switch2/pokopia/
 * Remplit le champ "habitats" de pokemon-fonds-bulleux.json (même schéma que pokemon.json)
 * Usage : node scraper-fonds-bulleux.mjs
 */

import * as cheerio from 'cheerio';
import { writeFileSync, readFileSync } from 'fs';

const BASE    = 'https://www.pokekalos.fr/jeux/switch2/pokopia';
const PBIP    = 'https://www.pokebip.com';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };
const DELAY   = 400;
const ZONE    = 'Fonds-Bulleux';
const sleep   = ms => new Promise(r => setTimeout(r, ms));

async function fetchPage(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  return res.text();
}

function norm(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

// ── Icônes horaires / météo : on garde les URLs Pokébip déjà utilisées par l'app ──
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

// Orthographe des zones utilisée par l'app (translations.js)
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

// « Zone : Terrasec » dans le détail d'un habitat, sinon la zone du DLC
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

// ── Étape 1 : slugs Pokékalos du DLC 1 depuis le Pokédex ──
async function scrapeDlcIndex() {
  const $ = cheerio.load(await fetchPage(`${BASE}/pokedex.html`));
  const section = $('#section-dlc1');
  const byName = new Map();
  section.find('a.pokedex-card').each((_, a) => {
    const fr   = $(a).attr('data-fr') || '';
    const href = $(a).attr('href') || '';
    if (fr && href) byName.set(norm(fr), href.replace(/^\.\//, ''));
  });
  return byName;
}

// ── Étape 2 : page habitat → ressources de construction + nom anglais ──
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

// ── Étape 3 : page Pokémon → horaires, météo, habitats ──
async function scrapePokemon(href) {
  const $ = cheerio.load(await fetchPage(`${BASE}/${href}`));

  const timeBar   = $('.conditions-bar-time').first();
  const columns   = timeBar.find('.condition-column');
  const horaires  = extractIcons($, columns.get(0), HORAIRES_MAP);
  const meteo     = extractIcons($, columns.get(1), METEO_MAP);

  const bubbles = [];
  $('a.habitat-bubble').each((_, a) => {
    const link = $(a).attr('href') || '';
    if (!/^habitat-\d+\.html$/.test(link)) return;
    const nom = $(a).find('.habitat-area-name').first().text().replace(/\s+/g, ' ').trim();
    if (!nom) return;
    bubbles.push({
      nom,
      link,
      image:  $(a).find('img.habitat-mini-img').first().attr('src') || '',
      rarete: parseRarete($(a).find('.habitat-rarity').first().text()),
      detail: $(a).find('.habitat-detail').first().text().replace(/\s+/g, ' ').trim(),
    });
  });

  const habitats = [];
  for (const b of bubbles) {
    const { ressources, nom_en } = await scrapeHabitat(b.link);
    if (b.detail) console.log(`    ℹ️  détail habitat « ${b.nom} » : ${b.detail}`);
    habitats.push({
      nom: b.nom,
      image: b.image,
      ressources,
      horaires,
      meteo,
      rarete: b.rarete,
      zones: parseZones(b.detail),
      _nom_en: nom_en,
    });
  }
  return habitats;
}

// ── MAIN ──
async function main() {
  const file     = 'pokemon-fonds-bulleux.json';
  const pokemons = JSON.parse(readFileSync(file, 'utf8'));
  console.log(`📂 ${pokemons.length} Pokémon dans ${file}`);

  const index = await scrapeDlcIndex();
  console.log(`📋 ${index.size} fiches Pokékalos trouvées (DLC 1)\n`);

  const habEn = new Map();

  for (let i = 0; i < pokemons.length; i++) {
    const p    = pokemons[i];
    const href = index.get(norm(p.nom)) || `pokedex-${p.slug}.html`;
    process.stdout.write(`  [${i + 1}/${pokemons.length}] ${p.nom}... `);
    try {
      const habitats = await scrapePokemon(href);
      p.habitats = habitats.map(({ _nom_en, ...h }) => {
        if (_nom_en) habEn.set(h.nom, _nom_en);
        return h;
      });
      const h0 = p.habitats[0];
      console.log(`✅ ${p.habitats.length} hab | ${h0?.horaires.length || 0} horaires | ${h0?.meteo.length || 0} météo`);
    } catch (e) {
      console.log(`⚠️  ${e.message}`);
    }
    writeFileSync(file, JSON.stringify(pokemons, null, 2) + '\n');
    await sleep(DELAY);
  }

  const withHab = pokemons.filter(p => p.habitats?.length).length;
  console.log(`\n✅ ${withHab}/${pokemons.length} Pokémon avec habitats — ${file} mis à jour`);

  // Noms anglais des habitats (pour translations.js)
  const lines = [...habEn.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fr'))
    .map(([fr, en]) => `    '${fr.replace(/'/g, "\\'")}': '${en.replace(/'/g, "\\'")}',`);
  const out = process.env.HAB_EN_OUT || 'habitats-fonds-bulleux-en.txt';
  writeFileSync(out, lines.join('\n') + '\n');
  console.log(`🌐 ${lines.length} habitats distincts → ${out}`);
}

main().catch(console.error);
