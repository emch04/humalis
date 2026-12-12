import { feuillesDe, TYPES_CHAMP_ROS, type FeuilleRos, type MessageRos } from '../../parser/messages-ros.js';
import type { RosRI } from '../../ri/types.js';
import { chaineC } from '../c/noms.js';

const typeC = (adresse: string) => adresse.replace(/\//g, '__');
const paquetDe = (adresse: string) => adresse.split('/')[0]!;
const nomRos = (adresse: string) => adresse.split('/')[2]!;
const fichierC = (adresse: string) => nomRos(adresse)
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
  .replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
const sequences: Record<string, string> = { float32: 'float', float64: 'double', bool: 'boolean', int32: 'int32', uint32: 'uint32', uint8: 'uint8' };

function affecterNombre(f: FeuilleRos, v: string): string {
  const lu = `hr_nombre(${v})`;
  switch (f.type) {
    case 'bool': return `${v}.genre == H_BOOLEEN && ${v}.v.b`;
    case 'uint8': return `(uint8_t)fmin(fmax(${lu}, 0), UINT8_MAX)`;
    case 'int32': return `(int32_t)fmin(fmax(${lu}, INT32_MIN), INT32_MAX)`;
    case 'uint32': return `(uint32_t)fmin(fmax(${lu}, 0), UINT32_MAX)`;
    case 'float32': return `(float)${lu}`;
    default: return lu;
  }
}

function lireNombre(f: FeuilleRos, v: string): string {
  return f.type === 'bool' ? `h_booleen(${v})` : `h_nombre(${v})`;
}

/** Un adaptateur C par représentation Humalis d'un message, avec les vrais noms des champs ROS. */
function adaptateur(message: MessageRos, feuilles: FeuilleRos[]): string {
  const c = typeC(message.ros);
  const a = `hr_${message.nom}`;
  const reserver: string[] = [];
  const vers: string[] = [];
  const depuis: string[] = [];
  const angles = new Map<string, Map<string, number>>();

  feuilles.forEach((f, i) => {
    const champ = `message->${f.ros}`;
    const variable = `champs[${i}].variable`;
    const texte = `champs[${i}].texte`;
    if (f.conversion === 'pourcentage') {
      vers.push(`  ${champ} = (float)(hr_nombre(*${variable}) / 100.0);`);
      depuis.push(`  if (isfinite(${champ})) *${variable} = h_nombre(${champ} * 100.0);`);
      return;
    }
    if (f.conversion) {
      if (!angles.has(champ)) angles.set(champ, new Map());
      angles.get(champ)!.set(f.conversion, i);
      return;
    }
    if (f.type === 'string' && f.liste) {
      reserver.push(`  rosidl_runtime_c__String__Sequence__fini(&${champ});`,
        `  if (!rosidl_runtime_c__String__Sequence__init(&${champ}, ${f.liste})) goto echec;`,
        `  for (size_t j = 0; j < ${f.liste}; j++) {`,
        `    rosidl_runtime_c__String *texte = &${champ}.data[j];`,
        '    if (!rosidl_runtime_c__String__assignn(texte, vide, HC_TEXTE_CARTE)) goto echec;',
        '    texte->data[0] = 0;', '    texte->size = 0;', '  }', `  ${champ}.size = 0;`);
      vers.push('  {', `    const HListe *liste = (const HListe *)${variable}->v.o;`,
        '    if (liste && liste->textes_carte) {',
        '      const HTexteCarte *textes = liste->textes_carte;',
        `      size_t n = liste->nombre < ${f.liste} ? liste->nombre : ${f.liste};`,
        '      for (size_t j = 0; j < n; j++) {',
        `        rosidl_runtime_c__String *texte = &${champ}.data[j];`,
        '        size_t m = textes[j].n < HC_TEXTE_CARTE ? textes[j].n : HC_TEXTE_CARTE;',
        '        memcpy(texte->data, textes[j].octets, m);',
        '        texte->data[m] = 0;',
        '        texte->size = m;', '      }', `      ${champ}.size = n;`,
        `    } else ${champ}.size = 0;`, '  }');
      depuis.push('  {', `    HListe *liste = (HListe *)${variable}->v.o;`,
        '    if (liste && liste->textes_carte) {',
        '      HTexteCarte *textes = liste->textes_carte;',
        `      size_t n = ${champ}.data ? (${champ}.size < liste->borne ? ${champ}.size : liste->borne) : 0;`,
        '      for (size_t j = 0; j < n; j++) {',
        `        const rosidl_runtime_c__String *texte = &${champ}.data[j];`,
        '        textes[j].n = texte->data ? (texte->size < HC_TEXTE_CARTE ? texte->size : HC_TEXTE_CARTE) : 0;',
        '        if (textes[j].n) memcpy(textes[j].octets, texte->data, textes[j].n);',
        '        textes[j].octets[textes[j].n] = 0;', '      }', '      liste->nombre = n;', '    }', '  }');
    } else if (f.type === 'string') {
      reserver.push(`  if (!rosidl_runtime_c__String__assignn(&${champ}, vide, HC_TEXTE_CARTE)) goto echec;`,
        `  ${champ}.size = 0;`, `  ${champ}.data[0] = 0;`);
      vers.push(`  if (${texte}) { size_t m = ${texte}->n < HC_TEXTE_CARTE ? ${texte}->n : HC_TEXTE_CARTE; memcpy(${champ}.data, ${texte}->octets, m); ${champ}.data[m] = 0; ${champ}.size = m; }`);
      depuis.push(`  if (${texte}) {`, `    ${texte}->n = ${champ}.data ? (${champ}.size < HC_TEXTE_CARTE ? ${champ}.size : HC_TEXTE_CARTE) : 0;`,
        `    if (${texte}->n) memcpy(${texte}->octets, ${champ}.data, ${texte}->n);`, `    ${texte}->octets[${texte}->n] = 0;`, '  }');
    } else if (f.liste) {
      const sequence = `rosidl_runtime_c__${sequences[f.type]}__Sequence`;
      if (!f.fixe) reserver.push(`  ${sequence}__fini(&${champ});`,
        `  if (!${sequence}__init(&${champ}, ${f.liste})) goto echec;`, `  ${champ}.size = 0;`);
      vers.push('  {', `    const HListe *liste = (HListe *)${variable}->v.o;`,
        '    if (liste && liste->elements) {',
        `      size_t n = liste->nombre < ${f.liste} ? liste->nombre : ${f.liste};`,
        `      for (size_t j = 0; j < n; j++) ${champ}${f.fixe ? '' : '.data'}[j] = ${affecterNombre(f, 'liste->elements[j]')};`,
        ...(!f.fixe ? [`      ${champ}.size = n;`] : []),
        '    }' + (!f.fixe ? ` else ${champ}.size = 0;` : ''), '  }');
      depuis.push('  {', `    HListe *liste = (HListe *)${variable}->v.o;`,
        '    if (liste && liste->elements) {',
        `      size_t n = ${f.fixe ? f.liste : `${champ}.data ? (${champ}.size < liste->borne ? ${champ}.size : liste->borne) : 0`};`,
        // Un nombre qui n'en est pas un (inf, NaN : une mesure manquée) devient 0.
        f.type === 'float32' || f.type === 'float64'
          ? `      for (size_t j = 0; j < n; j++) liste->elements[j] = ${lireNombre(f, `(isfinite(${champ}${f.fixe ? '' : '.data'}[j]) ? ${champ}${f.fixe ? '' : '.data'}[j] : 0)`)};`
          : `      for (size_t j = 0; j < n; j++) liste->elements[j] = ${lireNombre(f, `${champ}${f.fixe ? '' : '.data'}[j]`)};`,
        '      liste->nombre = n;', '    }', '  }');
    } else {
      const valeur = affecterNombre(f, `(*${variable})`);
      vers.push(`  ${champ} = ${f.twist ? `(hc_ros_en_urgence() ? 0.0 : ${valeur})` : valeur};`);
      // Un nombre NaN ou infini venu du réseau ne change pas la variable (il passerait toutes les bornes du programme).
      depuis.push(f.type === 'float32' || f.type === 'float64' ? `  if (isfinite(${champ})) *${variable} = ${lireNombre(f, champ)};` : `  *${variable} = ${lireNombre(f, champ)};`);
    }
  });

  for (const [champ, positions] of angles) {
    const noms = ['roulis', 'tangage', 'cap'];
    const valeurs = noms.map((nom) => positions.has(nom) ? `hr_nombre(*champs[${positions.get(nom)}].variable)` : '0.0');
    vers.push(`  hr_quaternion(&${champ}, ${valeurs.join(', ')});`);
    depuis.push('  {', '    double roulis, tangage, cap;', `    hr_angles(&${champ}, &roulis, &tangage, &cap);`,
      ...[...positions].map(([nom, i]) => `    if (isfinite(${nom})) *champs[${i}].variable = h_nombre(${nom});`), '  }');
  }

  return [
    `static bool ${a}_initialiser(void *stockage) {`,
    `  ${c} *message = stockage;`,
    `  if (!${c}__init(message)) return false;`,
    ...(feuilles.some((f) => f.type === 'string') ? ["  const char vide[HC_TEXTE_CARTE] = { 0 };"] : []),
    ...reserver,
    '  return true;',
    ...(reserver.length ? ['echec:', `  ${c}__fini(message);`, '  return false;'] : []),
    '}',
    `static void ${a}_terminer(void *message) { ${c}__fini(message); }`,
    `static const rosidl_message_type_support_t *${a}_support(void) {`,
    `  return ROSIDL_GET_MSG_TYPE_SUPPORT(${paquetDe(message.ros)}, msg, ${nomRos(message.ros)});`,
    '}',
    `static void ${a}_vers(void *stockage, const HChampRos *champs) {`,
    `  ${c} *message = stockage;`,
    ...vers, '}',
    `static void ${a}_depuis(const void *stockage, const HChampRos *champs) {`,
    `  const ${c} *message = stockage;`,
    ...depuis, '}',
  ].join('\n');
}

/** Intègre les types réellement abonnés ou publiés dans le code des deux cartes ROS. */
export function produirePontMessages(code: string, ros?: RosRI): string {
  const utilises = new Set([...(ros?.recevoirs ?? []), ...(ros?.publications ?? [])].map((p) => p.message));
  const types = [...utilises].flatMap((nom) => {
    const t = ros!.types[nom]!;
    return t.historique ? [] : [t];
  });
  const adresses = [...new Set(types.map((t) => t.ros))];
  const includes = adresses.map((t) => `#include <${paquetDe(t)}/msg/${fichierC(t)}.h>`).join('\n');
  const membres = adresses.map((t, i) => `  ${typeC(t)} message_${i};`).join('\n');
  const contenu = types.map((t) => adaptateur(t, feuillesDe(t.nom, ros!.types))).join('\n\n');
  const trouve = types.map((t) => `  if (strcmp(nom, ${chaineC(t.nom)}) == 0) return &adaptateur_${t.nom};`).join('\n');
  const tables = types.map((t) => {
    const a = `hr_${t.nom}`;
    return `static const HRAdaptateur adaptateur_${t.nom} = { ${a}_support, ${a}_initialiser, ${a}_terminer, ${a}_vers, ${a}_depuis };`;
  }).join('\n');
  return code.replace('/* En-têtes des messages déclarés */', () => includes)
    .replace('/* Stockage des messages déclarés */', () => membres)
    .replace('/* Adaptateurs des messages déclarés */', () => [contenu, tables].join('\n'))
    .replace('/* Recherche des adaptateurs */', () => trouve || '  (void)nom;');
}

/** Les paquets ROS qui appartiennent au projet, avec un fichier d'interface par message déclaré. */
export function produireInterfacesRos(ros: RosRI): { fichiers: [string, string][]; dependances: string[] } {
  const paquets = new Map<string, MessageRos[]>();
  for (const t of Object.values(ros.types)) {
    if (!t.personnel || t.externe) continue;
    const paquet = paquetDe(t.ros);
    if (!paquets.has(paquet)) paquets.set(paquet, []);
    paquets.get(paquet)!.push(t);
  }
  const fichiers: [string, string][] = [];
  for (const [paquet, messages] of paquets) {
    const dossier = `interfaces/${paquet}/`;
    const dependances = new Set<string>();
    const entrees = messages.map((t) => {
      const chemin = `msg/${nomRos(t.ros)}.msg`;
      const lignes = t.champs.map((c) => {
        let type = c.type;
        if (!TYPES_CHAMP_ROS.has(type)) {
          const adresse = ros.types[type]!.ros;
          const origine = paquetDe(adresse);
          if (origine !== paquet) dependances.add(origine);
          type = `${origine}/${nomRos(adresse)}`;
        }
        return `${type}${c.liste ? '[]' : ''} ${c.ros}`;
      });
      fichiers.push([dossier + chemin, lignes.join('\n') + '\n']);
      return `  "${chemin}"`;
    });
    const cmake = [
      'cmake_minimum_required(VERSION 3.8)', `project(${paquet})`,
      'find_package(ament_cmake REQUIRED)', 'find_package(rosidl_default_generators REQUIRED)',
      ...[...dependances].map((d) => `find_package(${d} REQUIRED)`),
      'rosidl_generate_interfaces(${PROJECT_NAME}', ...entrees,
      ...(dependances.size ? [`  DEPENDENCIES ${[...dependances].join(' ')}`] : []),
      ')', 'ament_export_dependencies(rosidl_default_runtime)', 'ament_package()', '',
    ].join('\n');
    const xml = [
      '<?xml version="1.0"?>', '<package format="3">', `  <name>${paquet}</name>`,
      '  <version>1.0.0</version>', '  <description>Interfaces des messages du projet Humalis.</description>',
      '  <maintainer email="robot@exemple.invalid">à préciser</maintainer>', '  <license>à préciser</license>',
      '  <buildtool_depend>ament_cmake</buildtool_depend>',
      '  <buildtool_depend>rosidl_default_generators</buildtool_depend>',
      ...[...dependances].map((d) => `  <depend>${d}</depend>`),
      '  <exec_depend>rosidl_default_runtime</exec_depend>',
      '  <member_of_group>rosidl_interface_packages</member_of_group>',
      '  <export><build_type>ament_cmake</build_type></export>', '</package>', '',
    ].join('\n');
    fichiers.push([dossier + 'CMakeLists.txt', cmake], [dossier + 'package.xml', xml]);
  }
  return { fichiers, dependances: [...paquets.keys()] };
}
