/**
 * Le paquet du Microsoft Store (MSIX) : ce que la compilation prépare dans « magasin/ », et ce que la commande
 * « humalis paquet-magasin » y complète.
 *
 * L'identité du paquet (son nom, son éditeur) vient du compte du Microsoft Store : elle est écrite « @NOM@ » jusque-là.
 * Une application empaquetée n'écrit pas dans le registre de Windows : ce que les formes y inscrivent sans paquet
 * (lancement avec la session, fichiers ouverts, clic droit, protocole des notifications) se déclare ici.
 */
import type { Application, FormesRI } from '../../ri/types.js';
import { decoderPngRgba, encoderPngRgba, poser, redimensionner, toile } from '../../image/png.js';
import { echapperXml } from '../../outils/msix.js';
import { pngDeLIcone } from './icone.js';

/** Windows 10 1809, le minimum des applications produites, et la version de Windows 11 où elles sont essayées. */
const WINDOWS_MINIMUM = '10.0.17763.0';
const WINDOWS_ESSAYE = '10.0.26100.0';
/** Avant Windows 10 2004, seul ce point d'entrée lance un programme de bureau empaqueté. */
const ENTREE = 'EntryPoint="Windows.FullTrustApplication"';

/** La longueur que Windows admet pour un protocole : l'application empaquetée coupe le sien au même endroit. */
export const LONGUEUR_PROTOCOLE = 39;
/** Le protocole des notifications, comme Integration.Schema dans l'application. */
const protocole = (identifiant: string): string => identifiant.toLowerCase().replace(/[^a-z0-9.+-]/g, '-').slice(0, LONGUEUR_PROTOCOLE);

export const IMAGES_MAGASIN = ['StoreLogo.png', 'Square44x44Logo.png', 'Square150x150Logo.png'] as const;

/** Les images du paquet, tirées de l'icône de l'application ; aucune sans une image PNG dedans. */
export function imagesMagasin(icone: Buffer): Map<string, Buffer> {
  const png = pngDeLIcone(icone);
  const logo = png && decoderPngRgba(png);
  if (!logo) return new Map();
  const [magasin, petite, grande] = IMAGES_MAGASIN;
  // La grande tuile garde une marge autour du logo, comme celles de Windows.
  const tuile = toile(150, 150);
  poser(tuile, redimensionner(logo, 100, 100), 25, 25);
  return new Map([[magasin, encoderPngRgba(redimensionner(logo, 50, 50))], [petite, encoderPngRgba(redimensionner(logo, 44, 44))], [grande, encoderPngRgba(tuile)]]);
}

/** « quand on ouvre un fichier » et « menu clic droit » : chaque extension est déclarée une seule fois, avec ses commandes. */
function associations(formes: FormesRI | undefined): string[] {
  const menus = formes?.menusClicDroit ?? [];
  const ouvertes = new Set((formes?.fichiersOuverts ?? []).flatMap((o) => o.extensions));
  const groupes = new Map<string, { ouvre: boolean; commandes: number[]; extensions: string[] }>();
  for (const extension of new Set([...ouvertes, ...menus.flatMap((m) => m.extensions)])) {
    const ouvre = ouvertes.has(extension);
    const commandes = menus.flatMap((m, i) => (m.extensions.includes(extension) ? [i + 1] : []));
    const cle = `${ouvre} ${commandes.join(' ')}`;
    const groupe = groupes.get(cle) ?? { ouvre, commandes, extensions: [] };
    groupe.extensions.push(extension);
    groupes.set(cle, groupe);
  }
  const menu = (numero: number) => `Parameters="--menu ${numero} &quot;%1&quot;"`;
  return [...groupes.values()].map(({ ouvre, commandes, extensions }, i) => `        <uap:Extension Category="windows.fileTypeAssociation">
          <uap3:FileTypeAssociation Name="fichiers${i + 1}" MultiSelectModel="Document" ${ouvre ? 'Parameters="--fichier &quot;%1&quot;"' : menu(commandes[0]!)}>
            <uap:SupportedFileTypes>
${extensions.map((e) => `              <uap:FileType>${echapperXml(e)}</uap:FileType>`).join('\n')}
            </uap:SupportedFileTypes>${commandes.length > 0 ? `
            <uap2:SupportedVerbs>
${commandes.map((n) => `              <uap3:Verb Id="menu${n}" MultiSelectModel="Document" ${menu(n)}>${echapperXml(menus[n - 1]!.titre.trim())}</uap3:Verb>`).join('\n')}
            </uap2:SupportedVerbs>` : ''}
          </uap3:FileTypeAssociation>
        </uap:Extension>`);
}

