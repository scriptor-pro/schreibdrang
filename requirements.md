# Ce qu'il faut pour utiliser Schreibdrang

Schreibdrang s'installe seul et sert à écrire sans rien d'autre. Seuls certains imports et exports demandent deux programmes libres en plus : **Pandoc** et une **distribution TeX** (XeLaTeX). L'app ne les fournit pas encore.

## L'ordinateur

| Système | Paquet à télécharger | État |
|---|---|---|
| Windows 10 ou 11, 64 bits | `…_x64-setup.exe` ou `.msi` | Paquet publié, pas encore essayé |
| macOS (processeur Apple ou Intel) | `…_universal.dmg` | Paquet publié, pas encore essayé |
| Debian, Ubuntu et dérivées, 64 bits | `…_amd64.deb` | Testé sous Debian 12 et 13 |
| Autres Linux, 64 bits | `…_amd64.AppImage` | Pas encore essayé |

Le moteur d'affichage vient du système : WebView2 sous Windows (déjà présent sous Windows 11 ; l'installateur le télécharge au besoin), WebKit sous macOS, WebKitGTK 4.1 sous Linux (le paquet `.deb` l'installe).

Aucune connexion n'est nécessaire : la correction (Grammalecte) et les polices (Courier Prime, EB Garamond) sont fournies avec l'app.

## Selon ce qu'on fait

| Action | Ce qu'il faut en plus |
|---|---|
| Écrire, cork board, fiches personnage, correction | Rien |
| Ouvrir un fichier `.md`, `.txt` ou `.fountain` | Rien |
| Exporter en Markdown (`.md`) ou Fountain (`.fountain`) | Rien |
| Exporter en RTF (`.rtf`), tous formats | Rien |
| Importer un document Word, OpenDocument ou RTF | Pandoc |
| Exporter en texte brut, Word (`.docx`), OpenDocument (`.odt`) | Pandoc |
| Exporter en EPUB (`.epub`) | Pandoc (version 3.0 ou plus récente pour une pièce et un scénario) |
| Exporter en PDF un roman, une nouvelle, une page blanche ou une pièce | Pandoc et XeLaTeX |
| Exporter en PDF un scénario ou sa page de couverture | XeLaTeX |

## Installer Pandoc et XeLaTeX

### Windows

[Pandoc](https://pandoc.org/installing.html) et, pour le PDF, [MiKTeX](https://miktex.org/download). Avec `winget` :

```powershell
winget install JohnMacFarlane.Pandoc MiKTeX.MiKTeX
```

MiKTeX télécharge à la demande les extensions qui lui manquent : le premier export PDF peut être lent, ou demander une confirmation.

### macOS

[Pandoc](https://pandoc.org/installing.html) et, pour le PDF, [MacTeX](https://www.tug.org/mactex/) (plusieurs Go). Avec [Homebrew](https://brew.sh/) :

```bash
brew install pandoc
brew install --cask mactex-no-gui
```

### Debian, Ubuntu et dérivées

```bash
sudo apt install pandoc texlive-xetex texlive-latex-extra texlive-lang-french lmodern texlive-fonts-recommended
```

Environ 300 Mo. `lmodern` et `texlive-fonts-recommended` doivent être nommés : sans eux, l'export PDF échoue (« `lmodern.sty` not found », police `pzdr` introuvable) quand `apt` est réglé pour ne pas installer les paquets recommandés.

`texlive-lang-french` apporte la césure française. Sans lui, l'export PDF réussit quand même, mais sans aucune coupure de mot : les lignes justifiées s'espacent mal ou débordent dans la marge.

Pandoc 3.0 ou plus récent est nécessaire pour l'EPUB d'une pièce ou d'un scénario. Debian 13 et Ubuntu 24.04 l'ont ; Debian 12 et Ubuntu 22.04 fournissent une version plus ancienne : prendre alors le paquet `.deb` de [pandoc.org](https://pandoc.org/installing.html).

## Vérifier l'installation

Dans un terminal, chaque commande doit afficher un numéro de version :

```bash
pandoc --version
xelatex --version
```

Si l'app dit « XeLaTeX est introuvable sur ce système », XeLaTeX n'est pas installé, ou l'app a été lancée avant son installation : la fermer et la rouvrir.

## Pour compiler l'app soi-même

Voir « Prérequis » dans le [README](README.md) : Node.js 24 ou plus récent, Rust et les dépendances système de Tauri 2.
