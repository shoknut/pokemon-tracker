/**
 * Pokopia Scraper — environnement préféré + préférences (« ce qu'il aime »)
 * Source : Pokékalos (fiche de chaque Pokémon)
 * Ajoute les champs "environnement" et "preferences" aux 4 fichiers JSON,
 * sans toucher aux habitats ni aux spécialités.
 * Usage : node scraper-preferences.mjs [--all]   (--all : refait aussi les fiches déjà remplies)
 */

import { writeFileSync, readFileSync } from 'fs';
import { scrapeSectionIndex, scrapeLikes, norm } from './pokekalos-lib.mjs';

const FILES = [
  { file: 'pokemon.json',               section: 'section-jeu' },
  { file: 'pokemon-events.json',        section: 'section-evenement' },
  { file: 'pokemon-fonds-bulleux.json', section: 'section-dlc1' },
  { file: 'pokemon-declic-deco.json',   section: 'section-dlc2' },
];
const ALL   = process.argv.includes('--all');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Personnages spéciaux nommés autrement chez Pokékalos (slug app → slug Pokékalos)
const ALIASES = {
  'queulorior':                   'maitre-queulorior',
  'motisma':                      'dj-motisma',
  'rongrigou-cuisiniere':         'rongragout',
  'forgelina-cheffe-de-chantier': 'cheffelina',
};

// Pokékalos écrit parfois le nom autrement (formes mâle/femelle, orthographe)
function findEntry(index, p) {
  const n = norm(p.nom);
  return index.find(e => e.slug === ALIASES[p.slug])
      || index.find(e => e.slug === p.slug)
      || index.find(e => norm(e.nom) === n)
      || index.find(e => norm(e.nom).startsWith(n + ' ('));
}

for (const { file, section } of FILES) {
  const pokemons = JSON.parse(readFileSync(file, 'utf8'));
  const index = await scrapeSectionIndex(section);
  console.log(`\n📂 ${file} : ${pokemons.length} Pokémon, ${index.length} fiches Pokékalos`);

  let fetched = 0;
  const missing = [];
  for (const p of pokemons) {
    if (p.preferences?.length && !ALL) continue;
    const entry = findEntry(index, p);
    if (!entry) { missing.push(p.nom); continue; }
    try {
      const { environnement, preferences } = await scrapeLikes(entry.href);
      if (environnement) p.environnement = environnement;
      if (preferences.length) p.preferences = preferences;
    } catch (e) {
      missing.push(`${p.nom} (${e.message})`);
    }
    // sauvegarde régulière pour ne rien perdre en cas d'interruption
    if (++fetched % 25 === 0) writeFileSync(file, JSON.stringify(pokemons, null, 2) + '\n');
    await sleep(400);
  }
  writeFileSync(file, JSON.stringify(pokemons, null, 2) + '\n');
  const withPref = pokemons.filter(p => p.preferences?.length).length;
  console.log(`✅ ${withPref}/${pokemons.length} avec préférences`);
  if (missing.length) console.log(`⚠️  introuvables sur Pokékalos : ${missing.join(', ')}`);
}
