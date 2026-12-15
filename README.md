# Schreibdrang*

\* le besoin impérieux d'écrire

Schreibdrang est une app de bureau pour écrire de la fiction : roman, nouvelle, scénario, pièce de théâtre, et un format libre, sans structure imposée. Elle est francophone, elle n'utilise aucune IA, et c'est un logiciel libre, distribué sous licence GPL 3 ou ultérieure.

Ce dépôt contient le **prototype** : une version de travail qui sert à valider les choix techniques et l'identité visuelle. Ce n'est pas encore l'app.

## État du prototype

Version 0.0.47, testée uniquement sous Debian 12 et 13 (XFCE, X11). Des paquets pour Windows et macOS sont publiés, mais ils n'ont pas encore été essayés sur ces systèmes.

Ce qui fonctionne :

- **Écriture** d'un texte au format roman (chapitres en `#`, scènes en `##`), en Courier Prime, avec le compte des caractères et des mots.
- **Format scénario** (première étape) : écriture en Fountain avec la mise en page d'un scénario dans l'éditeur, saisie d'un dialogue par la touche Tab, coupures de page et numéros de page, une fiche par scène au cork board, export `.fountain` avec sa page de titre, export PDF à la mise en page standard (A4, Courier Prime, intitulés de scène en gras, italique et gras de Fountain), aux mêmes coupures de page que l'éditeur ; export Final Draft (`.fdx`) avec la page de titre de la couverture, et ouverture d'un `.fdx` comme nouveau scénario (la page de titre, les numéros de scène, les notes et les révisions de Final Draft ne sont pas repris).
- **Templates de scénario** : huit modèles de structure (trois actes, quatre actes, huit séquences, Save the Cat, voyage du héros, Truby, cinq actes, Kishōtenketsu), choisis à la création d'un scénario ou par Scénario > Modèle…, avec une longueur cible (110 pages par défaut, de 1 à 999). L'éditeur montre la consigne de chaque étape dans la marge de droite, en face de la page où elle commence, ou dans la page si la fenêtre est étroite ; Affichage > Afficher les consignes les masque. Le modèle est retenu pour chaque fichier, et son nom suit le format dans la barre. Les consignes ne font pas partie du texte et ne sont jamais exportées.
- **Format théâtre** : une pièce en actes (`# ACTE I`) et en scènes (`## Scène 1`), avec une liste des personnages facultative ; Tab, Entrée et « ( » guident la saisie du nom, de la réplique et de la didascalie ; un bandeau en haut de l'éditeur et le pied de page disent l'acte et la scène en cours. Au cork board, une colonne par acte ; la pièce est renumérotée après chaque déplacement, ou par Théâtre > Renuméroter les actes et les scènes. Export en PDF, Word et OpenDocument, en manuscrit (Courier Prime) ou en édition (EB Garamond, A4 ou A5).
- **Format nouvelle** : des scènes sans chapitres, avec un cork board d'une seule colonne.
- **Format du texte** : retenu pour chaque fichier ; demandé à l'ouverture d'un fichier `.md` ou `.txt` inconnu, et modifiable par Fichier > Format du texte…. Un fichier `.fountain` est toujours un scénario.
- **Import** d'un document Word (`.docx`), OpenDocument (`.odt`) ou RTF (`.rtf`) par « Ouvrir… » : il devient un nouveau texte en Markdown, le document d'origine n'est pas modifié.
- **Format page blanche** : un texte libre, d'un seul tenant, sans cork board, compté en feuillets de 1 500 signes : le pied de page donne le feuillet du curseur et le total, un repère numéroté marque chaque feuillet dans le texte. Fichier > Mise en page… règle son interligne et ses quatre marges, retenus pour chaque fichier, visibles à l'écran sur une feuille A4 et repris par les exports PDF, Word et OpenDocument. 
- **Cork board** : les scènes en fiches sur un fond en liège, à réordonner à la souris ou au clavier, d'un chapitre à l'autre.
- **Fichiers** : nouveau, ouvrir, enregistrer, enregistrer sous, et la liste des cinq derniers textes sur l'écran d'accueil.
- **Export** en PDF, Word (.docx), OpenDocument (.odt), RTF, EPUB, Markdown et texte brut. L'EPUB vaut pour tous les formats : une pièce y prend l'allure de l'édition, un scénario garde sa mise en page (colonne de dialogue, transitions à droite), avec leurs polices incluses. Le RTF est écrit par l'app elle-même, dans tous les formats (une pièce dans sa mise en page, un scénario ligne pour ligne comme son PDF) : il ne demande ni Pandoc ni XeLaTeX.
- **Chercher et remplacer** dans le texte, avec respect de la casse, mot entier et expression régulière.
- **Page de couverture d'un scénario**, en PDF : titre, un ou plusieurs auteurs avec leurs coordonnées, agent en option.
- **Correction** par Grammalecte, sur l'ordinateur et sans connexion : Correction > Vérifier (F7) relit la sélection ou tout le texte, en commençant par le passage affiché ; en option, le paragraphe en cours est relu pendant la frappe. Les remarques de grammaire, d'orthographe et de typographie sont soulignées en outremer, et une bulle propose les suggestions, Ignorer, Ignorer cette règle et l'ajout au dictionnaire du texte ou au dictionnaire personnel. F8 et Maj+F8 passent d'une remarque à l'autre. Correction > Utiliser l'apostrophe typographique remplace en une fois toutes les apostrophes droites du texte. Correction > Mettre en forme les nombres ordinaux écrit « 1er », « XIXe » en « 1ᵉʳ », « XIXᵉ », que les exports mettent en exposant.
- **Fiches personnage**, dans tous les formats sauf page blanche : un panneau à droite du texte, ouvert par Personnages > Liste des personnages (Ctrl+Maj+P) ou par un double-clic sur un nom. Les prénoms, noms et surnoms des fiches sont soulignés en pointillé dans le texte ; ils sont proposés pendant la frappe (Tab pour accepter) et acceptés par la correction. En roman et en nouvelle, un nom qui revient trois fois sans fiche est proposé dans le pied de page ; au théâtre et au scénario, chaque personnage qui parle sans fiche. Au théâtre, la liste en tête de pièce est tenue à jour à partir des fiches, le personnage qui parle le plus en premier, et une liste écrite à la main peut devenir des fiches. Au théâtre et au scénario, la fiche montre toutes les répliques du personnage. Quand on change un prénom, un nom ou un surnom, la fiche propose de le remplacer dans tout le texte, en une seule modification que Ctrl+Z annule.
- **Séries** : création d'une série de N épisodes, en scénario ou en feuilleton ; le panneau Série (Ctrl+Maj+E) liste, ouvre et renomme les épisodes ; les fiches personnage sont communes à tous les épisodes, et renommer un personnage le remplace dans tous les épisodes.
- **Paramètres** : thème clair ou sombre, police et taille du texte, apostrophe typographique (’) et espaces insécables à la frappe (avant ; ! ? : », après « et dans l'heure : 15 h 35), activées par défaut, écran affiché au lancement.
- **Plein écran**, barre de menu native, fenêtre « À propos ».

Ce qui n'existe pas encore : l'import et l'export Final Draft d'une série entière, les apparitions des personnages, les fiches de lieu, les notes, les objectifs d'écriture, l'historique des versions, la sauvegarde vers un cloud, l'import `.epub`.

## Comment installer

Les paquets se téléchargent sur la page des [publications](https://github.com/scriptor-pro/schreibdrang/releases), dans la rubrique « Assets » de la dernière version. Ils ne sont pas signés : Windows et macOS affichent un avertissement à la première ouverture.

Ce dont l'app a besoin (système, Pandoc et XeLaTeX selon les imports et les exports) est détaillé dans [requirements.md](requirements.md).

### Windows

1. Télécharger `schreibdrang-prototype_<version>_x64-setup.exe` (ou, au choix, le `.msi`).
2. L'ouvrir. Si Windows affiche « Windows a protégé votre ordinateur », cliquer sur « Informations complémentaires », puis « Exécuter quand même ».
3. Suivre l'installateur ; l'app apparaît ensuite dans le menu Démarrer.

Pour les exports, installer [Pandoc](https://pandoc.org/installing.html) et, pour le PDF, [MiKTeX](https://miktex.org/download). Avec `winget` :

```powershell
winget install JohnMacFarlane.Pandoc MiKTeX.MiKTeX
```

### macOS

1. Télécharger `schreibdrang-prototype_<version>_universal.dmg`, qui convient aux Mac à processeur Apple comme Intel.
2. L'ouvrir et faire glisser l'app dans le dossier Applications.
3. Ouvrir l'app. Si macOS la bloque : Réglages Système > Confidentialité et sécurité, puis « Ouvrir quand même » en bas de la page (macOS 15 et suivants). Sur les versions plus anciennes : clic droit sur l'app > Ouvrir > Ouvrir.

Pour les exports, installer [Pandoc](https://pandoc.org/installing.html) et, pour le PDF, [MacTeX](https://www.tug.org/mactex/). Avec [Homebrew](https://brew.sh/) :

```bash
brew install pandoc
brew install --cask mactex-no-gui
```

### Linux

Pour Debian, Ubuntu et leurs dérivées, télécharger `schreibdrang-prototype_<version>_amd64.deb`, puis :

```bash
sudo apt install ./schreibdrang-prototype_<version>_amd64.deb
```

Pour les autres distributions, télécharger `schreibdrang-prototype_<version>_amd64.AppImage`, la rendre exécutable et la lancer :

```bash
chmod +x schreibdrang-prototype_<version>_amd64.AppImage
./schreibdrang-prototype_<version>_amd64.AppImage
```

Pour les exports, installer Pandoc et XeLaTeX. Sous Debian :

```bash
sudo apt install pandoc texlive-xetex texlive-latex-extra texlive-lang-french lmodern texlive-fonts-recommended
```

`lmodern` et `texlive-fonts-recommended` ne sont que recommandés par ces paquets : les nommer évite un export PDF en échec (« `lmodern.sty` not found », police `pzdr` introuvable) quand `apt` est réglé pour ne pas installer les paquets recommandés. `texlive-lang-french` apporte la césure française : sans lui, le PDF n'a aucune coupure de mot, et les lignes justifiées s'espacent mal ou débordent.

Pour compiler le prototype soi-même, voir [Prérequis](#prérequis) et [Compiler et lancer](#compiler-et-lancer) ci-dessous.

### Les fiches d'un texte

Les fiches d'un texte sont rangées à côté de lui, dans un fichier du même nom terminé par `.fiches.json` (`mon-roman.md` → `mon-roman.fiches.json`) : pour copier un texte, copiez les deux fichiers.

## Prérequis

- [Node.js](https://nodejs.org/) 24 ou plus récent (les tests s'appuient sur l'exécution directe du TypeScript).
- [Rust](https://www.rust-lang.org/) et les [dépendances système de Tauri 2](https://tauri.app/start/prerequisites/) (sous Debian : WebKitGTK 4.1 et ses bibliothèques de développement).
- Pour l'export : [pandoc](https://pandoc.org/) et, pour le PDF et la page de couverture, XeLaTeX.

## Compiler et lancer

```bash
npm install
npm run tauri -- build --debug --no-bundle
./src-tauri/target/debug/schreibdrang-prototype
```

Pour travailler sur l'interface avec rechargement à chaud :

```bash
npm run tauri dev
```

## Contrôles

```bash
npm test                          # réglages, textes récents, découpage en scènes
npx tsc --noEmit                  # types
python3 scripts/check-identite.py # identité visuelle
```

L'EPUB se contrôle avec [EPUBCheck](https://www.w3.org/publishing/epubcheck/) (paquet Debian `epubcheck`), Pandoc et [Bun](https://bun.sh/) : le test suivant exporte un roman, deux pièces et quatre scénarios d'essai (`tests/epub/`) et les passe à EPUBCheck.

```bash
cargo test --manifest-path src-tauri/Cargo.toml -- --ignored epub
```

Le dernier script vérifie que la feuille de style respecte l'identité visuelle : couleurs de la palette aux valeurs exactes, contrastes d'au moins 4,5, aucun arrondi, aucune ombre, aucune animation, aucun texte sous 13 px, aucune ressource chargée depuis le réseau.

## Organisation du code

| Chemin | Rôle |
|---|---|
| `index.html` | la page : barre, accueil, vues, boîtes de dialogue |
| `src/main.ts` | lancement : accueil complété tout de suite, puis chargement de l'app |
| `src/app.ts` | éditeur, cork board, fichiers, export, dialogues, actions du menu |
| `src/home.ts` | liste des textes récents de l'accueil |
| `src/settings.ts` | réglages : valeurs, validation, stockage |
| `src/recents.ts` | liste des textes récents |
| `src/cover.ts` | page de couverture d'un scénario, page de titre Fountain |
| `src/fdx.ts` | scénario Final Draft (`.fdx`) : export et import |
| `src/fountain.ts` | scénario en Fountain : nature des lignes, découpage en scènes |
| `src/pagination.ts` | découpage d'un scénario en pages, d'un texte page blanche en feuillets |
| `src/dates.ts` | dates en toutes lettres, message d'enregistrement |
| `src/miseenpage.ts` | interligne et marges d'un texte page blanche, retenus pour chaque fichier |
| `src/textes.ts` | format, modèle et longueur cible retenus pour chaque fichier, nature d'un fichier d'après son extension |
| `src/templates.ts` | modèles de scénario : page de chaque étape, consignes à montrer |
| `src/consignes.ts` | les huit modèles et leurs 91 consignes |
| `src/outline.ts` | découpage du texte en chapitres et en scènes, pour le cork board |
| `src/icons.ts` | pictogrammes |
| `src/styles.css` | polices embarquées, couleurs, thèmes, toutes les règles |
| `src-tauri/src/lib.rs` | menu natif, lecture et écriture des fichiers, export, polices installées |
| `src/correction/` | correction : passages à relire, remarques, dictionnaires, client du moteur, soulignement et bulle |
| `public/correction/worker.js` | le worker qui fait tourner Grammalecte |
| `public/grammalecte/` | Grammalecte 2.3.0, embarqué |
| `src/fiches.ts` | fiche personnage et fichier `.fiches.json` |
| `src/fiches-noms.ts` | noms des fiches dans le texte, autocomplétion |
| `src/fiches-detection.ts` | noms qui ressemblent à un personnage, personnages qui parlent, répliques |
| `src/fiches-theatre.ts` | liste des personnages en tête de pièce |
| `src/fiches-editeur.ts` | noms soulignés, double-clic, autocomplétion et protection de la liste dans l'éditeur |
| `src/fiches-panneau.ts` | panneau des personnages |
| `src/theatre*.ts` | format théâtre : nature des lignes, renumérotation, saisie, éditeur, traduction pour Pandoc, choix d'export retenus |
| `src/scenario-pandoc.ts`, `src/pandoc-echappement.ts` | traduction d'un scénario pour l'EPUB ; échappement du texte pour Pandoc |
| `src-tauri/resources/epub-*.css` | feuilles de style de l'EPUB d'une pièce et d'un scénario |
| `scripts/essais-epub.ts` | prépare le jeu d'essai du contrôle EPUBCheck |
| `scripts/make-theatre-models.py` | fabrique les modèles Word et OpenDocument des trois mises en page d'une pièce |
| `src-tauri/resources/theatre.lua` | filtre Pandoc du PDF d'une pièce |
| `scripts/fetch-grammalecte.py` | télécharge Grammalecte et vérifie son empreinte |
| `scripts/fetch-fonts.py` | télécharge les polices embarquées depuis fonts.bunny.net |
| `scripts/make-icon.py` | dessine l'icône de l'app |
| `scripts/make-cork.py` | dessine le grain du liège du cork board |
| `scripts/installer-lanceur.sh` | installe un lanceur et les icônes pour l'utilisateur |
| `scripts/check-identite.py` | contrôle de l'identité visuelle |
| `tests/` | tests des réglages, des textes récents, du découpage et des modèles de scénario |

## Identité visuelle

L'interface suit le modernisme typographique : noir, blanc et un seul bleu outremer, des angles droits, des filets, aucune ombre. Seul le cork board s'en écarte, avec son fond en liège. Elle s'applique selon deux régimes : affirmée là où l'on choisit et organise (accueil, cork board, boîtes de dialogue), calme là où l'on écrit (éditeur et plein écran). Elle existe en thème clair et en thème sombre, et vise la conformité à WCAG 2.2 niveau AA et au RGAA.

Les polices, les pictogrammes et le correcteur sont embarqués dans l'app : rien n'est chargé depuis le réseau à l'exécution.

## Pile technique

[Tauri 2](https://tauri.app/) (Rust), TypeScript, [CodeMirror 6](https://codemirror.net/), [Vite](https://vite.dev/).

## Licence

Schreibdrang est un logiciel libre, distribué sous la licence publique générale GNU, version 3 ou toute version ultérieure (GPL 3 ou ultérieure). Le texte complet de la licence se trouve dans le fichier [`LICENSE`](LICENSE).

Composants tiers embarqués, sous leurs propres licences :

- [Jost*](https://indestructibletype.com/Jost.html), police de l'interface : SIL Open Font License 1.1.
- [Courier Prime](https://quoteunquoteapps.com/courierprime/), police du texte : SIL Open Font License 1.1.
- [Literata](https://github.com/googlefonts/literata), police des exports : SIL Open Font License 1.1.
- [EB Garamond](https://github.com/octaviopardo/EBGaramond12), police de l'édition d'une pièce : SIL Open Font License 1.1.
- [Lucide](https://lucide.dev/), pictogrammes : licence ISC.
- [Grammalecte](https://grammalecte.net/) 2.3.0, par Olivier R., correction : licence GPL 3. Tant qu'il en fait partie, l'app est de fait distribuée sous GPL 3.
