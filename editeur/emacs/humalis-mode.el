;;; humalis-mode.el --- Le langage Humalis dans Emacs  -*- lexical-binding: t; -*-

;; Auteur : emch04
;; Version : 1.0.0
;; Package-Requires: ((emacs "29.1"))
;; Mots-clés : languages
;; URL : https://humalis.dev

;;; Commentary:

;; Mode majeur pour les fichiers .humalis : coloration des mots du
;; langage (avec ou sans accents, dans n'importe quelle casse),
;; commentaires « # », indentation de quatre espaces après « : ».
;;
;; Avec eglot (inclus dans Emacs 29 et plus récent) et la commande
;; « humalis » (npm install -g humalis), le serveur de langage donne les
;; erreurs en direct (flymake), le survol (eldoc), la complétion
;; (completion-at-point), la déclaration (M-.), le plan (imenu) et la mise
;; en forme (eglot-format-buffer).
;;
;; Installation : copier ce fichier dans un dossier du load-path, puis
;; dans init.el :
;;
;;     (require 'humalis-mode)
;;     (add-hook 'humalis-mode-hook #'eglot-ensure)

;;; Code:

(require 'eglot)
(require 'seq)

(defgroup humalis nil
  "Le langage Humalis."
  :group 'languages
  :prefix "humalis-")

(defcustom humalis-indentation 4
  "Nombre d'espaces d'un niveau d'indentation (Humalis attend 4)."
  :type 'integer)

(defcustom humalis-commande-serveur '("humalis" "editeur" "--stdio")
  "Commande qui lance le serveur de langage Humalis."
  :type '(repeat string))

;; Les mots du langage, tirés du vocabulaire du compilateur
;; (editeur/tree-sitter-humalis/mots.json) : un test du dépôt vérifie
;; que ces listes sont à jour.
;; <mots>
(defconst humalis--mots-reserves
  '("avec" "composant" "dans" "est" "et" "non" "ou" "page" "par" "pour" "quand" "rien" "serveur" "si" "sinon" "variable" "vers"))
(defconst humalis--mots-contextuels
  '("afficher" "ajouter" "bouton" "cacher" "calcul" "champ" "changer" "chaque" "charge" "clique" "cliques" "egal" "egale" "egales" "egaux" "envoyer" "erreur" "formulaire" "image" "inferieur" "inferieure" "inferieures" "inferieurs" "lien" "liste" "listes" "montrer" "nombre" "rediriger" "requete" "retirer" "soumis" "soustitre" "soustitres" "style" "superieur" "superieure" "superieures" "superieurs" "sur" "survole" "survolent" "tableau" "tableaux" "texte" "titre" "utilisateur" "utiliser" "vide"))
(defconst humalis--constantes '("faux" "vrai"))
(defconst humalis--mots-en-tete
  '("abord" "accepte" "acces" "accord" "accordeon" "acoustique" "action" "activer" "activite" "actualiser" "admin" "adresse" "adresse_web" "adresseweb" "affecter" "agent" "aide" "ajustement" "alignement" "allumer" "alors" "ambiante" "amperes" "analogique" "ancre" "ancres" "android" "anglais" "animation" "animee" "animer" "annee" "annonce" "annonces" "annuler" "apercu" "api" "appareil" "appareils" "appel" "appeler" "apple" "application" "appliquer" "appuie" "appuient" "appuies" "appuye" "apres" "arguments" "arret" "arrete" "arretent" "arreter" "arrets" "arriere" "arrive" "arrivent" "arrondi" "astratra" "attendre" "attente" "attribut" "attribution" "audio" "aujourdhui" "auteur" "authentification" "automatique" "autorise" "autour" "autre" "avant" "avatar" "avertissement" "axe" "badge" "balises" "barre" "bas" "basculer" "batterystate" "bibliotheque" "binaire" "bit" "bloc" "bluetooth" "booleen" "booleens" "bord" "bords" "bordure" "boucle" "boutons" "branchements" "broche" "brouillard" "brut" "bus" "cache" "calcule" "camera" "canal" "canaux" "capacite" "capacites" "caractere" "caracteres" "caracteristique" "carrousel" "carte" "cas" "case" "case_a_cocher" "caseacocher" "cases" "ce" "centimetres" "centre" "cercle" "cet" "cette" "change" "chargee" "chargees" "chargement" "charger" "charges" "chemin" "cherchable" "chien" "chiffree" "chiffres" "choisir" "choix" "ciel" "classer" "clavier" "cle" "cles" "clic" "client" "cliquable" "cliquer" "code" "codeqr" "codes" "codeur" "colle" "colles" "colonne" "colonnes" "commande" "commandes" "commence" "commencer" "complexes" "compresser" "compte" "compter" "comptes" "compteur" "conduire" "confiance" "confier" "confirmer" "connecte" "connecter" "connexion" "consignes" "constante" "contact" "contient" "continuer" "contrainte" "conversation" "conversations" "copier" "corps" "correlation" "correspond" "cosinus" "couche" "couleur" "coupe" "couper" "courbe" "cours" "cout" "couts" "covariance" "creer" "csv" "cube" "cumul" "cumuler" "damier" "date" "debloque" "debloquer" "debut" "decale" "decimal" "decimaux" "decomposition" "decompresser" "deconnecter" "decor" "decoratif" "decouper" "decrocher" "decroissant" "defilement" "degrade" "degres" "delai" "demande" "demander" "demarrage" "depasse" "deplacement" "deplacer" "depot" "depuis" "derivee" "derniere" "deroulant" "deroulants" "derriere" "desactive" "desactivee" "desactivees" "desactives" "descende" "description" "dessin" "dessinee" "dessus" "determinant" "developper" "dictee" "dicter" "dictionnaire" "dictionnaires" "difference" "different" "differente" "differentes" "differents" "dire" "direct" "discret" "discussion" "disparaitre" "distance" "distances" "document" "documentation" "doigt" "doigts" "domaine" "donne" "donnee" "donnees" "dont" "dormir" "dossier" "double" "droit" "duree" "durees" "eau" "ecart" "echanger" "echoue" "ecouter" "ecrire" "ecris" "ecrit" "ecriture" "ecrivent" "effet" "element" "elements" "elle" "email" "emails" "empreinte" "en" "enfants" "enfonce" "enfoncee" "enfoncees" "enfonces" "enregistrement" "enregistrer" "ensemble" "ensembles" "entete" "entre" "entree" "enveloppe" "environnement" "envoi" "envois" "equations" "erreurs" "espace" "espacement" "espagnol" "essai" "essais" "essayer" "etalonnage" "etalonner" "etape" "etapes" "etat" "eteindre" "etiquette" "etiquettes" "etoiles" "etouffent" "euro" "euros" "evaluer" "evenement" "exactement" "exclure" "exclusif" "exige" "existe" "expediteur" "experience" "exponentielle" "externe" "extraire" "factoriser" "faible" "faire" "familier" "fenetre" "fenetres" "ferme" "fermer" "feuillage" "fiche" "fichier" "fichiers" "fidelite" "fil" "filariane" "file" "filtrant" "filtre" "filtrer" "filtres" "finit" "fixe" "flou" "focale" "fois" "fonction" "fond" "fondu" "force" "formule" "francais" "frottement" "fuseau" "gagnante" "garde" "gardee" "glissant" "glisse" "glisses" "gradient" "graisse" "grammes" "graphique" "graphiques" "gras" "gravite" "grille" "groupe" "grouper" "h" "halo" "hasard" "haut" "haute" "hauteur" "heure" "heures" "horaire" "horizon" "horizontal" "horodatage" "hors" "i2c" "ia" "icone" "icones" "identifiant" "identite" "images" "imprimer" "imu" "index" "indexation" "indice" "indices" "indisponible" "infini" "initiales" "inscription" "integrale" "interdit" "interne" "interrupteur" "intersection" "introuvable" "inverse" "invitations" "inviter" "ios" "jamais" "jeton" "joindre" "jointes" "joue" "jouer" "joueur" "joueurs" "jour" "journal" "jours" "jusqu" "kilogrammes" "kilometres" "lancer" "langue" "langues" "largeur" "laserscan" "laterale" "latitude" "lecture" "lever" "liaison" "liens" "ligne" "lignes" "limite" "lingala" "lire" "liste_deroulante" "listederoulante" "locale" "logarithme" "logo" "lointain" "longitude" "longueur" "lumiere" "lus" "macos" "maintenant" "majuscules" "manette" "manquants" "marcheur" "marqueur" "marqueurs" "masse" "materiau" "matrice" "matrices" "maximiser" "maximum" "mediane" "melange" "memoire" "memorisee" "menu" "menus" "message" "messagerie" "mesures" "metal" "methode" "metre" "metres" "mettre" "micrologiciel" "millimetres" "milliseconde" "millisecondes" "mini" "minimiser" "minimum" "minuscules" "minute" "minutes" "mise" "mises" "mode" "modele" "modeles" "modifiable" "modifie" "modifier" "modulation" "module" "moins" "mois" "monde" "monte" "montre" "morceau" "mot" "mot_de_passe" "motdepasse" "moteur" "moteurs" "mouvement" "moyenne" "murs" "musique" "navigation" "ne" "newtons" "niveau" "niveaux" "noeud" "noeuds" "nom" "nombres" "noter" "notification" "notifications" "notifier" "nouvel" "nuage" "nuages" "numero" "objets" "obligatoire" "obligatoires" "oblige" "octet" "octets" "odometry" "ombre" "ombres" "on" "onde" "onglet" "onglets" "opacite" "optimiser" "option" "options" "ordre" "ordres" "oui" "outils" "ouvert" "ouverture" "ouvre" "ouvrir" "pages" "paiements" "panneau" "paquet" "parallele" "parametre" "parler" "parmi" "parole" "partage" "partagee" "partager" "participants" "particules" "partie" "parties" "partir" "partout" "pas" "passer" "payee" "payer" "pendant" "pente" "personnage" "personne" "peut" "peuvent" "photo" "pi" "pieces" "pied" "pilote" "pixel" "pixels" "place" "plan" "planifier" "pleine" "plus" "plusieurs" "poids" "point" "poli" "police" "polices" "portugais" "position" "pourcent" "pourcentage" "pourcents" "pousser" "precedent" "premier" "premiers" "preparer" "pres" "primitive" "prioritaire" "priorite" "proches" "produire" "produit" "profonds" "programme" "progression" "projecteur" "proportions" "propre" "public" "publier" "puis" "puissance" "qualite" "quantile" "quelque" "qui" "quitter" "quotient" "raccourci" "raccourcis" "raccrocher" "racine" "radians" "rang" "rangee" "rayon" "rayons" "rebond" "rebondir" "recadrer" "recevoir" "recharger" "recherche" "recoit" "recommencer" "rectangle" "redimensionne" "redimensionnee" "reflets" "refraction" "refus" "refuser" "regardant" "registre" "reglages" "regler" "regression" "regroupe" "rejoindre" "relief" "relire" "remonte" "remplacement" "remplacer" "remplir" "remplissage" "rend" "rendre" "rendu" "repartition" "repere" "repeter" "repetition" "repliable" "repondre" "reservee" "resoudre" "ressort" "ressource" "reste" "resume" "retard" "reunion" "reussi" "reussite" "revenir" "reverberation" "revient" "robot" "role" "roles" "ros" "rotation" "roue" "roues" "route" "rugosite" "salle" "salon" "sans" "saut" "sauvegarder" "scanner" "scene" "scripts" "seconde" "secondes" "secret" "section" "selecteur" "selon" "sens" "separateur" "sequence" "serie" "series" "service" "session" "seul" "seulement" "seuls" "signale" "signaler" "signature" "signe" "signer" "simplifie" "simplifier" "simulation" "simuler" "sinus" "site" "sol" "soleil" "somme" "sommeil" "son" "sortie" "source" "souris" "sous" "sous_page" "souvient" "spectre" "sphere" "spi" "statistiques" "substituer" "succes" "suit" "suite" "suites" "suivant" "suivi" "superviser" "supposant" "suppression" "supprimer" "swahili" "swift" "symbole" "synchronisee" "systeme" "table" "tache" "taches" "taille" "tampon" "tampons" "tangente" "tant" "tele" "telecharger" "telephone" "tend" "tension" "terminer" "terrain" "test" "texte_long" "textelong" "theme" "tirant" "tiree" "ton" "touche" "touchent" "toucher" "touches" "tourner" "tous" "tout" "toutes" "traductions" "transcription" "transcrire" "transformee" "transformer" "transition" "translucidite" "transposee" "traverser" "trier" "trouver" "tuile" "tuiles" "twist" "type" "union" "unique" "valeur" "valeurs" "valider" "variance" "variante" "variantes" "vaut" "vecteurs" "vehicule" "vehicules" "velours" "venant" "vent" "verification" "verifier" "vernis" "version" "vertical" "vibration" "vibrer" "video" "videos" "vider" "virgule" "visibles" "vision" "vitesse" "vocale" "voir" "voiture" "voix" "volts" "volume" "vue" "vuedocument" "vueweb" "watts" "websocket" "widget" "wifi" "windows" "xml" "zone" "zoom"))
;; </mots>

(defconst humalis--lettres
  '((?a . "aàâäAÀÂÄ") (?c . "cçCÇ") (?e . "eéèêëEÉÈÊË") (?i . "iîïIÎÏ") (?o . "oôöOÔÖ") (?u . "uùûüUÙÛÜ"))
  "Chaque voyelle (et le c) avec ses accents : le compilateur les ignore.")

(defun humalis--mot-souple (mot)
  "Expression régulière de MOT, avec ou sans accents."
  (mapconcat (lambda (lettre)
               (let ((variantes (alist-get lettre humalis--lettres)))
                 (if variantes (concat "[" variantes "]") (regexp-quote (string lettre)))))
             mot ""))

(defun humalis--mots (mots)
  "Expression régulière d'un des MOTS, entier."
  (concat "\\_<\\(?:" (mapconcat #'humalis--mot-souple (sort (copy-sequence mots) (lambda (a b) (> (length a) (length b)))) "\\|") "\\)\\_>"))

;; « route », « optimiser »… ne sont du langage qu'en tête de ligne. Suivi de « = », « ( », « . », ou de « : » et d'une
;; valeur, le même mot est un nom choisi par l'auteur : « couleur = 3 », « plan : texte ». Les mots sont cherchés dans une
;; table : une expression régulière de huit cents mots dépasse ce qu'Emacs accepte.
(defconst humalis--table-en-tete
  (let ((table (make-hash-table :test 'equal)))
    (dolist (mot humalis--mots-en-tete table) (puthash mot t table)))
  "Les mots du langage en tête de ligne.")

(defun humalis--sans-accents (mot)
  "MOT en minuscules et sans accents, comme le lit le compilateur."
  (apply #'string
         (mapcar (lambda (lettre)
                   (or (car (seq-find (lambda (l) (seq-contains-p (cdr l) lettre)) humalis--lettres)) lettre))
                 (downcase mot))))

(defun humalis--chercher-en-tete (limite)
  "Cherche, jusqu'à LIMITE, un mot du langage en tête de ligne qui n'est pas un nom."
  (let (trouve)
    (while (and (not trouve) (re-search-forward "^[ \t]*\\([[:alpha:]]\\(?:\\sw\\|\\s_\\)*\\)" limite t))
      (setq trouve (and (gethash (humalis--sans-accents (match-string-no-properties 1)) humalis--table-en-tete)
                        (save-match-data (not (looking-at "[ \t]*\\(?:[=(.,[]\\|[-+*/]\\|:[ \t]*[^ \t\n#]\\)"))))))
    trouve))

(defconst humalis--coloration
  `((,(humalis--mots humalis--constantes) . font-lock-constant-face)
    (,(humalis--mots humalis--mots-reserves) . font-lock-keyword-face)
    (,(humalis--mots humalis--mots-contextuels) . font-lock-builtin-face)
    (humalis--chercher-en-tete 1 font-lock-builtin-face)
    ("\\_<[0-9]+\\(?:\\.[0-9]+\\)?\\_>" . font-lock-constant-face)
    ("{[^}\"\n]*}" 0 font-lock-variable-name-face prepend))
  "Coloration de Humalis.")

(defvar humalis-mode-syntax-table
  (let ((table (make-syntax-table)))
    (modify-syntax-entry ?# "<" table)
    (modify-syntax-entry ?\n ">" table)
    (modify-syntax-entry ?\" "\"" table)
    (modify-syntax-entry ?\\ "\\" table)
    (modify-syntax-entry ?_ "_" table)
    (modify-syntax-entry ?' "." table)
    (modify-syntax-entry ?` "." table)
    table)
  "Table de syntaxe de Humalis.")

(defun humalis--indentation-attendue ()
  "Indentation de la ligne courante : celle de la ligne précédente, plus un niveau après « : »."
  (save-excursion
    (beginning-of-line)
    (if (not (re-search-backward "^[ \t]*[^ \t\n#]" nil t))
        0
      (let ((base (current-indentation))
            (fin (progn (end-of-line) (point))))
        (beginning-of-line)
        (if (re-search-forward "^[^#\n]*:[ \t]*\\(?:#.*\\)?$" fin t)
            (+ base humalis-indentation)
          base)))))

(defun humalis-indenter-ligne ()
  "Indente la ligne ; répété, enlève un niveau à chaque fois (pour fermer un bloc)."
  (interactive)
  (let* ((attendue (humalis--indentation-attendue))
         (actuelle (current-indentation))
         (cible (if (and (eq last-command this-command) (> actuelle 0))
                    (max 0 (- actuelle humalis-indentation))
                  attendue)))
    (if (<= (current-column) actuelle)
        (indent-line-to cible)
      (save-excursion (indent-line-to cible)))))

;;;###autoload
(define-derived-mode humalis-mode prog-mode "Humalis"
  "Mode majeur pour les fichiers du langage Humalis."
  :syntax-table humalis-mode-syntax-table
  (setq-local comment-start "# ")
  (setq-local comment-start-skip "#+[ \t]*")
  (setq-local indent-tabs-mode nil)
  (setq-local tab-width humalis-indentation)
  (setq-local indent-line-function #'humalis-indenter-ligne)
  (setq-local electric-indent-inhibit nil)
  (setq-local font-lock-defaults '(humalis--coloration nil t)))

;;;###autoload
(add-to-list 'auto-mode-alist '("\\.humalis\\'" . humalis-mode))

(defun humalis--serveur (&rest _)
  "La commande du serveur de langage, lue dans `humalis-commande-serveur' à chaque lancement."
  humalis-commande-serveur)

(add-to-list 'eglot-server-programs '(humalis-mode . humalis--serveur))

(provide 'humalis-mode)
;;; humalis-mode.el ends here
