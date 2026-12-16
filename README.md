# Ink OS — WebOS E-Ink léger

[Ouvrir le site](https://toto42perso-droid.github.io/kobo/) · [Entrée alternative](https://toto42perso-droid.github.io/kobo/site/)

Interface française pour liseuse (AppleWebKit/538.1, Linux ARMv7, écran cible 1080 × 1440). JavaScript applicatif ES5, XMLHttpRequest, aucun framework ni iframe. Le nom affiché est **Ink OS** ; les clés de stockage historiques sont conservées pour ne pas perdre les notes et réglages existants.

## Bureau, menu Démarrer et personnalisation

- **Accueil en dossiers** : Lire & s’informer, Internet & IA, Organisation, Loisirs et Système. Chaque dossier affiche son nombre d’applications. Les favoris sont des raccourcis distincts de la barre des tâches.
- **Organiser les dossiers** : créer jusqu’à 12 dossiers, les renommer, déplacer les applications avec des listes tactiles et choisir les favoris. Supprimer un dossier range ses applications dans le premier dossier restant, sans effacer leurs données. Le dernier dossier ne peut pas être supprimé.
- **Menu Démarrer** : toutes les applications classées selon les dossiers du bureau, recherche par nom ou dossier, accès aux réglages. Fermeture par le bouton Fermer, un appui à l’extérieur, Échap ou le lancement d’une application.
- **Barre des tâches dynamique** : seules les applications ouvertes pendant la session y figurent. Un appui les remet au premier plan ; X les ferme. La barre défile horizontalement lorsqu’elle est remplie. Bureau masque les applications sans les fermer. Chaque rechargement commence sur le bureau avec une barre vide, même si une ancienne version restaurait la dernière application.
- **Fermeture sans perte des brouillons** : les vues restent en mémoire jusqu’au rechargement. Les requêtes réseau en cours sont annulées, le minuteur est mis en pause et le terminal est déconnecté lorsqu’on les ferme ; simplement changer d’application ne les interrompt pas.
- **Personnalisation** : nom du bureau, tuiles ou liste, densité confortable ou compacte, police avec ou sans empattements, descriptions visibles ou masquées. La taille globale et le mode nuit restent disponibles. Les choix et l’organisation sont enregistrés localement. Rétablir l’apparence conserve les dossiers, favoris et données.
- Mise en page en flux classique, tableau CSS et éléments fixes ; zones tactiles d’au moins 60 px pour les nouveaux contrôles, sans animation ni dégradé.

## Changements fonctionnels

- **Actualités Frandroid** : source unique `https://www.frandroid.com/feed`. Le déploiement télécharge le flux officiel et produit `data/frandroid.json`, servi depuis le même domaine que l’application. Une tâche planifiée relance cette copie environ chaque heure (GitHub peut retarder ses tâches planifiées). À chaque ouverture ou appui sur Actualiser, le lecteur recharge la dernière copie disponible ; ce n’est pas du temps réel. La date de collecte reste affichée. En cas d’absence de la copie, deux relais publics sont essayés. La copie précédente reste lisible en cas d’échec. Les titres et résumés sont attribués à Frandroid, avec un lien vers l’article original.
- **Google IA** : la question est encodée dans un lien vers le Mode IA de Recherche Google (`udm=50`). L’ouverture quitte l’interface et dépend du compte, de la région et de la compatibilité du navigateur. Aucun scraping des réponses, cookie ni contournement des protections Google.
- **Google Gemini intégré (optionnel)** : une réponse peut aussi être demandée à l’API officielle `generateContent` par XHR. Ce service est distinct du Mode IA de Recherche Google. Saisir une clé Gemini et un modèle disponible sur son compte directement dans l’application, jamais dans le code ni le dépôt. La clé et la conversation restent en mémoire, non dans localStorage ; le bouton Effacer les supprime. Google peut appliquer quotas et facturation. La clé n’est pas transmise à un proxy tiers.
- **Météo** : une nouvelle requête Open-Meteo est envoyée à chaque ouverture pour la dernière ville enregistrée. Horodatage de l’actualisation, gestion des erreurs réseau et des délais, conservation de l’ancien bulletin en cas d’échec.
- **Web** : lecteur HTML avec repli de relais, correction des liens relatifs, solution de repli pour les anciens DOMParser et protection contre les réponses périmées. Le bouton **Ouvrir le site** donne toujours un accès natif sans relais. Les sites nécessitant du JavaScript moderne, une connexion ou un CAPTCHA ne sont pas compatibles avec le lecteur texte. Un site peut aussi refuser le relais. Les adresses consultées en lecture intégrée sont transmises aux relais publics indiqués ; ne pas utiliser ce mode pour des pages privées.
- **Cache des ressources** : les URL des fichiers CSS et JavaScript sont versionnées dans les deux entrées HTML. Modifier uniquement la query de l’adresse HTML ne suffit pas à renouveler les sous-ressources.

## Applications

Accueil, Web, lecteur TXT/Markdown/HTML, Wikipédia, météo, actualités Frandroid, Google IA, notes, tâches, calculatrice, minuteur, dessin, échecs, Sudoku, démineur, terminal WebSocket et capteurs, réglages (18 modules dont l’accueil).

Les services externes exigent une connexion et peuvent imposer leurs restrictions CORS/TLS. Le navigateur texte ne remplace pas un moteur Web moderne. GitHub Pages héberge uniquement des fichiers statiques : aucun serveur de scraping ni clé privée n’y est déployé.

## Développement et validation

```sh
npm ci
npm test
npm run check:es5
python3 -m http.server 8080 --bind 0.0.0.0
```

Les tests simulent les réponses réseau : météo à chaque ouverture, cache Frandroid, replis réseau, rendu sûr et liens du navigateur, accès Google, requête Gemini, démarrage des deux entrées, gestion des tâches, menu Démarrer, dossiers, favoris, fermeture des applications et persistance de la personnalisation. Ils ne remplacent pas une vérification sur l’appareil physique ni un test en direct des services tiers.

Pour générer une copie réelle du flux avec un accès réseau à Frandroid :

```sh
python3 scripts/frandroid.py data/frandroid.json
```

Le JSON généré et les dépendances ne sont pas versionnés. Le workflow Pages valide le code, génère le flux puis déploie l’artefact. Si la récupération du flux échoue après trois essais, le workflow échoue sans remplacer le site en ligne par une liste vide. Activer GitHub Pages avec **GitHub Actions** comme source de publication.
