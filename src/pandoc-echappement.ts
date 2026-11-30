// Échappement du texte de l'auteur avant de le confier au Markdown de Pandoc,
// pour qu'il ressorte tel qu'il a été écrit.

// Une ligne qui ouvrirait un bloc de Markdown (titre, citation, liste, fin
// de bloc) reste du texte.
export function escapeLine(text: string): string {
  return text
    .replace(/^(\s*)([#>+\-*]|:{3,})(?=\s|$)/, "$1\\$2")
    .replace(/^(\s*\d+)([.)])(?=\s|$)/, "$1\\$2");
}

// Les caractères qui ont un sens à l'intérieur d'une ligne (mise en valeur,
// liens, HTML, entités, exposants, indices, formules, citations) restent du
// texte : Pandoc accepte l'échappement de toute ponctuation ASCII.
export function escapeInline(text: string): string {
  return text.replace(/[\\*_`[\]<>&~^$@#]/g, "\\$&");
}
