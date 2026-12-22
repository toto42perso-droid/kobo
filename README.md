# Ink OS — WebOS E-Ink léger

[Ouvrir le site](https://toto42perso-droid.github.io/kobo/) · [Entrée alternative](https://toto42perso-droid.github.io/kobo/site/)

Interface française pour liseuse (AppleWebKit/538.1, Linux ARMv7, écran cible 1080 × 1440). JavaScript applicatif ES5, XMLHttpRequest, aucun framework ni iframe. Le nom affiché est **Ink OS** ; les clés de stockage historiques sont conservées pour ne pas perdre les notes et réglages existants.

## Bureau et personnalisation

Interface sans infobulles ni tutoriels automatiques : les introductions des applications et le guide de bienvenue du lecteur sont retirés. Les libellés accessibles, erreurs et avertissements de confidentialité restent affichés. Les livres personnels ne sont pas supprimés.

- **Accueil en dossiers** : Lire & s’informer, Internet & IA, Organisation, Loisirs et Système. Chaque dossier affiche son nombre d’applications. Aucun favori n’est affiché sur le bureau.
- **Organisation depuis Réglages** : créer jusqu’à 12 dossiers, les renommer, déplacer les applications avec des listes tactiles. Supprimer un dossier range ses applications dans le premier dossier restant, sans effacer leurs données. Le dernier dossier ne peut pas être supprimé.
- **Bouton Bureau** : remplace Démarrer et revient à la racine des dossiers, sans fermer les applications. La barre supérieure est supprimée ; les réglages de rafraîchissement E-Ink restent dans Réglages.
- **Barre des tâches dynamique** : seules les applications ouvertes y figurent. Un appui les remet au premier plan ; X les ferme. Le bouton Bureau reste fixe à gauche, mais le bureau n'est pas une tâche. La session et les brouillons sont restaurés au rechargement.
- **Fermeture sans perte des brouillons** : les vues restent en mémoire jusqu’au rechargement. Les requêtes réseau en cours sont annulées, le minuteur est mis en pause et le terminal est déconnecté lorsqu’on les ferme ; les nouvelles applications Workers arrêtent aussi leurs requêtes, connexions et minuteries en arrière-plan.
- **Personnalisation** : nom du bureau, tuiles ou liste, densité confortable ou compacte, police avec ou sans empattements, descriptions visibles ou masquées. La taille globale et le mode nuit restent disponibles. Les choix et l’organisation sont enregistrés localement. Rétablir l’apparence conserve les dossiers et données.
- Mise en page en flux classique, tableau CSS et éléments fixes ; zones tactiles d’au moins 60 px pour les nouveaux contrôles, sans animation ni dégradé.

## Changements fonctionnels

- **Actualités Frandroid** : source unique `https://www.frandroid.com/feed`. Le déploiement télécharge le flux officiel et produit `data/frandroid.json`, servi depuis le même domaine que l’application. Une tâche planifiée relance cette copie environ chaque heure (GitHub peut retarder ses tâches planifiées). À chaque ouverture ou appui sur Actualiser, le lecteur recharge la dernière copie disponible ; ce n’est pas du temps réel. La date de collecte reste affichée. En cas d’absence de la copie, deux relais publics sont essayés. La copie précédente reste lisible en cas d’échec. Les titres et résumés sont attribués à Frandroid, avec un lien vers l’article original.
- **Puter IA (par défaut)** : interface ES5 par XMLHttpRequest vers `https://api.puter.com/drivers/call`, sans charger le SDK moderne Puter.js. Le protocole a été vérifié dans le paquet officiel `@heyputer/puter.js` **2.6.5** (`src/modules/ai/chat.js`, `src/lib/networkUtils.js`, `src/modules/Auth.js` et leurs tests), publié depuis [HeyPuter/puter, src/puter-js](https://github.com/HeyPuter/puter/tree/main/src/puter-js). Il s’agit d’un adaptateur réseau, pas d’une garantie de stabilité du protocole hors SDK.
  - Connexion explicite via une fenêtre Puter. Les messages d’authentification sont acceptés uniquement depuis `https://puter.com`, de la fenêtre ouverte et pour l’identifiant aléatoire de la tentative. Sans générateur aléatoire sécurisé, la connexion automatique est désactivée.
  - Un jeton Puter peut aussi être saisi localement s’il a été obtenu sur un appareil compatible. Un jeton est sensible : ne pas le mettre dans une URL, le dépôt ou une conversation. Connexion et requêtes peuvent encore échouer selon les capacités TLS/CORS du navigateur et la compatibilité du site Puter. Aucun compte réel ni appel IA authentifié n’a été utilisé pour valider ce parcours dans le sandbox.
  - Modèle prérempli : `cognitivecomputations/dolphin-mistral-24b-venice-edition`, modifiable (modèle par défaut du service si vide), compte/autorisation Puter nécessaires, quotas et frais éventuels gérés par Puter. Pas de promesse de gratuité ou d’accès illimité.
  - Conversations complètes, brouillons, modèles et service sélectionné enregistrés localement. La case « Mémoriser mes identifiants » est activée à la demande de l’utilisateur : jeton Puter et clé Gemini sont stockés **sans chiffrement** dans le navigateur. Décocher supprime les identifiants de la version sauvegardée ; ils restent utilisables en mémoire pendant la session. Une personne ou un script ayant accès à ce navigateur peut les lire. « Supprimer la conversation » retire uniquement les échanges et le brouillon du service affiché, sans toucher aux identifiants ni à l’autre service. « Supprimer les identifiants » vide les deux identifiants locaux sans supprimer les conversations ; cela ne révoque pas les accès chez les fournisseurs. Les historiques des deux services restent séparés ; seuls les 12 derniers messages précédents et la nouvelle question sont transmis comme contexte. Aucun proxy public pour l’IA. Arrêter interrompt l’attente locale, sans garantir l’annulation du traitement ou des frais côté service. Aucun renvoi automatique d’une requête facturable.
- **Google Gemini intégré (optionnel)** : une réponse peut aussi être demandée à l’API officielle `generateContent` par XHR. Ce service est distinct du Mode IA de Recherche Google, dont le lien a été retiré car il ne fonctionnait pas sur la liseuse. Changer de service restaure son historique propre sans le transférer à l’autre prestataire. Saisir une clé Gemini et un modèle disponible sur son compte directement dans l’application, jamais dans le code ni le dépôt. La clé suit le même choix de mémorisation locale que le jeton Puter ; les boutons de suppression des conversations et des identifiants sont indépendants. Google peut appliquer quotas et facturation. La clé n’est pas transmise à un proxy tiers.
- **Météo** : une nouvelle requête Open-Meteo est envoyée à chaque ouverture pour la dernière ville enregistrée. Horodatage de l’actualisation, gestion des erreurs réseau et des délais, conservation de l’ancien bulletin en cas d’échec.
- **Web** : lecteur HTML avec repli de relais, correction des liens relatifs, solution de repli pour les anciens DOMParser et protection contre les réponses périmées. Le bouton **Ouvrir le site** donne toujours un accès natif sans relais. Les sites nécessitant du JavaScript moderne, une connexion ou un CAPTCHA ne sont pas compatibles avec le lecteur texte. Un site peut aussi refuser le relais. Les adresses consultées en lecture intégrée sont transmises aux relais publics indiqués ; ne pas utiliser ce mode pour des pages privées.
- **Cache des ressources** : les URL des fichiers CSS et JavaScript sont versionnées dans les deux entrées HTML. Modifier uniquement la query de l’adresse HTML ne suffit pas à renouveler les sous-ressources.

## Copie des identifiants et sauvegardes

- **Afficher / Copier** le jeton Puter ou la clé Gemini depuis l’IA. Le jeton n’est pas le mot de passe Puter. Copie explicite via la commande historique du navigateur ; si elle n’est pas prise en charge, la valeur est sélectionnée dans une zone de copie manuelle, que l’utilisateur peut masquer et vider. Aucune API moderne de presse-papiers n’est utilisée.
- **Sauvegardes automatiques** : données des applications déjà persistantes (notes, tâches, lecture/signets, échecs, Sudoku, dessin, dossiers et préférences), conversations IA complètes et brouillons, Démineur, minuteur, outils du dessin, historique du navigateur et copie texte de la dernière page. Le minuteur applique son échéance au temps écoulé, puis revient en pause après rechargement. Les historiques de calcul, journaux du terminal et articles Wikipédia enregistrés ne sont plus amputés automatiquement à 12/80/10 entrées.
- **Bandeau d’échec de stockage** : une écriture réussie dans une autre rubrique ne masque pas un échec encore en attente. Les dernières valeurs restent accessibles en mémoire pour préparer un export de secours, même si leur écriture locale a échoué.
- **Réglages → Sauvegarde & restauration** : Tout enregistrer, préparer un JSON, télécharger si le navigateur le permet ou copier le texte, puis restaurer depuis un fichier ou du texte après confirmation. Par défaut les champs d’identifiants sont retirés de l’export ; leur inclusion exige de cocher l’option sensible. Même sans identifiants, conversations et documents restent privés : protégez le fichier.
- L’import valide le format et tous les enregistrements avant écriture, tente un retour aux valeurs précédentes en cas d’échec et recharge sans écraser l’import avec l’ancienne session. Le cache HTML météo est écarté à l’import et reconstruit par le service. Importer seulement ses propres fichiers fiables.
- **Limites explicites** : stockage limité au navigateur et à cet appareil, sans synchronisation cloud ; aucune garantie contre quota, effacement des données, panne matérielle ou perte de l’appareil. Les connexions WebSocket, requêtes en cours, flux externes et mesures matérielles ne peuvent pas être sérialisés. La copie hors ligne d’une page Web ne conserve que son texte ; Aller recharge les liens. Un export partiel est signalé si le stockage ne peut pas être lu. Le JSON importé est limité à 6 millions de caractères pour protéger le vieux navigateur. Garder régulièrement une copie externe.

## Applications

Accueil, Web, lecteur TXT/Markdown/HTML, Wikipédia, météo, actualités Frandroid, assistant IA Puter/Gemini, notes, tâches, calculatrice, minuteur, dessin, échecs, Sudoku, démineur, terminal WebSocket et capteurs, réglages, **Infini UNO**, **VDM**, **Dashboard** (30 modules dont l’accueil), dont aussi Agenda, Courses, Flashcards, Dictionnaire, Budget, Journal, Recherche globale, Corbeille et Diagnostic réseau.

Les services externes exigent une connexion et peuvent imposer leurs restrictions CORS/TLS. Le navigateur texte ne remplace pas un moteur Web moderne. GitHub Pages héberge uniquement des fichiers statiques : aucun serveur de scraping ni clé privée n’y est déployé.

## Développement et validation

Tests sous Node.js 22 récent (outil de test jsdom 29 ; aucun de ces paquets n’est chargé par la liseuse).

```sh
npm ci
npm test
npm run check:es5
python3 -m http.server 8080 --bind 0.0.0.0
```

Les tests simulent les réponses réseau : météo à chaque ouverture, cache Frandroid, replis réseau, rendu sûr et liens du navigateur, enveloppes Puter/Gemini, connexion Puter (origine/fenêtre/nonce), démarrage des deux entrées, gestion des tâches, bouton Bureau sans barre supérieure, dossiers sans favoris, fermeture des applications et persistance de la personnalisation. Ils ne remplacent pas une vérification sur l’appareil physique ni un test en direct des services tiers.

Pour générer une copie réelle du flux avec un accès réseau à Frandroid :

```sh
python3 scripts/frandroid.py data/frandroid.json
```

Le JSON généré et les dépendances ne sont pas versionnés. Le workflow Pages valide le code, génère le flux puis déploie l’artefact. Si la récupération du flux échoue après trois essais, le workflow échoue sans remplacer le site en ligne par une liste vide. Activer GitHub Pages avec **GitHub Actions** comme source de publication.

### Configuration Puter par lien

Ouvrir `https://toto42perso-droid.github.io/kobo/setapi/xxx` pour mémoriser
`xxx` comme **jeton Puter** sur le navigateur qui ouvre le lien, uniquement
après confirmation de l’accès par Puter. Encoder le jeton
avec `encodeURIComponent` s’il comporte des caractères réservés. La route
`/kobo/site/setapi/xxx` fonctionne aussi. L’assistant s’ouvre automatiquement ;
le jeton Gemini, son modèle et les conversations existantes sont conservés.
Chaque import `setapi` accepté par Puter sélectionne Puter et rétablit son modèle
`cognitivecomputations/dolphin-mistral-24b-venice-edition` (Dolphin), même si un
autre modèle Puter avait été mémorisé. Un lien invalide ou refusé par Puter ne change pas le modèle.
Le jeton Puter précédent est remplacé et la mémorisation locale est activée
(stockage sans chiffrement). Un message distingue sauvegarde réussie et échec.

**Sécurité :** le chemin `/setapi/xxx` est envoyé au serveur GitHub Pages et peut
être conservé dans les journaux ou l’historique synchronisé avant son nettoyage.
Ne jamais partager ce lien, l’inscrire dans le dépôt ou y réutiliser un jeton exposé.
La page 404 ne charge aucune ressource externe et retire le chemin sensible avant
le transfert par fragment. L’application efface ensuite le fragment immédiatement,
sans envoyer de requête d’IA. Ce nettoyage ne supprime pas les traces déjà créées.
Préférer la saisie dans l’application, ou le format
`https://toto42perso-droid.github.io/kobo/#setapi/xxx` : le fragment n’est pas envoyé
au serveur HTTP (mais peut rester dans l’historique avant nettoyage).

Sur GitHub Pages, la première requête à `/setapi/xxx` reçoit techniquement une
réponse 404 ; la page 404 personnalisée effectue la configuration avec JavaScript.
Un serveur local doit servir `404.html` pour les chemins inconnus pour tester
cette forme ; la forme `/#setapi/xxx` fonctionne sur un serveur statique ordinaire.

La connexion Puter utilise aussi la poignée de main `requestOrigin` /
`originResponse`, nécessaire lorsque `no-referrer` masque l’adresse du site.
La réponse ne contient aucun jeton ni URL : Puter lit l’origine attestée par le
navigateur sur le message. Ink OS ne répond qu’à l’origine exacte
`https://puter.com` et à la fenêtre de connexion actuellement ouverte. La remise
du jeton exige toujours l’identifiant de tentative correspondant. Références du
protocole : `src/puter-js/src/index.js` et `src/gui/src/initgui.js` du dépôt
[HeyPuter/puter](https://github.com/HeyPuter/puter).

### Diagnostiquer Puter HTTP 401

Dans **Assistant IA → Puter → Vérifier mon accès Puter**, un clic effectue
uniquement `GET https://api.puter.com/whoami` avec `Authorization: Bearer …`,
comme l’accès utilisateur du SDK officiel. Aucun prompt n’est envoyé au modèle.
Une réussite confirme seulement l’accès au compte, pas les permissions,
la disponibilité ni les quotas de Dolphin. Un échec réseau/TLS/CORS ne prouve
pas que le jeton est incorrect. Les codes connus `reauth_required`,
`token_auth_failed` et `token_missing` donnent un message ciblé ; aucun message
serveur brut, identité ou jeton de réauthentification n’est affiché. Aucun essai
automatique ni suppression d’identifiant ou de conversation n’est effectué.
Une clé Gemini, OpenRouter ou d’un autre fournisseur n’est pas un jeton Puter.
Ne jamais communiquer sa clé pour obtenir de l’aide ; indiquer seulement le
résultat de la vérification et le service ayant délivré l’identifiant.

### Deuxième connexion Puter : dans le même onglet

**Assistant IA → Se connecter dans cet onglet** conserve le premier bouton avec
fenêtre séparée, mais utilise un lien natif `target="_self"`. Après connexion
sur Puter, utiliser **Précédent** pour revenir rapidement à Ink OS : aucune
redirection automatique de retour n’est promise. Le retour (`pageshow`, y compris
le cache de navigation, ou réinitialisation de l’application) tente une seule
récupération via le relais officiel `POST https://api.puter.com/login/wait`.
Ce parcours adapte le relais du SDK Puter ; il reste à valider avec un compte
réel et dépend du service déployé. Si le relais ne conserve plus le jeton au
retour, la récupération échoue explicitement et l’ancien jeton reste inchangé.

Une tentative UUID v4 générée par `crypto.getRandomValues` est gardée uniquement
dans `sessionStorage` de l’onglet, avec expiration de dix minutes. Le jeton ne
figure jamais dans le lien de connexion. Le lien emploie exceptionnellement
`referrerpolicy="origin"` : Puter doit connaître l’origine du site pour le relais,
mais ne reçoit ni chemin, ni paramètres, ni fragment dans le Referer. La page
conserve sa politique générale `no-referrer`. Le serveur Puter associe le relais
à l’origine HTTP du navigateur ; aucun hôte de relais configurable n’est accepté.
Le stockage temporaire, le générateur sécurisé ou une sauvegarde défaillante
annulent la navigation pour ne pas perdre les brouillons. Arrêter, fermer
l’application ou lancer une autre connexion annule la récupération locale.
Aucun appel IA ni nouvel essai automatique n’est déclenché par le retour.

### Connexion sur l’ancien navigateur de la liseuse

Les navigateurs WebKit antérieurs à 600 (hors UA Chromium, qui conserve un
numéro WebKit ancien) et les navigateurs sans générateur aléatoire sécurisé
utilisent un **mode de saisie locale**. Les deux boutons de connexion restent
dans Ink OS, affichent l’aide et placent le curseur dans le champ du jeton.
Ils utilisent la gestion tactile ES5 avec filtrage du défilement et dédoublonnage
touch/clic ; le lien du deuxième bouton ne navigue pas après un clic synthétique.
Le parcours popup et le parcours relais dans le même onglet restent accessibles
sur les navigateurs récents. Une popup bloquée propose aussi la saisie locale.

**Enregistrer et utiliser ce jeton** conserve les conversations et Gemini,
rétablit Dolphin, respecte la case de mémorisation et signale tout échec de
sauvegarde. Ce bouton ne vérifie pas l’authentification : utiliser ensuite
**Vérifier mon accès Puter**. Un identifiant révoqué reste inutilisable.
Le jeton doit provenir d’une connexion effectuée sur un appareil compatible.
Aucun mot de passe Puter, proxy public ou SDK moderne n’est utilisé ici.

Il s’agit de l’adaptation des contrôles et du parcours local d’Ink OS, **pas
d’une réécriture de la page externe de Puter**. La compatibilité TLS/CORS des
appels Puter et le fonctionnement sur liseuse physique restent à vérifier.
Les tests simulent notamment l’UA Linux ARMv7 / AppleWebKit 538.1, l’absence de
crypto, les gestes tactiles, le clic synthétique, la conservation des données
et l’échec du stockage. Cela ne garantit pas une connexion directe au GUI Puter.

Le mode liseuse ouvre désormais un **écran de saisie plein écran**, masqué avant
l’appui, au lieu de simplement sélectionner un champ déjà visible. Il contient
son propre champ de jeton, le bouton d’enregistrement, un résultat visible dans
l’écran et un bouton Fermer. Fermer (ou Échap) vide la saisie temporaire sans
modifier le jeton actif. Fermer l’application nettoie aussi cet écran. Aucun
jeton n’est automatiquement testé ou envoyé en ouvrant cet écran.

### Protection contre le remplacement par un ancien lien setapi

Après nettoyage de l’adresse, `setapi` effectue une seule vérification
`GET https://api.puter.com/whoami`, directement chez Puter, avec le jeton exact
reçu dans le lien. **L’identifiant existant n’est remplacé que si Puter confirme
l’accès au compte.** Aucun appel au modèle n’est effectué par cet import.
Une erreur HTTP (notamment `reauth_required / session_revoked`), un délai dépassé,
un échec réseau/TLS/CORS ou une réponse inattendue laisse l’identifiant, le modèle
et les conversations existants en place. Le message ne prétend pas qu’un échec
réseau prouve l’invalidité du jeton. Les anciennes versions remplaçaient le jeton
sans cette vérification : rouvrir un ancien lien pouvait réinstaller un jeton
révoqué. Cette protection ne réactive pas les sessions révoquées par Puter.

Les brouillons modifiés pendant la vérification sont conservés. Une modification
manuelle des identifiants ou un départ de page annule l’import, afin qu’une
réponse tardive ne remplace pas le choix de l’utilisateur. Les messages ne
reflètent ni jeton, ni identité, ni réponse serveur brute. Une réussite vérifie
le compte, pas encore les permissions, la disponibilité ou les quotas de Dolphin.
Un test d’intégration compare aussi la requête IA complète après import URL à
celle produite par la saisie manuelle : même jeton, corps, en-têtes et endpoint.
La connexion avec un compte réel n’a pas été testée dans le sandbox.


## Applications Cloudflare (version 1.5)

- **Loisirs → Infini UNO** : interface ES5 multijoueur/IA pour votre Worker, sans sons, couleurs obligatoires ni iframe. Reconnexion limitée, pas de rejeu automatique des coups ; identité joueur uniquement dans le stockage temporaire de l’onglet.
- **Lire & s’informer → VDM** : API JSON, recherche aléatoire, chargement manuel des lots, suppression des doublons, texte sûr et sauvegarde locale des lectures.
- **Organisation → Dashboard** : heure de Paris calculée depuis l’horloge de l’appareil, météo Open-Meteo aux coordonnées 45.642 / 4.686, cours BTC/EUR Coinbase, batterie si disponible et latence HTTP. Aucun Worker requis. Cache horodaté, pas de faux FPS, requêtes espacées et arrêtées quand l’app est masquée.

**Installation Cloudflare obligatoire pour UNO uniquement** : voir [docs/cloudflare-apps.md](docs/cloudflare-apps.md).
`workers/uno-adapter.mjs` est du **code serveur** à ajouter au Worker UNO chez Cloudflare. `workers/dashboard-api.mjs` reste une API serveur optionnelle conservée pour les usages externes ; l’application Dashboard ne l’appelle plus. Ces modules ne sont pas exécutés dans la liseuse ni automatiquement déployés par GitHub Pages.
Le Worker VDM fourni autorise déjà CORS. Les services déployés ne sont pas validés en direct : tests de contrats simulés et d’adaptateurs serveur uniquement, puis vérification nécessaire sur l’appareil réel.


### Bureau et IA épurés

Le bureau ne montre plus « INK OS / ESPACE PERSONNEL », « Mes dossiers » ni les raccourcis Organiser/Personnaliser. Ces fonctions restent accessibles depuis Réglages. Le bouton Bureau est noir à texte blanc, y compris en mode nuit.
Les paragraphes explicatifs demandés de l’assistant IA sont retirés ; les deux boutons de suppression sont séparés. Les conversations supprimées peuvent désormais être récupérées dans la Corbeille ; les identifiants supprimés ne sont jamais archivés. Les propriétés de confidentialité et de facturation décrites ci-dessus ne changent pas.

Le Dashboard fonctionne sans `hey.toto42perso.workers.dev` : horloge locale hors ligne et requêtes XHR directes vers Open-Meteo/Coinbase. La date de l’appareil doit être correcte ; les changements été/hiver suivent les règles européennes actuelles (derniers dimanches de mars/octobre à 01:00 UTC). Il faut toujours une connexion TLS/CORS compatible pour les valeurs météo/BTC. La validation de cette adaptation utilise des réponses simulées, sans test réseau direct ni essai physique sur la liseuse.


## Ink OS 2.0 — applications et outils

Aucun mode hors connexion ni préchargement réseau spécifique n’est ajouté. Les données et les sauvegardes existantes sont conservées. Les informations distantes sont obtenues à la demande ; les erreurs restent visibles et ne sont pas remplacées par des valeurs inventées.

### Nouvelles applications

- **Agenda** : rendez-vous datés, vues semaine/mois, navigation mensuelle et corbeille. Pas d’alarme garantie si le navigateur est fermé.
- **Courses** : plusieurs listes nommées, quantités, état acheté/à acheter et rangement automatique des achats terminés.
- **Flashcards** : questions/réponses, révélation volontaire et révision espacée (10 minutes, puis intervalles en jours), import/export TSV par texte.
- **Dictionnaire** : recherche en ligne Wiktionnaire, favoris de mots uniquement (pas de définition téléchargée pour un mode hors connexion).
- **Budget** : dépenses en centimes entiers, catégories et totaux mensuels, export JSON. Aucune connexion bancaire.
- **Journal** : une entrée par jour, recherche et export texte. Données personnelles non chiffrées, comme les notes.
- **Recherche globale** : recherche explicite dans notes, tâches, livres, agenda, courses, fiches, dépenses et journal. Les identifiants ne sont pas indexés.
- **Corbeille** : restauration des notes, tâches, livres, conversations IA et enregistrements personnels supprimés. Suppression définitive avec confirmation. Ne conserve jamais les jetons ou clés supprimés.
- **Diagnostic réseau** : tests JSON explicites du site et des services Météo, Bitcoin, VDM et UNO, sans identifiants. Un succès JSON n’est pas un test authentifié du compte ni un test WebSocket.

### Applications améliorées

- **Lecteur** : bibliothèque de plusieurs livres importés, recherche dans les pages, sommaire Markdown/HTML, annotations liées aux pages et bouton Concentration (avec commande pour réafficher la barre).
- **Notes** : dossiers nommés, recherche titre/texte/dossier, historique des versions par session d’édition, restauration d’une ancienne version et export texte.
- **IA** : plusieurs conversations nommées par service, migration de l’historique existant, changement de conversation, export texte, recherche et régénération explicite d’une réponse (un nouvel appel peut être facturé). Les historiques ne sont jamais transférés d’un fournisseur à l’autre.
- **Dashboard** : **deux blocs par ligne**, en CSS tableau, sans Grid. Configuration des blocs visibles, choix d’une ville via Open-Meteo et raccourcis d’applications. Les blocs visibles sont regroupés par deux après modification.
- **VDM** : favoris et marquage déjà lu/non lu, filtre des textes déjà lus ; pas de vue dédiée aux textes hors connexion.
- **UNO** : reprise du dernier salon (si le serveur et l’identité de l’onglet existent encore), historique personnel et nombre de victoires reçues du serveur. Aucun classement mondial ni changement du moteur Cloudflare.
- **Sauvegardes** : préparation toutes les cinq minutes pendant que le navigateur est ouvert, désactivable dans Réglages. La copie sans identifiants reste en mémoire et peut être téléchargée après un appui. Sans API d’écriture de fichiers ni autorisation, le navigateur ne peut pas garantir une écriture automatique sur le disque. La date du dernier export demandé est affichée, sans prétendre confirmer son enregistrement réel.

Les nouvelles données sont intégrées au JSON portable existant. Corbeille, journal et conversations restent privés même sans identifiants. Le quota du navigateur reste une limite : conserver une copie externe. Les services réels et le matériel physique ne sont pas vérifiés par les tests simulés.
