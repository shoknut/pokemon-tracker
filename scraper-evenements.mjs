/**
 * Pokopia Scraper — Pokémon d'événement
 * Source : Pokékalos, section « Pokédex d'événement »
 * Ajoute les Pokémon manquants à pokemon-events.json et remplit les habitats vides.
 * Usage : node scraper-evenements.mjs [--all]
 */

import { syncSection } from './pokekalos-lib.mjs';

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
  granivol:     { dex: 187,  evenement: EVT.hoppip },
  floravol:     { dex: 188,  evenement: EVT.hoppip },
  cotovol:      { dex: 189,  evenement: EVT.hoppip },
  tenefix:      { dex: 302,  evenement: EVT.sableye },
  jirachi:      { dex: 385,  evenement: EVT.jirachi },
  barpau:       { dex: 349,  evenement: EVT.feebas },
  milobellus:   { dex: 350,  evenement: EVT.feebas },
  pitrouille:   { dex: 710,  evenement: EVT.pumpkin },
  banshitrouye: { dex: 711,  evenement: EVT.pumpkin },
  verpom:       { dex: 840,  evenement: EVT.applin },
  pomdrapi:     { dex: 841,  evenement: EVT.applin },
  dratatin:     { dex: 842,  evenement: EVT.applin },
  pomdramour:   { dex: 1011, evenement: EVT.applin },
  pomdorochi:   { dex: 1019, evenement: EVT.applin },
  cadoizo:      { dex: 225,  evenement: EVT.delibird },
};

syncSection({
  section: 'section-evenement',
  file: 'pokemon-events.json',
  idBase: 1000,
  defaultZone: 'Toutes',
  pokemon: POKEMON,
}).catch(console.error);
