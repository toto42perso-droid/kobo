# Applications Workers — installation

Les interfaces ES5 sont intégrées à Ink OS, sans iframe, sons, SDK ou relais public.
Le site statique **ne déploie pas vos Workers Cloudflare**. Leur mise à jour ci-dessous
est indispensable pour UNO uniquement. VDM a déjà les en-têtes CORS dans le code fourni.
Le Dashboard est désormais autonome et ne nécessite aucun déploiement Cloudflare.
Les services réels n'ont pas pu être interrogés depuis cet environnement (accès sortant
limité) ; les tests emploient des réponses simulées d'après vos contrats d'API.

## Infini UNO

Worker existant : `https://infiniuno.toto42perso.workers.dev`.

1. Gardez votre code original et les exports `Lobby` / `GameRoom`, les bindings
   `LOBBY` / `GAME_ROOM`, leurs classes et migrations Durable Objects existantes.
2. Ajoutez le module `workers/uno-adapter.mjs` au projet Cloudflare sous le même nom
   (ou `uno-adapter.mjs` à côté du fichier principal).
3. Au début du fichier principal, ajoutez :

   ```js
   import { withInkCors } from './uno-adapter.mjs';
   ```

4. Remplacez uniquement le début du dernier export :

   ```js
   // Avant : export default { async fetch(request, env) {
   const originalWorker = { async fetch(request, env) {
     // ... votre fonction fetch existante, inchangée ...
   } };
   export default withInkCors(originalWorker);
   ```

5. Déployez ce projet sur le Worker UNO existant. Ne remplacez pas tout le moteur
   par le seul adaptateur et ne recréez pas ses Durable Objects.

L'adaptateur autorise les requêtes XHR `/api/rooms` depuis l'origine exacte
`https://toto42perso-droid.github.io`, les pré-vols OPTIONS, et ajoute
`POST /api/player` pour générer une identité aléatoire sûre côté serveur. Ce dernier
évite tout recours à `crypto.randomUUID` ou à un identifiant prévisible sur la liseuse.
L'identité est conservée uniquement dans `sessionStorage` : ne pas la partager,
elle permet de reprendre la main d'un joueur. Les liens d'invitation n'en contiennent pas.
Si le stockage temporaire est indisponible, le joueur ne survit qu'à la page actuelle.
L'origine WebSocket est vérifiée ; le moteur de jeu et ses messages ne sont pas modifiés.
Les règles de jeu et l'autorité des paramètres de salon restent celles du moteur fourni.

Ink OS propose 1–10 humains et 0–4 IA (au moins 2 participants), les difficultés
aléatoire/simple/dure, le choix 7/53 cartes, les jokers et leurs couleurs textuelles,
les invitations par code/lien et la reprise après changement d'application.
La partie et les mains restent sur le Worker, pas dans une sauvegarde JSON du site.
Le code du salon et les préférences sont mémorisés ; recharger dans le même onglet
peut reprendre le joueur. La fermeture de l'onglet, l'expiration du salon ou une perte
côté Worker ne peuvent pas être restaurées par le stockage du site.
Trois tentatives de reconnexion au maximum ; jamais de rejeu automatique des coups.
Les navigateurs sans WebSocket ne peuvent pas utiliser le moteur multijoueur fourni.

## VDM

Worker : `https://vdm.toto42perso.workers.dev` ; aucun changement nécessaire au
contrat fourni. Ink OS appelle `GET /api` et `GET /api?q=mot`, lit `{vdms:[{text,url}]}`,
retire les doublons et affiche les textes comme des nœuds texte (pas de HTML importé).
Les sources sont limitées aux articles HTTPS de `www.viedemerde.fr`.
La recherche tire plusieurs lots aléatoires : elle n'est pas exhaustive et peut
prendre du temps. « Charger la suite » remplace le défilement infini gourmand en
rafraîchissements. Les textes chargés et le brouillon de recherche sont sauvegardés
localement et inclus dans les exports du site (sous réserve du quota).

## Dashboard autonome (aucune installation Cloudflare)

L’application ne contacte plus `https://hey.toto42perso.workers.dev`. Son adaptation
est faite **dans le client ES5** :

- Heure/date et progression : calculées depuis l’horloge de l’appareil, sans réseau,
  sans Intl ni SDK. Heure de Paris selon les règles européennes actuelles : UTC+1
  en hiver, UTC+2 entre les derniers dimanches de mars et octobre à 01:00 UTC.
  L’horloge de l’appareil doit être à la bonne date. Une future modification des
  règles de changement d’heure nécessiterait une mise à jour du calcul.
- Météo : XHR directe vers `https://api.open-meteo.com/v1/forecast`, coordonnées
  fixes 45.642 / 4.686, précipitations actuelles, `is_day`, lever/coucher du soleil.
- Bitcoin : XHR directe vers `https://api.coinbase.com/v2/prices/BTC-EUR/spot`,
  cotation spot BTC/EUR publique, sans jeton ni cookie et sans relais.
- Horoscope/FPS et requêtes chaque seconde : absents. Heure/BTC à la minute,
  météo toutes les dix minutes et à l’ouverture, actualisation manuelle possible.
- Cache horodaté conservé en cas d’erreur, aucune fausse valeur à zéro. Requêtes
  annulées et minuterie arrêtée quand l’application est masquée ou fermée.
- Batterie uniquement si une ancienne API synchrone existe ; latence de requête HTTP,
  pas de mesure ICMP.

Aucun compte ni secret requis. L’API Coinbase reçoit uniquement la paire BTC/EUR ;
Open-Meteo reçoit les coordonnées fixes ci-dessus. Le fournisseur voit l’adresse IP
comme pour toute requête directe. La liseuse doit accepter leur TLS/CORS.
Les API publiques peuvent limiter les requêtes ou être indisponibles. Les tests sont
simulés : leur accessibilité en direct et sur l’appareil physique reste à vérifier.

Le module serveur `workers/dashboard-api.mjs` est conservé pour les usages autonomes
existants ; il n’est plus nécessaire ni appelé par Ink OS. Le déployer reste optionnel
et remplacerait la page d’origine du Worker : ne pas le faire pour cette adaptation.

## Validation après déploiement des Workers

- Ouvrir le site Ink OS sur Chrome, puis sur la liseuse. Une erreur réseau XHR
  peut être du CORS, TLS ou réseau : le site ne prétend pas distinguer ces causes.
- UNO : créer une partie 1 humain + 1 IA, démarrer, jouer, piocher, choisir une
  couleur, quitter l'application et revenir. Inviter un autre onglet avec le code.
- VDM : charger, rechercher, ajouter un lot, fermer/recharger pour vérifier le cache.
- Dashboard : vérifier l’heure en hiver/été, les relevés Open-Meteo/Coinbase, les erreurs réseau et le cache hors ligne.
- Vérifier les exports/imports dans Réglages sans effacer les données existantes.

Ces opérations sur vos Workers ne peuvent pas être faites avec la connexion GitHub.
Aucun identifiant Cloudflare n'est demandé dans la conversation.
