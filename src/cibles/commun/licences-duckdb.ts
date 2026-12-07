/**
 * LICENCES-TIERCES.md : les licences de ce qu'un projet produit embarque avec les tableaux de données (DuckDB, et pour
 * le web DuckDB-WASM et ses dépendances). Écrit seulement dans un projet qui les embarque.
 *
 * Relevé le 7 décembre 2026 : le fichier LICENSE de DuckDB et ceux de chaque dossier third_party du dépôt de DuckDB
 * (étiquette v1.5.4, la version de DuckDB-WASM) ; le package.json et le fichier de licence de chaque paquet npm installé.
 * Les dossiers catch et imdb (essais, données d'essai) ne sont pas dans la bibliothèque.
 */

/** Les bibliothèques que DuckDB compile en lui (dossier third_party), et leur licence. */
const TIERCES_DUCKDB: [string, string, string][] = [
  ['Brotli', 'MIT', 'Copyright (c) 2009, 2010, 2013-2016 by the Brotli Authors'],
  ['concurrentqueue', 'BSD-2-Clause (ou BSL-1.0, au choix)', 'Copyright (c) 2013-2016, Cameron Desrochers'],
  ['fast_float', 'MIT', ''],
  ['FastPFor', 'Apache-2.0', ''],
  ['fmt', 'MIT (avec l’exception facultative de fmt)', 'Copyright (c) 2012 - present, Victor Zverovich'],
  ['FSST', 'MIT', 'Copyright (c) 2018-2020, CWI, TU Munich, FSU Jena'],
  ['cpp-httplib', 'MIT', 'Copyright (c) 2017 yhirose'],
  ['HyperLogLog', 'MIT', 'Copyright (c) 2012 Art.sy, Inc.'],
  ['Jaro-Winkler', 'MIT', 'Copyright © 2022 Max Bachmann'],
  ['jemalloc', 'BSD-2-Clause', 'Copyright (C) 2002-present Jason Evans ; Copyright (C) 2007-2012 Mozilla Foundation ; Copyright (C) 2009-present Facebook, Inc.'],
  ['libpg_query', 'BSD-3-Clause', 'Copyright (c) 2015, Lukas Fittl'],
  ['LZ4', 'BSD-2-Clause', 'Copyright (c) 2011-2020, Yann Collet'],
  ['Mbed TLS', 'Apache-2.0 (ou GPL-2.0-or-later, au choix)', ''],
  ['miniz', 'MIT', 'Copyright 2013-2014 RAD Game Tools and Valve Software ; Copyright 2010-2014 Rich Geldreich and Tenacious Software LLC'],
  ['Parquet (en-têtes du format)', 'Apache-2.0', ''],
  ['PCG', 'MIT', 'Copyright (c) 2014-2017 Melissa O’Neill and PCG Project contributors'],
  ['pdqsort', 'zlib', 'Copyright (c) 2021 Orson Peters'],
  ['RE2', 'BSD-3-Clause', 'Copyright (c) 2009 The RE2 Authors'],
  ['ska_sort', 'BSL-1.0', 'Copyright Malte Skarupke 2016'],
  ['skiplist', 'MIT', 'Copyright (c) 2017-2023 Paul Ross'],
  ['Snappy', 'BSD-3-Clause', 'Copyright 2011, Google Inc.'],
  ['Snowball', 'BSD-3-Clause', 'Copyright (c) 2001, Dr Martin Porter, et ses contributeurs'],
  ['t-digest', 'Apache-2.0', ''],
  ['Apache Thrift', 'Apache-2.0', ''],
  ['utf8proc', 'MIT (données Unicode : licence Unicode)', 'Copyright © 2014-2019 Steven G. Johnson, Jiahao Chen, Tony Kelman, Jonas Fonseca et autres ; Copyright (c) 2009, 2013 Public Software Group e. V. ; données : Copyright (c) 1991-2007 Unicode, Inc.'],
  ['vergesort', 'MIT', 'Copyright (c) 2015 Morwenn'],
  ['yyjson', 'MIT', 'Copyright (c) 2020 YaoYuan'],
  ['Zstandard', 'BSD-3-Clause', 'Copyright (c) 2016-present, Facebook, Inc.'],
];

/** Ce que DuckDB-WASM ajoute dans une page web ou une application de bureau. */
const TIERCES_WASM: [string, string, string][] = [
  ['@duckdb/duckdb-wasm 1.33.1-dev57.0', 'MIT', 'DuckDB Foundation'],
  ['apache-arrow 17.0.0', 'Apache-2.0', 'The Apache Software Foundation'],
  ['flatbuffers 24.12.23', 'Apache-2.0', 'Google Inc.'],
  ['tslib 2.9.1', '0BSD', 'Microsoft Corporation'],
];

const tableau = (lignes: [string, string, string][]) =>
  ['| Bibliothèque | Licence | Droits |', '|---|---|---|', ...lignes.map(([nom, licence, droits]) => `| ${nom} | ${licence} | ${droits || '—'} |`)].join('\n');

/**
 * Le fichier LICENCES-TIERCES.md d'un projet qui embarque DuckDB : « wasm » (site, bureau), « node » (serveur, avec
 * @duckdb/node-api), « c » (programme natif lié à la bibliothèque C de DuckDB).
 */
export function licencesTiercesDuckdb(sorte: 'wasm' | 'node' | 'c'): string {
  const comment = {
    wasm: 'Ce site calcule ses tableaux de données avec DuckDB-WASM, servi par le site lui-même avec ses extensions icu, parquet et json.',
    node: 'Ce serveur calcule ses tableaux de données avec DuckDB (@duckdb/node-api, dépendance facultative), s’il s’installe.',
    c: 'Ce programme est lié à la bibliothèque C de DuckDB pour calculer ses tableaux de données.',
  }[sorte];
  return `# Licences tierces

${comment} Ces bibliothèques ont leurs propres licences, toutes libres ; leurs textes complets sont dans leurs dépôts
(DuckDB : dossier \`third_party\` de github.com/duckdb/duckdb) et dans les paquets installés (\`node_modules\`).

## DuckDB

DuckDB, sous licence MIT : Copyright 2018-2025 Stichting DuckDB Foundation.

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
> persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice
> and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS
> PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.

## Les bibliothèques compilées dans DuckDB

Relevées dans le dépôt de DuckDB (dossier third_party, version 1.5.4, celle de DuckDB-WASM ; la bibliothèque 2.0.1 du
serveur et du programme natif reprend ces mêmes bibliothèques, à vérifier à chaque nouvelle version).

${tableau(TIERCES_DUCKDB)}
${sorte === 'wasm' ? `
## DuckDB-WASM et ses dépendances

${tableau(TIERCES_WASM)}

Les extensions servies par le site sont celles de DuckDB-WASM v1.5.4 : json (yyjson, ci-dessus), parquet (Apache
Thrift, Snappy, Zstandard, LZ4, Brotli, ci-dessus), icu (la bibliothèque ICU, sous la licence Unicode).
` : ''}`;
}
