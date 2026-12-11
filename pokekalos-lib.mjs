/**
 * Pokopia — fonctions communes aux scrapers Pokékalos
 * Source : https://www.pokekalos.fr/jeux/switch2/pokopia/
 *
 * syncSection() lit une section du Pokédex Pokékalos, ajoute au fichier JSON les
 * Pokémon manquants et remplit leurs habitats/spécialités (même schéma que pokemon.json).
 * Les fiches déjà remplies ne sont pas modifiées, sauf avec l'option --all.
 */

import * as cheerio from 'cheerio';
import { writeFileSync, readFileSync } from 'fs';

const BASE    = 'https://www.pokekalos.fr/jeux/switch2/pokopia';
const PBIP    = 'https://www.pokebip.com';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };
const DELAY   = 400;
const sleep   = ms => new Promise(r => setTimeout(r, ms));

async function fetchPage(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  return res.text();
}

export function norm(s) {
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

function parseZones(detail, defaultZone) {
  const m = /zone\s*:\s*(.+)$/i.exec(detail || '');
  if (!m) return defaultZone;
  const zones = m[1].split(/[,/]/).map(z => ZONES_MAP[norm(z)] || z.trim()).filter(Boolean);
  return zones.length ? zones.join(', ') : defaultZone;
}

function parseRarete(text) {
  const t = norm(text);
  if (t.includes('tres rare')) return { label: 'Très rare', etoiles: 3 };
  if (t.includes('rare'))      return { label: 'Rare',      etoiles: 2 };
  if (t.includes('commun'))    return { label: 'Commun',    etoiles: 1 };
  return { label: text.replace(/[★\s]+/g, ' ').trim(), etoiles: 0 };
}

// ── Liste d'une section du Pokédex (#section-evenement, #section-dlc2…) ──
async function scrapeSectionIndex(section) {
  const $ = cheerio.load(await fetchPage(`${BASE}/pokedex.html`));
  const list = [];
  $(`#${section} a.pokedex-card`).each((_, a) => {
    const href = ($(a).attr('href') || '').replace(/^\.\//, '');
    const slug = /^pokedex-(.+)\.html$/.exec(href)?.[1];
    if (slug) list.push({ slug, href, nom: $(a).attr('data-fr') || '', nom_en: $(a).attr('data-en') || '' });
  });
  return list;
}

// ── Page habitat → ressources + nom anglais ──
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

// ── Environnement préféré + préférences (« ce qu'il aime ») ──
// Fautes de frappe de Pokékalos → orthographe utilisée partout ailleurs
export const LIKES_FIXES = {
  'Chose en bois':               'Choses en bois',
  'Chose en pierre':             'Choses en pierre',
  'Chose en verre':              'Choses en verre',
  'Choses amusants à regarder':  'Choses amusantes à regarder',
  'Choses avec symboles':        'Choses avec des symboles',
  "Choses pour s'entrainer":     "Choses pour s'entraîner",
  'Choses propre':               'Choses propres',
  'Constructiuons':              'Constructions',
  'Fleur épanouies':             'Fleurs épanouies',
  'Chaude':                      'Chaud',
};
// Apostrophe typographique (’) → droite ('), comme dans translations.js
const fixLike = s => { s = s.replace(/’/g, "'"); return LIKES_FIXES[s] || s; };

// Les textes « Aucun … connu à ce jour » donnent des valeurs vides.
function parseLikes($) {
  let environnement = '';
  const preferences = [];
  $('.info-card').each((_, card) => {
    const title = norm($(card).find('.purple-title').first().text());
    if (title === 'environnement') {
      const t = $(card).clone().children('.purple-title').remove().end().text().replace(/\s+/g, ' ').trim();
      if (t && !/^aucun/i.test(t)) environnement = fixLike(t);
    } else if (title === 'preferences') {
      $(card).find('li').each((_, li) => {
        const t = fixLike($(li).text().replace(/\s+/g, ' ').trim());
        if (t && !preferences.includes(t)) preferences.push(t);
      });
    }
  });
  return { environnement, preferences };
}

export async function scrapeLikes(href) {
  return parseLikes(cheerio.load(await fetchPage(`${BASE}/${href}`)));
}

export { scrapeSectionIndex };

// ── Page Pokémon → spécialités, horaires, météo, habitats, préférences ──
export async function scrapePokemon(href, defaultZone) {
  const $ = cheerio.load(await fetchPage(`${BASE}/${href}`));
  const { environnement, preferences } = parseLikes($);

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
      rarete: b.rarete, zones: parseZones(b.detail, defaultZone), _nom_en: nom_en,
    });
  }
  return { materiaux, habitats, environnement, preferences };
}

/**
 * @param {object}  opts
 * @param {string}  opts.section      id de la section Pokékalos (ex. 'section-dlc2')
 * @param {string}  opts.file         fichier JSON à compléter
 * @param {number}  opts.idBase       base des ids (1000 événements, 3000 Déclic déco…)
 * @param {string}  opts.defaultZone  zone si l'habitat n'en précise pas
 * @param {object}  opts.pokemon      slug Pokékalos → { dex, image?, ...champs en plus }
 */
export async function syncSection({ section, file, idBase, defaultZone, pokemon }) {
  const all = process.argv.includes('--all');
  let pokemons = [];
  try { pokemons = JSON.parse(readFileSync(file, 'utf8')); } catch { /* nouveau fichier */ }
  console.log(`📂 ${pokemons.length} Pokémon dans ${file}`);

  const index = await scrapeSectionIndex(section);
  console.log(`📋 ${index.length} Pokémon dans #${section} (Pokékalos)\n`);

  const habEn = new Map();
  let nextId = Math.max(idBase, ...pokemons.map(p => p.id)) + 1;

  for (const entry of index) {
    let p = pokemons.find(x => x.slug === entry.slug || norm(x.nom) === norm(entry.nom));
    const { dex, image, ...extra } = pokemon[entry.slug] || {};
    if (!p) {
      if (!dex) { console.log(`  ⚠️  ${entry.nom} : n° Pokédex inconnu, à ajouter dans la config`); continue; }
      p = {
        id: nextId++,
        pokedexId: String(dex),
        nom: entry.nom,
        nom_en: entry.nom_en,
        slug: entry.slug,
        image: image || `${PBIP}/pokedex-images/300/${dex}.png?v=1.0`,
        materiaux: [],
        ...extra,
        habitats: [],
        trouve: false,
      };
      pokemons.push(p);
      console.log(`  ➕ ${p.nom} ajouté (id ${p.id})`);
    }
    Object.assign(p, extra);

    if (p.habitats?.length && !all) continue;
    process.stdout.write(`  🔎 ${p.nom}... `);
    try {
      const { materiaux, habitats, environnement, preferences } = await scrapePokemon(entry.href, defaultZone);
      if (materiaux.length) p.materiaux = materiaux;
      if (environnement) p.environnement = environnement;
      if (preferences.length) p.preferences = preferences;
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

  writeFileSync(file, JSON.stringify(pokemons, null, 2) + '\n');
  const withHab = pokemons.filter(p => p.habitats?.length).length;
  console.log(`\n✅ ${withHab}/${pokemons.length} Pokémon avec habitats — ${file} mis à jour`);

  const lines = [...habEn.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fr'))
    .map(([fr, en]) => `    '${fr.replace(/'/g, "\\'")}': '${en.replace(/'/g, "\\'")}',`);
  if (lines.length) console.log(`\n🌐 Habitats à ajouter dans translations.js :\n${lines.join('\n')}`);
}
