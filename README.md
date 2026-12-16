# Ink OS — WebOS E-Ink léger

[Ouvrir le site](https://toto42perso-droid.github.io/kobo/) · [Entrée alternative](https://toto42perso-droid.github.io/kobo/site/)

Interface française pour liseuse (AppleWebKit/538.1, Linux ARMv7, écran cible 1080 × 1440). JavaScript applicatif ES5, XMLHttpRequest, aucun framework ni iframe. Le nom affiché est **Ink OS** ; les clés de stockage historiques sont conservées pour ne pas perdre les notes et réglages existants.

## Bureau, menu Démarrer et personnalisation

- **Accueil en dossiers** : Lire & s’informer, Internet & IA, Organisation, Loisirs et Système. Chaque dossier affiche son nombre d’applications. Aucun favori n’est affiché sur le bureau.
- **Organiser les dossiers** : créer jusqu’à 12 dossiers, les renommer, déplacer les applications avec des listes tactiles. Supprimer un dossier range ses applications dans le premier dossier restant, sans effacer leurs données. Le dernier dossier ne peut pas être supprimé.
- **Menu Démarrer plein écran** : toutes les applications classées selon les dossiers du bureau, icône à gauche de chaque nom, recherche et accès aux réglages. Le menu couvre aussi la barre des tâches. Fermeture par Fermer, Échap ou le lancement d’une application ; navigation clavier contenue dans le menu.
- **Barre des tâches dynamique** : seules les applications ouvertes pendant la session y figurent. Un appui les remet au premier plan ; X les ferme. La barre défile horizontalement lorsqu’elle est remplie. Le bureau n’a ni bouton ni entrée dans cette barre ; le bouton Ink OS en haut permet de le retrouver sans fermer les applications. Chaque rechargement commence sur le bureau avec une barre vide, même si une ancienne version restaurait la dernière application.
- **Fermeture sans perte des brouillons** : les vues restent en mémoire jusqu’au rechargement. Les requêtes réseau en cours sont annulées, le minuteur est mis en pause et le terminal est déconnecté lorsqu’on les ferme ; simplement changer d’application ne les interrompt pas.
- **Personnalisation** : nom du bureau, tuiles ou liste, densité confortable ou compacte, police avec ou sans empattements, descriptions visibles ou masquées. La taille globale et le mode nuit restent disponibles. Les choix et l’organisation sont enregistrés localement. Rétablir l’apparence conserve les dossiers et données.
- Mise en page en flux classique, tableau CSS et éléments fixes ; zones tactiles d’au moins 60 px pour les nouveaux contrôles, sans animation ni dégradé.

## Changements fonctionnels

- **Actualités Frandroid** : source unique `https://www.frandroid.com/feed`. Le déploiement télécharge le flux officiel et produit `data/frandroid.json`, servi depuis le même domaine que l’application. Une tâche planifiée relance cette copie environ chaque heure (GitHub peut retarder ses tâches planifiées). À chaque ouverture ou appui sur Actualiser, le lecteur recharge la dernière copie disponible ; ce n’est pas du temps réel. La date de collecte reste affichée. En cas d’absence de la copie, deux relais publics sont essayés. La copie précédente reste lisible en cas d’échec. Les titres et résumés sont attribués à Frandroid, avec un lien vers l’article original.
- **Puter IA (par défaut)** : interface ES5 par XMLHttpRequest vers `https://api.puter.com/drivers/call`, sans charger le SDK moderne Puter.js. Le protocole a été vérifié dans le paquet officiel `@heyputer/puter.js` **2.6.5** (`src/modules/ai/chat.js`, `src/lib/networkUtils.js`, `src/modules/Auth.js` et leurs tests), publié depuis [HeyPuter/puter, src/puter-js](https://github.com/HeyPuter/puter/tree/main/src/puter-js). Il s’agit d’un adaptateur réseau, pas d’une garantie de stabilité du protocole hors SDK.
  - Connexion explicite via une fenêtre Puter. Les messages d’authentification sont acceptés uniquement depuis `https://puter.com`, de la fenêtre ouverte et pour l’identifiant aléatoire de la tentative. Sans générateur aléatoire sécurisé, la connexion automatique est désactivée.
  - Un jeton Puter peut aussi être saisi localement s’il a été obtenu sur un appareil compatible. Un jeton est sensible : ne pas le mettre dans une URL, le dépôt ou une conversation. Connexion et requêtes peuvent encore échouer selon les capacités TLS/CORS du navigateur et la compatibilité du site Puter. Aucun compte réel ni appel IA authentifié n’a été utilisé pour valider ce parcours dans le sandbox.
  - Modèle facultatif (modèle par défaut du service si vide), compte/autorisation Puter nécessaires, quotas et frais éventuels gérés par Puter. Pas de promesse de gratuité ou d’accès illimité.
  - Identifiants et conversation uniquement en mémoire ; Effacer les supprime. Aucun proxy public pour l’IA. Arrêter interrompt l’attente locale, sans garantir l’annulation du traitement ou des frais côté service. Aucun renvoi automatique d’une requête facturable.
- **Google Gemini intégré (optionnel)** : une réponse peut aussi être demandée à l’API officielle `generateContent` par XHR. Ce service est distinct du Mode IA de Recherche Google, dont le lien a été retiré car il ne fonctionnait pas sur la liseuse. Changer de service remet la conversation à zéro pour ne pas transférer l’historique à un autre prestataire. Saisir une clé Gemini et un modèle disponible sur son compte directement dans l’application, jamais dans le code ni le dépôt. La clé et la conversation restent en mémoire, non dans localStorage ; le bouton Effacer les supprime. Google peut appliquer quotas et facturation. La clé n’est pas transmise à un proxy tiers.
- **Météo** : une nouvelle requête Open-Meteo est envoyée à chaque ouverture pour la dernière ville enregistrée. Horodatage de l’actualisation, gestion des erreurs réseau et des délais, conservation de l’ancien bulletin en cas d’échec.
- **Web** : lecteur HTML avec repli de relais, correction des liens relatifs, solution de repli pour les anciens DOMParser et protection contre les réponses périmées. Le bouton **Ouvrir le site** donne toujours un accès natif sans relais. Les sites nécessitant du JavaScript moderne, une connexion ou un CAPTCHA ne sont pas compatibles avec le lecteur texte. Un site peut aussi refuser le relais. Les adresses consultées en lecture intégrée sont transmises aux relais publics indiqués ; ne pas utiliser ce mode pour des pages privées.
- **Cache des ressources** : les URL des fichiers CSS et JavaScript sont versionnées dans les deux entrées HTML. Modifier uniquement la query de l’adresse HTML ne suffit pas à renouveler les sous-ressources.

## Applications

Accueil, Web, lecteur TXT/Markdown/HTML, Wikipédia, météo, actualités Frandroid, assistant IA Puter/Gemini, notes, tâches, calculatrice, minuteur, dessin, échecs, Sudoku, démineur, terminal WebSocket et capteurs, réglages (18 modules dont l’accueil).

Les services externes exigent une connexion et peuvent imposer leurs restrictions CORS/TLS. Le navigateur texte ne remplace pas un moteur Web moderne. GitHub Pages héberge uniquement des fichiers statiques : aucun serveur de scraping ni clé privée n’y est déployé.

## Développement et validation

```sh
npm ci
npm test
npm run check:es5
python3 -m http.server 8080 --bind 0.0.0.0
```

Les tests simulent les réponses réseau : météo à chaque ouverture, cache Frandroid, replis réseau, rendu sûr et liens du navigateur, enveloppes Puter/Gemini, connexion Puter (origine/fenêtre/nonce), démarrage des deux entrées, gestion des tâches, menu Démarrer plein écran avec icônes, dossiers sans favoris, fermeture des applications et persistance de la personnalisation. Ils ne remplacent pas une vérification sur l’appareil physique ni un test en direct des services tiers.

Pour générer une copie réelle du flux avec un accès réseau à Frandroid :

```sh
python3 scripts/frandroid.py data/frandroid.json
```

Le JSON généré et les dépendances ne sont pas versionnés. Le workflow Pages valide le code, génère le flux puis déploie l’artefact. Si la récupération du flux échoue après trois essais, le workflow échoue sans remplacer le site en ligne par une liste vide. Activer GitHub Pages avec **GitHub Actions** comme source de publication.
