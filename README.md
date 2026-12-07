# KoboInk OS — WebOS E-Ink ultra-léger (ES5 strict)

🌐 **Ouvrir sur votre liseuse Kobo :** **https://toto42perso-droid.github.io/kobo/** *(ou https://toto42perso-droid.github.io/kobo/site/)*

**KoboInk OS** est un WebOS minimaliste, réactif et autonome conçu spécifiquement pour le navigateur intégré des liseuses **Kobo eReader** (`AppleWebKit/538.1` sur Linux `armv7l`, écran E-Ink **1080 × 1440 px**, DPR 1).

## 17 Applications & Outils E-Ink intégrés

1. **Accueil / Lanceur (`js/apps/home.js`)** : Grille tactile grand format donnant accès à toutes les applications du système.
2. **Navigateur Web Texte E-Ink (`js/apps/browser.js`)** : Navigation Web sans `<iframe>`, conversion des pages en texte pur Noir & Blanc, suppression des pubs/images/scripts, résolution des liens cliquables, recherche DuckDuckGo Lite et favoris.
3. **Lecteur d'E-books (`js/apps/reader.js`)** : Import `.txt`, `.md`, `.html` ou collage direct, pagination automatique plein écran sans barre de défilement, tapotement gauche/droite, marque-page auto.
4. **Wikipédia E-Ink (`js/apps/wiki.js`)** : Encyclopédie Wikipédia francophone complète sans pub, article aléatoire et sauvegarde hors-ligne.
5. **Station Météo (`js/apps/weather.js`)** : Météo actuelle et prévisions 5 jours par ville (API Open-Meteo sans clé).
6. **Lecteur RSS / Atom (`js/apps/rss.js`)** : Lecture d'actualités sans images lourdes via `XMLHttpRequest` et proxy CORS configurable.
7. **Assistant IA (`js/apps/ai.js`)** : Client REST compatible OpenAI / Ollama via `XMLHttpRequest`.
8. **Bloc-notes rapide (`js/apps/notes.js`)** : Notes multiples sauvegardées instantanément dans `localStorage`.
9. **Liste de Tâches To-Do (`js/apps/todo.js`)** : Gestionnaire de tâches à grandes cases à cocher E-Ink.
10. **Calculatrice & Convertisseur (`js/apps/calc.js`)** : Pavé tactile large, évaluateur arithmétique Shunting-Yard sans `eval()`, historique et convertisseur d'unités.
11. **Horloge & Pomodoro (`js/apps/pomodoro.js`)** : Minuteur de concentration 25/50 min et horloge de bureau grand format.
12. **Carnet de Croquis (`js/apps/sketch.js`)** : Dessin tactile Noir & Blanc sur Canvas 2D sauvegardé dans `localStorage`.
13. **Jeu d'Échecs E-Ink (`js/apps/chess.js`)** : Échiquier `8×8` portrait Unicode, sélection double-tap, règles complètes, IA Minimax Alpha-Beta (niveaux 2 et 3) + mode 2 joueurs.
14. **Sudoku 9×9 (`js/apps/sudoku.js`)** : Générateur de grilles (Facile, Moyen, Difficile), détection des conflits et indices.
15. **Démineur E-Ink (`js/apps/mines.js`)** : Grille `9×9` adaptée au tactile avec sélecteur Creuser / Drapeau.
16. **Terminal & Chat WebSocket (`js/apps/terminal.js`)** : Client `WebSocket` natif + interpréteur de commandes locales (`/help`, `/status`, `/ls`, `/open`, `/refresh`).
17. **Moniteur Capteurs & Paramètres (`js/apps/sensors.js` & `js/apps/settings.js`)** : `Geolocation`, `DeviceOrientation`, `DeviceMotion`, jauge `localStorage`, taille de police globale (`S`, `M`, `L`, `XL`), Mode Nuit E-Ink et réinitialisation.
