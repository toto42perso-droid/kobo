# KoboInk OS — WebOS E-Ink ultra-léger (ES5 strict)

**KoboInk OS** est un WebOS minimaliste, réactif et autonome conçu spécifiquement pour le navigateur intégré des liseuses **Kobo eReader** (`AppleWebKit/538.1` sur Linux `armv7l`, écran E-Ink **1080 × 1440 px**, DPR 1).

## Accès direct depuis la liseuse Kobo

Une fois la Pull Request fusionnée sur `main` et GitHub Pages activé :
- **URL principale :** `https://toto42perso-droid.github.io/kobo/`
- **URL `/site/` :** `https://toto42perso-droid.github.io/kobo/site/`

## Caractéristiques techniques

- **100 % JavaScript ES5 strict** (`var`, `function`, `XMLHttpRequest`, `WebSocket`, `localStorage`) vérifié automatiquement par CI (`npx es-check es5 js/**/*.js`).
- **CSS3 WebKit 538.1 optimisé E-Ink** : zéro animation, zéro transition, zéro ombre portée, zéro dégradé, palette monochrome contrastée (`#000000`, `#FFFFFF`, `#333333`, `#CCCCCC`, `#EEEEEE`), zones tactiles larges (`≥ 60 × 60 px`).
- **Anti-ghosting intégré** : bouton **« Rafraîchir l'écran »** dans la barre supérieure (cycle d'inversion noir/blanc de 150 ms).

## Applications intégrées

1. **Lecteur d'E-books (`js/apps/reader.js`)** : Import `.txt`, `.md`, `.html` ou collage direct, pagination automatique plein écran sans barre de défilement, navigation par tapotement gauche/droite, marque-page automatique, réglage taille de police et marges.
2. **Assistant IA (`js/apps/ai.js`)** : Client REST compatible OpenAI / Ollama via `XMLHttpRequest`.
3. **Jeu d'Échecs E-Ink (`js/apps/chess.js`)** : Échiquier `8×8` portrait Unicode, sélection double-tap, règles complètes (roque, prise en passant, promotion, échec et mat, pat), IA Minimax Alpha-Beta (niveaux 2 et 3) et mode 2 joueurs.
4. **Bloc-notes rapide (`js/apps/notes.js`)** : Notes multiples sauvegardées instantanément dans `localStorage`.
5. **Calculatrice & Convertisseur (`js/apps/calc.js`)** : Pavé tactile large, évaluateur arithmétique Shunting-Yard sans `eval()`, historique et convertisseur d'unités.
6. **Lecteur RSS / Atom (`js/apps/rss.js`)** : Lecture d'actualités sans images lourdes via `XMLHttpRequest` et proxy CORS configurable.
7. **Terminal & Chat WebSocket (`js/apps/terminal.js`)** : Client `WebSocket` natif + interpréteur de commandes locales (`/help`, `/status`, `/ls`, `/open`, `/refresh`).
8. **Moniteur Capteurs & Système (`js/apps/sensors.js`)** : `Geolocation`, `DeviceOrientation`, `DeviceMotion`, `Gamepad` et jauge `localStorage`.
9. **Paramètres (`js/apps/settings.js`)** : Taille de police globale (`S`, `M`, `L`, `XL`), Mode Nuit E-Ink et réinitialisation complète.
