# Applications Workers — installation

Les interfaces ES5 sont intégrées à Ink OS, sans iframe, sons, SDK ou relais public.
Le site statique **ne déploie pas vos Workers Cloudflare**. Leur mise à jour ci-dessous
est indispensable pour UNO et Dashboard. VDM a déjà les en-têtes CORS dans le code fourni.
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

## Dashboard

Worker : `https://hey.toto42perso.workers.dev`.

Déployez **`workers/dashboard-api.mjs` comme fichier principal de ce Worker**.
Il remplace sa page Dashboard d'origine par une API avec une indication vers Ink OS.
Si vous souhaitez garder l'ancienne page autonome, conservez une copie avant de
remplacer le Worker, ou adaptez son fallback pour continuer à servir votre `html()`.
Aucun secret ni binding requis. Le code serveur moderne reste côté Cloudflare ;
il n'est jamais chargé sur la liseuse.

Les routes sont `/time`, `/weather`, `/btc` avec CORS limité à l'origine Ink OS.
Corrections : heure Europe/Paris via la base de fuseaux (pas de décalage +2 fixe),
précipitations **actuelles** (pas la première heure du tableau), `is_day` explicite,
erreurs signalées par 502 sans faux prix ni fausse température à zéro.
Coordonnées inchangées : 45.642 / 4.686. Le prix est BTC/EUR sur Binance ; ce service
peut être indisponible selon les restrictions de sa source.

L'heure/BTC se rafraîchissent au plus toutes les minutes, la météo toutes les dix
minutes et à l'ouverture. « Actualiser » permet une action manuelle. Les requêtes et
minuteries sont arrêtées lorsque l'application est masquée ou fermée. Les relevés
mis en cache sont horodatés et restent disponibles après échec réseau. La batterie
n'est affichée que si une API synchrone ancienne est disponible, sinon « Non exposée ».
La latence est celle d'une requête complète, pas une mesure ICMP. Aucun faux FPS.

## Validation après déploiement des Workers

- Ouvrir le site Ink OS sur Chrome, puis sur la liseuse. Une erreur réseau XHR
  peut être du CORS, TLS ou réseau : le site ne prétend pas distinguer ces causes.
- UNO : créer une partie 1 humain + 1 IA, démarrer, jouer, piocher, choisir une
  couleur, quitter l'application et revenir. Inviter un autre onglet avec le code.
- VDM : charger, rechercher, ajouter un lot, fermer/recharger pour vérifier le cache.
- Dashboard : vérifier `/time` en hiver/été, les relevés et les erreurs source.
- Vérifier les exports/imports dans Réglages sans effacer les données existantes.

Ces opérations sur vos Workers ne peuvent pas être faites avec la connexion GitHub.
Aucun identifiant Cloudflare n'est demandé dans la conversation.
