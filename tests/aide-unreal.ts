// Les programmes partagés par les essais de la cible Unreal (U6 et U7).

/** Une arène 3d : un cube par joueur du salon ; à l'ouverture, le jeu rejoint le salon ouvert et dit bonjour. */
export const ARENE_3D = `serveur "arene" :
    salon "arene" jusqu'a 4 joueurs a 20 envois par seconde
    quand un joueur rejoint "arene" :
        envoyer evenement "arrivee" avec fiche avec nom joueur.nom au salon

page "arene" :
    variable moi = fiche avec x 0 et y 0,5 et z 0
    variable signes = 0
    variable signe_de = ""
    titre "Arène"
    bouton "Faire signe"
    scene 3d "arene" de 800 par 500 avec description "Un cube rouge pour moi, un cube bleu par autre joueur" :
        camera a 0, 8, 14 regardant 0, 0, 0
        plan a 0, 0, 0 de 20 par 20 avec couleur "#88aa88"
        cube a moi.x, moi.y, moi.z de 1 par 1 par 1 avec couleur "#e63946"
        pour chaque j dans joueurs du salon :
            cube a j.x, 0,5, j.z de 1 par 1 par 1 avec couleur "#2a6f97"
    quand la page se charge :
        essayer :
            rejoindre le salon "arene"
            envoyer evenement "bonjour" avec fiche avec texte "Unreal" au salon
        si erreur :
            afficher raison
    quand l'utilisateur clique sur "Faire signe" :
        envoyer evenement "signe" au salon
    quand un evenement "signe" arrive :
        changer signes par signes + 1
        changer signe_de par expediteur
        afficher "signe {signes} de {signe_de}"
    a chaque image :
        changer moi.x par moi.x + ecart
        si le salon est connecte :
            partager moi avec le salon
`;
