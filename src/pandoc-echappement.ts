// Échappement du texte de l'auteur avant de le confier au Markdown de Pandoc,
// pour qu'il ressorte tel qu'il a été écrit.

// Une ligne qui ouvrirait un bloc de Markdown reste du texte : titre,
// citation, liste (à puces, numérotée en chiffres, en lettres, en romains ou
// entre parenthèses), fin de bloc, bloc de lignes (« | »), définition (« : »,
// « ~ »), et ligne de « = » ou de « - » qui soulignerait la précédente pour
// en faire un titre, ou tracerait un filet.
export function escapeLine(text: string): string {
  if (/^\s*[-=_*+](?:[-=_*+]|\s)*$/.test(text) && !/^\s*[-*+]\s*$/.test(text)) {
    return text.replace(/^(\s*)(\S)/, "$1\\$2");
  }
  return text
    .replace(/^(\s*)([#>+\-*|:~]|:{3,})(?=\s|$)/, "$1\\$2")
    .replace(/^(\s*\(?(?:\d+|[A-Za-z]|[ivxlcdm]+|[IVXLCDM]+|#|@\w*))([.)])(?=\s|$)/, "$1\\$2");
}

// Les caractères qui ont un sens à l'intérieur d'une ligne (mise en valeur,
// liens, HTML, entités, exposants, indices, formules, citations) restent du
// texte : Pandoc accepte l'échappement de toute ponctuation ASCII.
export function escapeInline(text: string): string {
  return text.replace(/[\\*_`[\]<>&~^$@#]/g, "\\$&");
}
