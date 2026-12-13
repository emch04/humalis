/**
 * Notices de licences tierces de l'optimisation (HiGHS MIT et OR-Tools Apache 2.0), sans aucune
 * dépendance Node (`node:*`), afin que le compilateur embarqué dans le navigateur (`dist/navigateur.js`)
 * puisse les importer sans tirer `node:fs` ni `node:child_process`.
 */

export const VERSION_HIGHS_LICENCE = '1.16.1';
export const VERSION_HIGHS_NPM_LICENCE = '1.16.0';
export const VERSION_ORTOOLS_WASM_LICENCE = '2.2.1';

/** Notice de licence tierce pour les projets qui lient HiGHS (variante MIT). */
export function licencesTiercesHighsPur(cible: 'node' | 'c' | 'web' | 'serveur' | 'mobile' | 'windows'): string {
  const paquet = cible === 'c' || cible === 'mobile' || cible === 'windows'
    ? `HiGHS ${VERSION_HIGHS_LICENCE} (https://github.com/ERGO-Code/HiGHS, variante MIT sans HiPO)`
    : `highs ${VERSION_HIGHS_NPM_LICENCE} (WebAssembly, https://www.npmjs.com/package/highs, basé sur HiGHS)`;
  return `# Licences tierces (optimisation)

Ce projet emploie ${paquet}, distribué sous licence MIT.

\`\`\`
MIT License

Copyright (c) 2026 HiGHS

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
\`\`\`
`;
}

export function licencesTiercesOrToolsWasmPur(): string {
  return `## OR-Tools WebAssembly (option locale)

Ce site héberge localement \`or-tools-wasm\` ${VERSION_ORTOOLS_WASM_LICENCE} (portage WebAssembly de Google OR-Tools 9.15), distribué sous licence Apache 2.0 (https://www.apache.org/licenses/LICENSE-2.0).
`;
}