export interface PaquetWindows {
  /** Le nom du programme, sans « .exe ». */
  executable: string;
  nomAffiche: string;
  identifiant: string;
  micro: boolean;
  camera: boolean;
}

/** magasin/AppxManifest.xml : ce qu'est l'application, son identité restant à remplir. */
export function manifesteMagasin(application: Application, p: PaquetWindows): string {
  const { formes, site } = application;
  const nom = echapperXml(p.nomAffiche.trim().slice(0, 256));
  const programme = `Executable="${echapperXml(p.executable)}.exe" ${ENTREE}`;
  const extensions = [
    ...(formes?.demarrage ? [`        <desktop:Extension Category="windows.startupTask" ${programme} uap10:Parameters="--demarrage">
          <desktop:StartupTask TaskId="Demarrage" Enabled="true" DisplayName="${nom}" />
        </desktop:Extension>`] : []),
    ...(formes?.boutonsNotification.length ? [`        <uap3:Extension Category="windows.protocol">
          <uap3:Protocol Name="${protocole(p.identifiant)}" Parameters="&quot;%1&quot;" />
        </uap3:Extension>`] : []),
    ...associations(formes),
    ...(formes?.raccourcisIcone.length ? [`        <uap3:Extension Category="windows.appExecutionAlias" ${programme}>
          <uap3:AppExecutionAlias>
            <desktop:ExecutionAlias Alias="${protocole(p.identifiant)}.exe" />
          </uap3:AppExecutionAlias>
        </uap3:Extension>`] : []),
  ];
  const appareils = [...(p.micro ? ['microphone'] : []), ...(p.camera ? ['webcam'] : [])];
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis : le paquet du Microsoft Store. « humalis paquet-magasin » y pose l'identité que donne votre compte. -->
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:uap2="http://schemas.microsoft.com/appx/manifest/uap/windows10/2"
  xmlns:uap3="http://schemas.microsoft.com/appx/manifest/uap/windows10/3"
  xmlns:uap10="http://schemas.microsoft.com/appx/manifest/uap/windows10/10"
  xmlns:desktop="http://schemas.microsoft.com/appx/manifest/desktop/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap uap2 uap3 uap10 desktop rescap">
  <Identity Name="@NOM@" Publisher="@EDITEUR@" Version="${site?.version !== undefined ? `${echapperXml(site.version)}.0` : '@VERSION@'}" ProcessorArchitecture="@PROCESSEUR@" />
  <Properties>
    <DisplayName>${nom}</DisplayName>
    <PublisherDisplayName>@EDITEUR_AFFICHE@</PublisherDisplayName>
    <Logo>images\\${IMAGES_MAGASIN[0]}</Logo>
  </Properties>
  <Resources>
${(application.langues?.length ? application.langues.map((l) => l.code) : ['fr']).map((code) => `    <Resource Language="${echapperXml(code)}" />`).join('\n')}
  </Resources>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="${WINDOWS_MINIMUM}" MaxVersionTested="${WINDOWS_ESSAYE}" />
  </Dependencies>
  <Capabilities>
    <Capability Name="internetClient" />
    <rescap:Capability Name="runFullTrust" />${appareils.map((a) => `\n    <DeviceCapability Name="${a}" />`).join('')}
  </Capabilities>
  <Applications>
    <Application Id="App" ${programme}>
      <uap:VisualElements DisplayName="${nom}" Description="${echapperXml((site?.description?.trim() || p.nomAffiche.trim()).slice(0, 2048))}" BackgroundColor="transparent"
        Square44x44Logo="images\\${IMAGES_MAGASIN[1]}" Square150x150Logo="images\\${IMAGES_MAGASIN[2]}" />${extensions.length > 0 ? `
      <Extensions>
${extensions.join('\n')}
      </Extensions>` : ''}
    </Application>
  </Applications>
</Package>
`;
}

export interface IdentiteMagasin {
  /** « Package/Identity/Name », à la lettre près. */
  nom: string;
  /** « Package/Identity/Publisher » : « CN=… ». */
  editeur: string;
  /** « Package/Properties/PublisherDisplayName ». */
  editeurAffiche: string;
  processeur: string;
}

/** Le manifeste avec l'identité du compte. */
export function remplirManifeste(modele: string, v: IdentiteMagasin): string {
  const valeurs: Record<string, string> = { NOM: v.nom, EDITEUR: v.editeur, EDITEUR_AFFICHE: v.editeurAffiche, PROCESSEUR: v.processeur };
  return modele.replace(/@(NOM|EDITEUR|EDITEUR_AFFICHE|PROCESSEUR)@/g, (_, cle: string) => echapperXml(valeurs[cle]!));
}
