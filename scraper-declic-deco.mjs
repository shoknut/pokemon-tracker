/**
 * Pokopia Scraper — DLC 2 « Déclic déco » (sortie le 9 décembre 2026)
 * Source : Pokékalos, section « Pokédex du DLC 2 – Accessoires »
 * Crée/complète pokemon-declic-deco.json (même schéma que pokemon.json).
 * À relancer après la sortie du DLC pour remplir habitats et spécialités.
 * Usage : node scraper-declic-deco.mjs [--all]
 */

import { syncSection } from './pokekalos-lib.mjs';

// slug Pokékalos → n° Pokédex national + numero = n° dans le Pokédex du DLC
// (Sucroquin et Cupcanaille, annoncés au départ, ne font pas partie du DLC)
const POKEMON = {
  chenipan:    { dex: 10, numero: 1 },
  chrysacier:  { dex: 11, numero: 2 },
  papilusion:  { dex: 12, numero: 3 },
  doduo:       { dex: 84, numero: 4 },
  dodrio:      { dex: 85, numero: 5 },
  snubbull:    { dex: 209, numero: 6 },
  granbull:    { dex: 210, numero: 7 },
  skitty:      { dex: 300, numero: 8 },
  delcatty:    { dex: 301, numero: 9 },
  tortipouss:  { dex: 387, numero: 10 },
  boskara:     { dex: 388, numero: 11 },
  torterra:    { dex: 389, numero: 12 },
  cresselia:   { dex: 488, numero: 20 },
  chlorobule:  { dex: 548, numero: 13 },
  fragilady:   { dex: 549, numero: 14 },
  feunnec:     { dex: 653, numero: 15 },
  roussil:     { dex: 654, numero: 16 },
  goupelin:    { dex: 655, numero: 17 },
  cremy:       { dex: 868, numero: 18 },
  starmilly:   { dex: 869, numero: 19 }, // Charmilly passionné de mode, nouveau compagnon du DLC
};

syncSection({
  section: 'section-dlc2',
  file: 'pokemon-declic-deco.json',
  idBase: 3000,
  defaultZone: 'Toutes',
  pokemon: POKEMON,
}).catch(console.error);
