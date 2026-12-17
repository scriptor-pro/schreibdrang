use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::menu::{CheckMenuItemBuilder, Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow, Wry};

// Fichiers nécessaires à l'export, embarqués dans l'exécutable : les modèles
// Word et OpenDocument réglés sur Literata, en A4 avec des marges de 2,5 cm,
// la police elle-même pour le PDF, et Courier Prime pour la couverture et le
// PDF d'un scénario ; et, pour le théâtre, le filtre du PDF, les modèles de ses
// trois mises en page et EB Garamond.
// Filtre Pandoc du PDF d'une pièce de théâtre.
const THEATRE_FILTER: &str = include_str!("../resources/theatre.lua");

const RESOURCES: [(&str, &[u8]); 23] = [
    ("reference.docx", include_bytes!("../resources/reference.docx")),
    ("reference.odt", include_bytes!("../resources/reference.odt")),
    (
        "fonts/Literata-Regular.ttf",
        include_bytes!("../resources/fonts/Literata-Regular.ttf"),
    ),
    (
        "fonts/Literata-Italic.ttf",
        include_bytes!("../resources/fonts/Literata-Italic.ttf"),
    ),
    (
        "fonts/Literata-Bold.ttf",
        include_bytes!("../resources/fonts/Literata-Bold.ttf"),
    ),
    (
        "fonts/Literata-BoldItalic.ttf",
        include_bytes!("../resources/fonts/Literata-BoldItalic.ttf"),
    ),
    (
        "fonts/CourierPrime-Regular.ttf",
        include_bytes!("../resources/fonts/CourierPrime-Regular.ttf"),
    ),
    (
        "fonts/CourierPrime-Bold.ttf",
        include_bytes!("../resources/fonts/CourierPrime-Bold.ttf"),
    ),
    (
        "fonts/CourierPrime-Italic.ttf",
        include_bytes!("../resources/fonts/CourierPrime-Italic.ttf"),
    ),
    (
        "fonts/CourierPrime-BoldItalic.ttf",
        include_bytes!("../resources/fonts/CourierPrime-BoldItalic.ttf"),
    ),
    ("theatre.lua", THEATRE_FILTER.as_bytes()),
    ("theatre-manuscrit.docx", include_bytes!("../resources/theatre-manuscrit.docx")),
    ("theatre-manuscrit.odt", include_bytes!("../resources/theatre-manuscrit.odt")),
    ("theatre-edition-a4.docx", include_bytes!("../resources/theatre-edition-a4.docx")),
    ("theatre-edition-a4.odt", include_bytes!("../resources/theatre-edition-a4.odt")),
    ("theatre-edition-a5.docx", include_bytes!("../resources/theatre-edition-a5.docx")),
    ("theatre-edition-a5.odt", include_bytes!("../resources/theatre-edition-a5.odt")),
    (
        "fonts/EBGaramond-Regular.ttf",
        include_bytes!("../resources/fonts/EBGaramond-Regular.ttf"),
    ),
    (
        "fonts/EBGaramond-Italic.ttf",
        include_bytes!("../resources/fonts/EBGaramond-Italic.ttf"),
    ),
    (
        "fonts/EBGaramond-Bold.ttf",
        include_bytes!("../resources/fonts/EBGaramond-Bold.ttf"),
    ),
    (
        "fonts/EBGaramond-BoldItalic.ttf",
        include_bytes!("../resources/fonts/EBGaramond-BoldItalic.ttf"),
    ),
    ("epub-piece.css", include_bytes!("../resources/epub-piece.css")),
    ("epub-scenario.css", include_bytes!("../resources/epub-scenario.css")),
];

/// Copie les fichiers embarqués dans un dossier temporaire, où Pandoc peut les lire.
fn resources_dir() -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join(concat!("schreibdrang-prototype-", env!("CARGO_PKG_VERSION")));
    fs::create_dir_all(dir.join("fonts")).map_err(|e| e.to_string())?;
    for (name, bytes) in RESOURCES {
        fs::write(dir.join(name), bytes).map_err(|e| e.to_string())?;
    }
    Ok(dir)
}

fn run_pandoc(markdown: &str, output: &Path, args: &[String]) -> Result<(), String> {
    let mut child = Command::new("pandoc")
        // « -smart » : le texte est exporté tel qu'il a été saisi, sans
        // remplacement automatique des apostrophes ou des tirets.
        .args(["--from", "markdown-smart", "--output"])
        .arg(output)
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Pandoc est introuvable sur ce système ({e})."))?;

    child
        .stdin
        .take()
        .expect("stdin is piped")
        .write_all(markdown.as_bytes())
        .map_err(|e| e.to_string())?;

    let result = child.wait_with_output().map_err(|e| e.to_string())?;
    if result.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&result.stderr).trim().to_string())
    }
}

/// Mise en page d'un texte vanilla : l'interligne, en nombre de lignes, et les
/// quatre marges, en centimètres.
#[derive(serde::Deserialize, Clone, Copy)]
struct Layout {
    spacing: f64,
    top: f64,
    bottom: f64,
    left: f64,
    right: f64,
}

/// Un nombre au dixième, sans zéro inutile : « 2.5 », « 3 ».
fn tenths(value: f64) -> String {
    let text = format!("{value:.1}");
    text.strip_suffix(".0").unwrap_or(&text).to_string()
}

/// Les variables de Pandoc qui donnent au PDF ses marges et son interligne.
fn pdf_layout(layout: Option<Layout>) -> Vec<String> {
    match layout {
        None => vec!["geometry:margin=2.5cm".to_string()],
        Some(layout) => vec![
            format!(
                "geometry:top={}cm,bottom={}cm,left={}cm,right={}cm",
                tenths(layout.top),
                tenths(layout.bottom),
                tenths(layout.left),
                tenths(layout.right)
            ),
            format!("linestretch={}", tenths(layout.spacing)),
        ],
    }
}

/// Une longueur en vingtièmes de point, l'unité de Word.
fn twips(cm: f64) -> i64 {
    (cm * 1440.0 / 2.54).round() as i64
}

/// Insère ce texte juste après le premier `anchor` qui suit `after`.
fn insert_after(xml: &str, after: &str, anchor: &str, text: &str) -> Result<String, String> {
    let from = xml.find(after).ok_or_else(|| format!("Modèle de document inattendu : « {after} » est introuvable."))?;
    let at = xml[from..]
        .find(anchor)
        .ok_or_else(|| format!("Modèle de document inattendu : « {anchor} » est introuvable."))?
        + from
        + anchor.len();
    Ok(format!("{}{}{}", &xml[..at], text, &xml[at..]))
}

/// Remplace la valeur d'un attribut, dans la balise qui commence à `from`.
fn set_attribute(xml: &mut String, from: usize, name: &str, value: &str) -> Result<(), String> {
    let missing = || format!("Modèle de document inattendu : « {name} » est introuvable.");
    let end = xml[from..].find('>').ok_or_else(missing)? + from;
    let start = xml[from..end].find(&format!("{name}=\"")).ok_or_else(missing)? + from + name.len() + 2;
    let stop = xml[start..].find('"').ok_or_else(missing)? + start;
    xml.replace_range(start..stop, value);
    Ok(())
}

/// Le corps du modèle Word, avec les marges : la feuille est déjà en A4.
fn docx_document(xml: &str, layout: Layout) -> Result<String, String> {
    let mut xml = xml.to_string();
    let margins = xml.find("<w:pgMar ").ok_or("Modèle Word inattendu : les marges sont introuvables.")?;
    for (name, cm) in [("w:top", layout.top), ("w:right", layout.right), ("w:bottom", layout.bottom), ("w:left", layout.left)] {
        set_attribute(&mut xml, margins, name, &twips(cm).to_string())?;
    }
    Ok(xml)
}

/// Les styles du modèle Word, avec l'interligne : 240 pour une ligne.
fn docx_styles(xml: &str, layout: Layout) -> Result<String, String> {
    let line = (layout.spacing * 240.0).round() as i64;
    insert_after(xml, "<w:pPrDefault>", "<w:spacing ", &format!(r#"w:line="{line}" w:lineRule="auto" "#))
}

/// Les styles du modèle OpenDocument, avec une feuille A4, ses marges et
/// l'interligne.
fn odt_styles(xml: &str, layout: Layout) -> Result<String, String> {
    let mut xml = insert_after(
        xml,
        r#"<style:default-style style:family="paragraph">"#,
        "<style:paragraph-properties ",
        &format!(r#"fo:line-height="{}%" "#, (layout.spacing * 100.0).round() as i64),
    )?;
    let page = xml
        .find("<style:page-layout-properties ")
        .ok_or("Modèle OpenDocument inattendu : la page est introuvable.")?;
    let cm = |value: f64| format!("{}cm", tenths(value));
    for (name, value) in [
        ("fo:page-width", "21cm".to_string()),
        ("fo:page-height", "29.7cm".to_string()),
        ("fo:margin-top", cm(layout.top)),
        ("fo:margin-bottom", cm(layout.bottom)),
        ("fo:margin-left", cm(layout.left)),
        ("fo:margin-right", cm(layout.right)),
    ] {
        set_attribute(&mut xml, page, name, &value)?;
    }
    Ok(xml)
}

/// Copie un modèle Word ou OpenDocument en lui donnant cette mise en page. Les
/// autres fichiers de l'archive sont repris tels quels, dans le même ordre.
fn reference_with_layout(source: &Path, target: &Path, layout: Layout) -> Result<(), String> {
    let text = |e: zip::result::ZipError| e.to_string();
    let mut archive = zip::ZipArchive::new(fs::File::open(source).map_err(|e| e.to_string())?).map_err(text)?;
    let mut writer = zip::ZipWriter::new(fs::File::create(target).map_err(|e| e.to_string())?);
    for index in 0..archive.len() {
        let name = archive.by_index_raw(index).map_err(text)?.name().to_string();
        let patch: Option<fn(&str, Layout) -> Result<String, String>> = match name.as_str() {
            "word/document.xml" => Some(docx_document),
            "word/styles.xml" => Some(docx_styles),
            "styles.xml" => Some(odt_styles),
            _ => None,
        };
        match patch {
            Some(patch) => {
                let mut xml = String::new();
                std::io::Read::read_to_string(&mut archive.by_index(index).map_err(text)?, &mut xml).map_err(|e| e.to_string())?;
                writer
                    .start_file(name, zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated))
                    .map_err(text)?;
                writer.write_all(patch(&xml, layout)?.as_bytes()).map_err(|e| e.to_string())?;
            }
            None => writer.raw_copy_file(archive.by_index_raw(index).map_err(text)?).map_err(text)?,
        }
    }
    writer.finish().map_err(text)?;
    Ok(())
}

/// `title` : le titre de l'EPUB, quand ce n'est pas le nom du fichier (épisode d'une série).
fn export(path: &Path, format: &str, markdown: &str, layout: Option<Layout>, title: Option<&str>) -> Result<(), String> {
    let resources = resources_dir()?;
    // Le modèle de document : celui de l'app, ou sa copie à la mise en page
    // d'un texte vanilla.
    let reference = |name: &str| -> Result<String, String> {
        let model = resources.join(name);
        let Some(layout) = layout else {
            return Ok(format!("--reference-doc={}", model.display()));
        };
        let copy = resources.join(format!("mise-en-page-{name}"));
        reference_with_layout(&model, &copy, layout)?;
        Ok(format!("--reference-doc={}", copy.display()))
    };

    match format {
        // Markdown et Fountain : le texte est écrit tel quel.
        "md" | "fountain" => fs::write(path, markdown).map_err(|e| e.to_string()),
        "txt" => run_pandoc(
            markdown,
            path,
            &["--to=plain".into(), "--wrap=none".into()],
        ),
        "docx" => run_pandoc(&with_superscripts(markdown), path, &[reference("reference.docx")?]),
        "odt" => run_pandoc(&with_superscripts(markdown), path, &[reference("reference.odt")?]),
        "pdf" => {
            let mut variables = vec![
                "documentclass=report".to_string(),
                "lang=fr".to_string(),
                "papersize=a4".to_string(),
                "fontsize=11pt".to_string(),
                "mainfont=Literata-Regular.ttf".to_string(),
                format!("mainfontoptions=Path={}/", resources.join("fonts").display()),
                "mainfontoptions=BoldFont=Literata-Bold.ttf".to_string(),
                "mainfontoptions=ItalicFont=Literata-Italic.ttf".to_string(),
                "mainfontoptions=BoldItalicFont=Literata-BoldItalic.ttf".to_string(),
            ];
            variables.extend(pdf_layout(layout));
            let mut args = vec![
                "--pdf-engine=xelatex".to_string(),
                "--top-level-division=chapter".to_string(),
            ];
            for variable in variables {
                args.push("--variable".to_string());
                args.push(variable);
            }
            run_pandoc(&with_superscripts(markdown), path, &args)
        }
        "epub" => {
            // Un EPUB exige un titre : c'est le nom du fichier exporté. Chaque
            // chapitre (titre de niveau 1) y forme un fichier distinct.
            let title = title.map(str::to_string).unwrap_or_else(|| {
                path.file_stem().map(|stem| stem.to_string_lossy().into_owned()).unwrap_or_else(|| "Sans titre".to_string())
            });
            run_pandoc(
                &with_superscripts(markdown),
                path,
                &[
                    "--to=epub3".to_string(),
                    "--metadata".to_string(),
                    format!("title={title}"),
                    "--metadata".to_string(),
                    "lang=fr".to_string(),
                ],
            )
        }
        other => Err(format!("Format d'export inconnu : {other}")),
    }
}

// Filtre Pandoc de l'import : les images sont retirées, et avec elles les
// paragraphes qu'elles laissent vides.
const IMPORT_FILTER: &str = "function Image() return {} end\nfunction Para(el) if #el.content == 0 then return {} end end\n";

/// Convertit un document Word (.docx), OpenDocument (.odt) ou RTF (.rtf) en Markdown : les
/// titres, l'italique, le gras et les notes sont gardés ; la mise en forme
/// propre au traitement de texte est abandonnée. Le document n'est pas modifié.
fn import(path: &Path) -> Result<String, String> {
    let filter = resources_dir()?.join("import.lua");
    fs::write(&filter, IMPORT_FILTER).map_err(|e| e.to_string())?;
    let result = Command::new("pandoc")
        .arg(path)
        .args([
            // Du Markdown sans attributs ni balises, et sans remplacement des
            // apostrophes ou des tirets : le texte est repris tel qu'il a été saisi.
            "--to=markdown-smart-bracketed_spans-native_spans-native_divs-fenced_divs-raw_html-raw_attribute-header_attributes-link_attributes-fenced_code_attributes",
            "--wrap=none",
            "--markdown-headings=atx",
        ])
        .arg(format!("--lua-filter={}", filter.display()))
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("Pandoc est introuvable sur ce système ({e})."))?;
    if result.status.success() {
        String::from_utf8(result.stdout).map_err(|e| e.to_string())
    } else {
        Err(String::from_utf8_lossy(&result.stderr).trim().to_string())
    }
}

#[tauri::command]
async fn import_document(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || import(Path::new(&path)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn export_document(path: String, format: String, markdown: String, layout: Option<Layout>, title: Option<String>) -> Result<(), String> {
    // La conversion peut durer plusieurs dizaines de secondes : elle tourne
    // hors du fil principal pour ne pas figer l'interface.
    tauri::async_runtime::spawn_blocking(move || export(Path::new(&path), &format, &markdown, layout, title.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}

/// Les trois mises en page d'une pièce : leurs modèles de document s'appellent
/// theatre-<nom>.docx et theatre-<nom>.odt.
const PLAY_MODELS: [&str; 3] = ["manuscrit", "edition-a4", "edition-a5"];

/// Les arguments de Pandoc pour le PDF d'une pièce, selon sa mise en page.
fn play_pdf_args(model: &str, resources: &Path) -> Result<Vec<String>, String> {
    let (font, size, paper, margin, layout) = match model {
        "manuscrit" => ("CourierPrime", "12pt", "a4", "2.5cm", "manuscrit"),
        "edition-a4" => ("EBGaramond", "12pt", "a4", "2.5cm", "edition"),
        "edition-a5" => ("EBGaramond", "11pt", "a5", "2cm", "edition"),
        other => return Err(format!("Mise en page inconnue : {other}")),
    };
    let mut args = vec![
        "--pdf-engine=xelatex".to_string(),
        format!("--lua-filter={}", resources.join("theatre.lua").display()),
        "--metadata".to_string(),
        format!("theatre-layout={layout}"),
    ];
    for variable in [
        "documentclass=article".to_string(),
        "lang=fr".to_string(),
        format!("papersize={paper}"),
        format!("fontsize={size}"),
        format!("geometry:margin={margin}"),
        format!("mainfont={font}-Regular.ttf"),
        format!("mainfontoptions=Path={}/", resources.join("fonts").display()),
        format!("mainfontoptions=BoldFont={font}-Bold.ttf"),
        format!("mainfontoptions=ItalicFont={font}-Italic.ttf"),
        format!("mainfontoptions=BoldItalicFont={font}-BoldItalic.ttf"),
    ] {
        args.push("--variable".to_string());
        args.push(variable);
    }
    Ok(args)
}

/// Exporte une pièce, déjà traduite en Markdown de Pandoc à styles nommés,
/// dans l'une de ses trois mises en page.
fn export_play_blocking(path: &Path, format: &str, markdown: &str, model: &str) -> Result<(), String> {
    if !PLAY_MODELS.contains(&model) {
        return Err(format!("Mise en page inconnue : {model}"));
    }
    let resources = resources_dir()?;
    let markdown = with_superscripts(markdown);
    match format {
        "docx" | "odt" => {
            let reference = resources.join(format!("theatre-{model}.{format}"));
            run_pandoc(&markdown, path, &[format!("--reference-doc={}", reference.display())])
        }
        "pdf" => run_pandoc(&markdown, path, &play_pdf_args(model, &resources)?),
        other => Err(format!("Format d'export inconnu pour une pièce : {other}")),
    }
}

/// Ce que la page fournit pour l'EPUB d'une pièce ou d'un scénario : le
/// titre, les auteurs, le sous-titre (« d'après… ») et s'il faut une page de
/// titre (pas pour un scénario sans couverture).
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct EpubMeta {
    title: String,
    authors: Vec<String>,
    subtitle: Option<String>,
    title_page: bool,
}

/// Exporte en EPUB une pièce ou un scénario, déjà traduits en Markdown de
/// Pandoc à styles nommés : la feuille de style du format leur donne leur
/// place, et ses polices sont incluses dans le fichier.
fn export_epub_blocking(path: &Path, kind: &str, markdown: &str, meta: &EpubMeta) -> Result<(), String> {
    let font = match kind {
        "piece" => "EBGaramond",
        "scenario" => "CourierPrime",
        other => return Err(format!("Format inconnu pour l'EPUB : {other}")),
    };
    let resources = resources_dir()?;
    let mut args = vec![
        "--to=epub3".to_string(),
        "--metadata".to_string(),
        "lang=fr".to_string(),
        "--metadata".to_string(),
        format!("title={}", meta.title),
        format!("--css={}", resources.join(format!("epub-{kind}.css")).display()),
    ];
    for author in &meta.authors {
        args.push("--metadata".to_string());
        args.push(format!("author={author}"));
    }
    if let Some(subtitle) = &meta.subtitle {
        args.push("--metadata".to_string());
        args.push(format!("subtitle={subtitle}"));
    }
    if !meta.title_page {
        args.push("--epub-title-page=false".to_string());
    }
    for weight in ["Regular", "Italic", "Bold", "BoldItalic"] {
        args.push(format!("--epub-embed-font={}", resources.join(format!("fonts/{font}-{weight}.ttf")).display()));
    }
    run_pandoc(&with_superscripts(markdown), path, &args)
}

#[tauri::command]
async fn export_epub(path: String, kind: String, markdown: String, meta: EpubMeta) -> Result<(), String> {
    // Comme export_document : hors du fil principal.
    tauri::async_runtime::spawn_blocking(move || export_epub_blocking(Path::new(&path), &kind, &markdown, &meta))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn export_play(path: String, format: String, markdown: String, model: String) -> Result<(), String> {
    // Comme export_document : hors du fil principal.
    tauri::async_runtime::spawn_blocking(move || export_play_blocking(Path::new(&path), &format, &markdown, &model))
        .await
        .map_err(|e| e.to_string())?
}

/// Un auteur du scénario et ses coordonnées. L'agent est facultatif : ses
/// champs sont vides s'il n'y en a pas.
#[derive(serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Author {
    name: String,
    email: String,
    phone: String,
    agent_first_name: String,
    agent_last_name: String,
    agency: String,
    agency_email: String,
    agency_phone: String,
}

/// Contenu de la page de couverture d'un scénario, écrit par un ou plusieurs
/// auteurs.
#[derive(serde::Deserialize)]
struct Cover {
    title: String,
    /// Œuvre dont le scénario est l'adaptation ; vide s'il n'y en a pas.
    #[serde(default)]
    source: String,
    /// Ligne imprimée telle quelle à la place de « d'après … » (épisode d'une série).
    #[serde(default)]
    subtitle: String,
    authors: Vec<Author>,
}

/// « A », « A et B », « A, B et C ».
fn join_names(names: &[String]) -> String {
    match names {
        [] => String::new(),
        [only] => only.clone(),
        [first @ .., last] => format!("{} et {}", first.join(", "), last),
    }
}

/// Rend un texte saisi inoffensif pour LaTeX : il est composé tel quel.
/// La lettre ordinaire d'une lettre en exposant d'Unicode, celles des
/// nombres ordinaux (« 1ᵉʳ », « XIXᵉ », « 2ᵈᵉ ») : les polices embarquées ne
/// les ont pas, les exports en font un véritable exposant.
fn superscript_letter(character: char) -> Option<char> {
    match character {
        'ᵉ' => Some('e'),
        'ʳ' => Some('r'),
        'ˢ' => Some('s'),
        'ᵈ' => Some('d'),
        _ => None,
    }
}

/// Le texte où chaque suite de lettres en exposant est remplacée par
/// `format(lettres)`.
fn replace_superscripts(text: &str, format: impl Fn(&str) -> String) -> String {
    let mut result = String::with_capacity(text.len());
    let mut letters = String::new();
    for character in text.chars() {
        if let Some(letter) = superscript_letter(character) {
            letters.push(letter);
            continue;
        }
        if !letters.is_empty() {
            result.push_str(&format(&letters));
            letters.clear();
        }
        result.push(character);
    }
    if !letters.is_empty() {
        result.push_str(&format(&letters));
    }
    result
}

/// Pour Pandoc : « 1ᵉʳ » devient « 1^er^ », un exposant de son Markdown.
fn with_superscripts(markdown: &str) -> String {
    replace_superscripts(markdown, |letters| format!("^{letters}^"))
}

fn latex_escape(text: &str) -> String {
    let text = replace_superscripts(text, |letters| format!("\u{1}{letters}\u{2}"));
    let mut escaped = String::with_capacity(text.len());
    for character in text.chars() {
        match character {
            // Bornes d'un exposant, posées ci-dessus.
            '\u{1}' => escaped.push_str(r"\textsuperscript{"),
            '\u{2}' => escaped.push('}'),
            '\\' => escaped.push_str(r"\textbackslash{}"),
            '~' => escaped.push_str(r"\textasciitilde{}"),
            '^' => escaped.push_str(r"\textasciicircum{}"),
            '{' | '}' | '$' | '&' | '#' | '_' | '%' => {
                escaped.push('\\');
                escaped.push(character);
            }
            '\n' | '\r' | '\t' => escaped.push(' '),
            other => escaped.push(other),
        }
    }
    escaped
}

/// Marges de la couverture.
const COVER_GEOMETRY: &str = "left=3.8cm,right=2.5cm,top=2.5cm,bottom=2.5cm";

/// Début d'un document en Courier Prime corps 12, sur une page A4.
fn courier_preamble(geometry: &str, fonts: &Path) -> String {
    format!(
        r"\documentclass[12pt,a4paper]{{article}}
\usepackage{{fontspec}}
\usepackage[a4paper,{geometry}]{{geometry}}
\setmonofont{{CourierPrime-Regular.ttf}}[Path={fonts}/,BoldFont=CourierPrime-Bold.ttf,ItalicFont=CourierPrime-Italic.ttf,BoldItalicFont=CourierPrime-BoldItalic.ttf]
\renewcommand{{\familydefault}}{{\ttdefault}}
\pagestyle{{empty}}
\setlength{{\parindent}}{{0pt}}
\hyphenpenalty=10000
",
        fonts = fonts.display(),
    )
}

/// Source LaTeX de la couverture, selon la page de titre habituelle d'un
/// scénario : Courier Prime corps 12, titre en capitales centré dans le haut
/// de la page, coordonnées en bas à gauche.
fn cover_tex(cover: &Cover, fonts: &Path) -> String {
    format!(
        "{}\\begin{{document}}\n{}\\end{{document}}\n",
        courier_preamble(COVER_GEOMETRY, fonts),
        cover_body(cover)
    )
}

/// La page de couverture elle-même, sans le document qui la porte.
fn cover_body(cover: &Cover) -> String {
    let lines = |values: &[&str]| -> String {
        values
            .iter()
            .filter(|value| !value.trim().is_empty())
            .map(|value| latex_escape(value.trim()))
            .collect::<Vec<_>>()
            .join("\\\\\n")
    };
    // Un bloc par auteur, son agent à la suite ; une ligne vide entre deux auteurs.
    let contact = cover
        .authors
        .iter()
        .map(|author| {
            let agent = format!("{} {}", author.agent_first_name.trim(), author.agent_last_name.trim());
            let represented = if agent.trim().is_empty() {
                String::new()
            } else {
                format!("Représenté par {}", agent.trim())
            };
            lines(&[
                &author.name,
                &author.email,
                &author.phone,
                &represented,
                &author.agency,
                &author.agency_email,
                &author.agency_phone,
            ])
        })
        .collect::<Vec<_>>()
        .join("\\\\[\\baselineskip]\n");
    let names: Vec<String> = cover.authors.iter().map(|author| latex_escape(author.name.trim())).collect();
    format!(
        r"\vspace*{{0.28\textheight}}
\begin{{center}}
{title}\\[2\baselineskip]
écrit par\\[2\baselineskip]
{author}{source}
\end{{center}}
\vfill
\begin{{flushleft}}
{contact}
\end{{flushleft}}
",
        title = latex_escape(cover.title.trim()).to_uppercase(),
        author = join_names(&names),
        source = if !cover.subtitle.trim().is_empty() {
            format!("\\\\[2\\baselineskip]\n{}", latex_escape(cover.subtitle.trim()))
        } else if cover.source.trim().is_empty() {
            String::new()
        } else {
            format!("\\\\[2\\baselineskip]\nd'après {}", latex_escape(cover.source.trim()))
        },
        contact = contact,
    )
}

/// Compose `<name>.tex`, déjà écrit dans ce dossier, et rend le nombre de
/// pages du PDF obtenu.
fn run_xelatex(work: &Path, name: &str) -> Result<usize, String> {
    let result = Command::new("xelatex")
        .args(["-interaction=nonstopmode", "-halt-on-error", "-no-shell-escape", &format!("{name}.tex")])
        .current_dir(work)
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("XeLaTeX est introuvable sur ce système ({e})."))?;
    let output = String::from_utf8_lossy(&result.stdout);
    if !result.status.success() {
        // Dans la sortie de XeLaTeX, les erreurs commencent par un point d'exclamation.
        let errors: Vec<&str> = output.lines().filter(|line| line.starts_with('!')).collect();
        return Err(if errors.is_empty() { "XeLaTeX a échoué.".to_string() } else { errors.join(" ") });
    }
    // « Output written on scenario.pdf (112 pages). »
    Ok(output
        .split("Output written on")
        .nth(1)
        .and_then(|rest| rest.split('(').nth(1))
        .and_then(|rest| rest.split_whitespace().next())
        .and_then(|count| count.parse().ok())
        .unwrap_or(0))
}

fn cover_pdf(path: &Path, cover: &Cover) -> Result<(), String> {
    let resources = resources_dir()?;
    let work = resources.join("couverture");
    fs::create_dir_all(&work).map_err(|e| e.to_string())?;
    fs::write(work.join("couverture.tex"), cover_tex(cover, &resources.join("fonts"))).map_err(|e| e.to_string())?;
    run_xelatex(&work, "couverture")?;
    fs::copy(work.join("couverture.pdf"), path).map(|_| ()).map_err(|e| e.to_string())
}

/// Un passage d'une ligne du scénario, dans une seule graisse : maigre (""),
/// gras ("b"), italique ("i") ou gras italique ("bi").
#[derive(serde::Deserialize, Clone)]
struct Run {
    text: String,
    #[serde(default)]
    style: String,
}

/// Une ligne du scénario, composée telle quelle : ses espaces sont gardées,
/// retrait compris, et elle n'est jamais coupée.
fn screenplay_line(runs: &[Run]) -> String {
    let mut line = String::new();
    for run in runs {
        // Courier Prime n'a pas d'espace fine insécable.
        let text = latex_escape(&run.text.replace('\u{202f}', "\u{a0}")).replace(' ', "\\ ");
        match run.style.as_str() {
            "b" => line.push_str(&format!("{{\\bfseries {text}}}")),
            "i" => line.push_str(&format!("{{\\itshape {text}}}")),
            "bi" => line.push_str(&format!("{{\\bfseries\\itshape {text}}}")),
            _ => line.push_str(&text),
        }
    }
    format!("\\hbox to\\hsize{{{line}\\hss}}")
}

/// Source LaTeX d'un scénario à la mise en page standard, sur A4 : Courier
/// Prime corps 12, soit dix caractères au pouce et six lignes au pouce, les
/// intitulés de scène en gras ;
/// marge de 1,5 pouce à gauche, 60 caractères par ligne, 55 lignes par page.
/// Les pages sont déjà découpées, ligne par ligne : rien n'est remis en page.
/// Le numéro est en haut à droite, suivi d'un point, sauf sur la première
/// page ; la couverture, s'il y en a une, précède le texte et ne compte pas.
fn screenplay_tex(pages: &[Vec<Vec<Run>>], cover: Option<&Cover>, fonts: &Path) -> String {
    let mut tex = courier_preamble("left=1.5in,textwidth=6in,top=1in,textheight=661pt,headheight=12pt,headsep=24pt", fonts);
    tex.push_str(
        r"\makeatletter
\def\ps@scenario{\def\@oddhead{\hfill\thepage.}\let\@evenhead\@oddhead\def\@oddfoot{}\let\@evenfoot\@oddfoot}
\makeatother
\begin{document}
",
    );
    if let Some(cover) = cover {
        tex.push_str(&format!("\\newgeometry{{{COVER_GEOMETRY}}}\n{}\\restoregeometry\n", cover_body(cover)));
    }
    // Les lignes se suivent à 12 points l'une de l'autre, quelle que soit la
    // hauteur de leurs caractères.
    tex.push_str("\\setcounter{page}{1}\n\\pagestyle{scenario}\\thispagestyle{empty}\n\\fontsize{12pt}{12pt}\\selectfont\\lineskiplimit=-\\maxdimen\n");
    let composed: Vec<String> = pages
        .iter()
        .map(|page| {
            if page.is_empty() {
                screenplay_line(&[])
            } else {
                page.iter().map(|line| screenplay_line(line)).collect::<Vec<_>>().join("\n")
            }
        })
        .collect();
    tex.push_str(&composed.join("\n\\newpage\n"));
    tex.push_str("\n\\end{document}\n");
    tex
}

/// Crée le PDF du scénario et rend son nombre de pages, couverture comprise.
fn screenplay_pdf(path: &Path, pages: &[Vec<Vec<Run>>], cover: Option<&Cover>) -> Result<usize, String> {
    let resources = resources_dir()?;
    let work = resources.join("scenario");
    fs::create_dir_all(&work).map_err(|e| e.to_string())?;
    fs::write(work.join("scenario.tex"), screenplay_tex(pages, cover, &resources.join("fonts"))).map_err(|e| e.to_string())?;
    let count = run_xelatex(&work, "scenario")?;
    fs::copy(work.join("scenario.pdf"), path).map_err(|e| e.to_string())?;
    Ok(count)
}

#[tauri::command]
async fn export_screenplay(path: String, pages: Vec<Vec<Vec<Run>>>, cover: Option<Cover>) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || screenplay_pdf(Path::new(&path), &pages, cover.as_ref()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn export_cover(path: String, cover: Cover) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || cover_pdf(Path::new(&path), &cover))
        .await
        .map_err(|e| e.to_string())?
}

/// Dernier enregistrement d'un fichier, en millisecondes depuis 1970.
#[tauri::command]
fn file_modified(path: String) -> Result<u64, String> {
    let modified = fs::metadata(&path).and_then(|metadata| metadata.modified()).map_err(|e| e.to_string())?;
    let since = modified.duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?;
    Ok(since.as_millis() as u64)
}

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| e.to_string())
}

/// Lit un fichier qui peut ne pas exister, comme celui des fiches d'un texte :
/// rien s'il est absent, une erreur s'il existe sans pouvoir être lu.
#[tauri::command]
fn read_optional_text_file(path: String) -> Result<Option<String>, String> {
    match fs::read_to_string(&path) {
        Ok(text) => Ok(Some(text)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[derive(serde::Deserialize)]
struct SeriesFile {
    name: String,
    contents: String,
}

fn nom_sur(name: &str) -> bool {
    !name.is_empty() && !name.contains('/') && !name.contains('\\') && !name.contains("..")
}

/// Crée le dossier d'une série ou d'un projet et y écrit tous ses fichiers ;
/// renvoie le chemin du dossier, terminé par le séparateur.
#[tauri::command]
fn create_folder(parent: String, name: String, files: Vec<SeriesFile>) -> Result<String, String> {
    if !nom_sur(&name) || !files.iter().all(|f| nom_sur(&f.name)) {
        return Err("Nom de dossier ou de fichier invalide".into());
    }
    let dir = Path::new(&parent).join(&name);
    // create_dir (et non create_dir_all) : échoue si le dossier existe, c'est voulu.
    fs::create_dir(&dir).map_err(|e| {
        if e.kind() == std::io::ErrorKind::AlreadyExists {
            format!("Le dossier {} existe déjà", dir.display())
        } else {
            e.to_string()
        }
    })?;
    for file in &files {
        if let Err(e) = fs::write(dir.join(&file.name), &file.contents) {
            let _ = fs::remove_dir_all(&dir); // dossier qu'on vient de créer
            return Err(e.to_string());
        }
    }
    Ok(format!("{}{}", dir.display(), std::path::MAIN_SEPARATOR))
}

// Doit rester une commande synchrone : Tauri exécute les commandes synchrones l'une après l'autre, ce qui évite que deux écritures du même fichier se disputent son « .tmp » fixe.
#[tauri::command]
fn write_text_file(path: String, contents: String) -> Result<(), String> {
    // Écriture dans un fichier voisin, puis renommage : une panne en cours
    // d'écriture ne laisse pas un texte tronqué à la place de l'ancien.
    let target = Path::new(&path);
    let mut name = target.file_name().ok_or("Nom de fichier invalide")?.to_os_string();
    name.push(".tmp");
    let temp = target.with_file_name(name);
    fs::write(&temp, contents).map_err(|e| e.to_string())?;
    fs::rename(&temp, target).map_err(|e| {
        let _ = fs::remove_file(&temp);
        e.to_string()
    })
}

/// Efface un fichier ; un fichier déjà absent n'est pas une erreur.
fn remove_if_present(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

/// La copie de secours d'un texte sans fichier, dans le dossier de données de
/// l'app : le seul fichier que l'interface peut écrire et effacer hors des
/// dossiers de l'auteur.
fn recovery_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("secours.json"))
}

#[tauri::command]
fn recovery_path(app: AppHandle) -> Result<String, String> {
    Ok(recovery_file(&app)?.display().to_string())
}

#[tauri::command]
fn delete_recovery(app: AppHandle) -> Result<(), String> {
    remove_if_present(&recovery_file(&app)?)
}

/// Noms des polices à chasse fixe installées sur l'ordinateur, triés.
#[tauri::command]
async fn list_monospace_fonts() -> Result<Vec<String>, String> {
    // Le parcours des polices du système peut prendre une fraction de
    // seconde : il tourne hors du fil principal.
    tauri::async_runtime::spawn_blocking(|| {
        let mut db = fontdb::Database::new();
        db.load_system_fonts();
        let mut names: Vec<String> = db
            .faces()
            .filter(|face| face.monospaced)
            .filter_map(|face| face.families.first().map(|(name, _)| name.clone()))
            .collect();
        names.sort_by_key(|name| name.to_lowercase());
        names.dedup();
        names
    })
    .await
    .map_err(|e| e.to_string())
}

/// Barre de menu native. Chaque entrée porte un identifiant, transmis à la
/// page par l'événement « menu » : c'est la page qui exécute l'action.
fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let item = |id: &str, label: &str, shortcut: Option<&str>| {
        let builder = MenuItemBuilder::with_id(id, label);
        match shortcut {
            Some(keys) => builder.accelerator(keys),
            None => builder,
        }
        .build(app)
    };

    // Inactive au lancement : la page l'active quand le texte est vanilla.
    let layout = MenuItemBuilder::with_id("file-layout", "Mise en page…")
        .enabled(false)
        .build(app)?;

    // Inactive au lancement : la page l'active sur tous les formats sauf page blanche.
    let import_scene = MenuItemBuilder::with_id("file-import-scene", "Importer une scène…")
        .enabled(false)
        .build(app)?;

    // Inactive au lancement : la page l'active sur un texte isolé déjà enregistré.
    let make_project = MenuItemBuilder::with_id("file-make-project", "Faire un projet de ce texte…")
        .enabled(false)
        .build(app)?;

    // Vide au lancement : la page le remplit avec set_recent_files.
    let recent = SubmenuBuilder::with_id(app, "file-recent", "Ouvrir un fichier récent").build()?;

    let file = SubmenuBuilder::new(app, "Fichier")
        .item(&item("file-new", "Nouveau", Some("CmdOrCtrl+N"))?)
        .item(&item("file-open", "Ouvrir…", Some("CmdOrCtrl+O"))?)
        .item(&recent)
        .item(&import_scene)
        .separator()
        .item(&item("file-save", "Enregistrer", Some("CmdOrCtrl+S"))?)
        .item(&item("file-save-as", "Enregistrer sous…", Some("CmdOrCtrl+Shift+S"))?)
        .item(&make_project)
        .item(&item("file-export", "Exporter…", None)?)
        .separator()
        .item(&item("file-format", "Format du texte…", None)?)
        .item(&layout)
        .separator()
        .item(&item("file-find", "Chercher et remplacer…", Some("CmdOrCtrl+F"))?)
        .separator()
        .item(&item("file-test", "Charger le texte de test", None)?)
        .separator()
        .item(&item("file-quit", "Quitter", Some("CmdOrCtrl+Q"))?)
        .build()?;

    // Les raccourcis d'édition restent gérés par l'éditeur et les champs de
    // saisie : les afficher ici déclencherait deux fois la même action.
    // Case cochée au lancement : la page la règle ensuite sur le réglage retenu.
    let nbsp = CheckMenuItemBuilder::with_id("edit-nbsp", "Signaler les espaces insécables")
        .checked(true)
        .build(app)?;

    let edit = SubmenuBuilder::new(app, "Édition")
        .item(&item("edit-undo", "Annuler", None)?)
        .item(&item("edit-redo", "Rétablir", None)?)
        .separator()
        .item(&item("edit-cut", "Couper", None)?)
        .item(&item("edit-copy", "Copier", None)?)
        .item(&item("edit-paste", "Coller", None)?)
        .item(&item("edit-select-all", "Tout sélectionner", None)?)
        .separator()
        .item(&item("edit-new-chapter", "Nouveau chapitre", None)?)
        .item(&item("edit-new-scene", "Nouvelle scène", None)?)
        .separator()
        .item(&nbsp)
        .separator()
        .item(&item("edit-settings", "Paramètres…", None)?)
        .build()?;

    // Case cochée et inactive au lancement : la page la règle sur le réglage
    // retenu, et l'active quand le texte est un scénario.
    let consignes = CheckMenuItemBuilder::with_id("view-consignes", "Afficher les consignes")
        .checked(true)
        .enabled(false)
        .build(app)?;

    // Thème : trois cases, une seule cochée ; la page les règle sur le réglage
    // retenu au lancement et après chaque choix.
    let theme_system = CheckMenuItemBuilder::with_id("view-theme-systeme", "Suivre le système")
        .checked(true)
        .build(app)?;
    let theme_light = CheckMenuItemBuilder::with_id("view-theme-clair", "Clair").build(app)?;
    let theme_dark = CheckMenuItemBuilder::with_id("view-theme-sombre", "Sombre").build(app)?;
    let theme = SubmenuBuilder::new(app, "Thème clair/sombre")
        .item(&theme_system)
        .item(&theme_light)
        .item(&theme_dark)
        .build()?;

    let view = SubmenuBuilder::new(app, "Affichage")
        .item(&item("view-home", "Accueil", None)?)
        .item(&item("view-text", "Texte", None)?)
        .item(&item("view-board", "Vue Tableau", None)?)
        .separator()
        .item(&item("view-fullscreen", "Plein écran", Some("F11"))?)
        .item(&theme)
        .separator()
        .item(&consignes)
        .build()?;

    // Inactives au lancement : la page les active quand le texte est un scénario.
    let model = MenuItemBuilder::with_id("scenario-model", "Modèle…")
        .enabled(false)
        .build(app)?;
    let cover = MenuItemBuilder::with_id("scenario-cover", "Créer la page de couverture…")
        .enabled(false)
        .build(app)?;
    let screenplay = SubmenuBuilder::new(app, "Scénario").item(&model).item(&cover).build()?;

    // Inactive au lancement : la page l'active quand le texte est une pièce.
    let renumber = MenuItemBuilder::with_id("theatre-renumber", "Renuméroter les actes et les scènes")
        .enabled(false)
        .build(app)?;
    let theatre = SubmenuBuilder::new(app, "Théâtre").item(&renumber).build()?;

    // Inactives au lancement : la page les active sur un texte qui a des
    // fiches personnage (tous les formats sauf page blanche).
    let people_item = |id: &str, label: &str, shortcut: Option<&str>| {
        let builder = MenuItemBuilder::with_id(id, label).enabled(false);
        match shortcut {
            Some(keys) => builder.accelerator(keys),
            None => builder,
        }
        .build(app)
    };
    // Inactives au lancement aussi : la page les active quand une série est ouverte.
    let series = SubmenuBuilder::new(app, "Série")
        .item(&people_item("series-panel", "Panneau de la série", Some("CmdOrCtrl+Shift+E"))?)
        .item(&people_item("series-bible", "Bible", Some("CmdOrCtrl+Shift+B"))?)
        .item(&people_item("series-next", "Épisode suivant", Some("CmdOrCtrl+Alt+PageDown"))?)
        .item(&people_item("series-previous", "Épisode précédent", Some("CmdOrCtrl+Alt+PageUp"))?)
        .separator()
        .item(&people_item("series-cover", "Page de couverture…", None)?)
        .build()?;
    let people = SubmenuBuilder::new(app, "Personnages")
        .item(&people_item("people-list", "Liste des personnages", Some("CmdOrCtrl+Shift+P"))?)
        .item(&people_item("people-new", "Nouveau personnage", None)?)
        .item(&people_item("people-open", "Ouvrir la fiche du nom sous le curseur", Some("CmdOrCtrl+Shift+F"))?)
        .separator()
        .item(&people_item("people-replies", "Afficher les répliques", None)?)
        .build()?;

    // Inactives au lancement, sur l'accueil : la page les active sur la vue Texte.
    let correction_item = |id: &str, label: &str, shortcut: Option<&str>| {
        let builder = MenuItemBuilder::with_id(id, label).enabled(false);
        match shortcut {
            Some(keys) => builder.accelerator(keys),
            None => builder,
        }
        .build(app)
    };
    // Décochée au lancement : la page la règle ensuite sur le réglage retenu.
    let typing = CheckMenuItemBuilder::with_id("correction-typing", "Vérifier pendant la frappe")
        .checked(false)
        .enabled(false)
        .build(app)?;
    let correction = SubmenuBuilder::new(app, "Correction")
        .item(&correction_item("correction-check", "Vérifier", Some("F7"))?)
        .item(&correction_item("correction-next", "Remarque suivante", Some("F8"))?)
        .item(&correction_item("correction-previous", "Remarque précédente", Some("Shift+F8"))?)
        .item(&correction_item("correction-clear", "Effacer les remarques", None)?)
        .separator()
        .item(&correction_item("correction-apostrophes", "Utiliser l'apostrophe typographique", None)?)
        .item(&correction_item("correction-ordinals", "Mettre en forme les nombres ordinaux", None)?)
        .separator()
        .item(&typing)
        .separator()
        .item(&correction_item("correction-dictionaries", "Dictionnaires…", None)?)
        .build()?;

    let help = SubmenuBuilder::new(app, "Aide")
        .item(&item("help-about", "À propos de Schreibdrang", None)?)
        .build()?;

    MenuBuilder::new(app).items(&[&file, &edit, &view, &correction, &screenplay, &theatre, &series, &people, &help]).build()
}

/// Active ou désactive une entrée de la barre de menu, cherchée dans chaque menu.
#[tauri::command]
fn set_menu_item_enabled(app: AppHandle, id: String, enabled: bool) -> Result<(), String> {
    let menu = app.menu().ok_or("Barre de menu introuvable")?;
    for entry in menu.items().map_err(|e| e.to_string())? {
        let Some(submenu) = entry.as_submenu() else { continue };
        if let Some(found) = submenu.get(&id) {
            if let Some(item) = found.as_menuitem() {
                return item.set_enabled(enabled).map_err(|e| e.to_string());
            }
            if let Some(item) = found.as_check_menuitem() {
                return item.set_enabled(enabled).map_err(|e| e.to_string());
            }
        }
    }
    Err(format!("Entrée de menu inconnue : {id}"))
}

/// Coche ou décoche une case de la barre de menu, cherchée dans chaque menu.
#[tauri::command]
fn set_menu_item_checked(app: AppHandle, id: String, checked: bool) -> Result<(), String> {
    let menu = app.menu().ok_or("Barre de menu introuvable")?;
    let mut pending: Vec<tauri::menu::Submenu<tauri::Wry>> = Vec::new();
    for entry in menu.items().map_err(|e| e.to_string())? {
        if let Some(submenu) = entry.as_submenu() {
            pending.push(submenu.clone());
        }
    }
    // Les sous-menus imbriqués (Affichage > Thème) sont parcourus aussi.
    while let Some(submenu) = pending.pop() {
        for entry in submenu.items().map_err(|e| e.to_string())? {
            if let Some(item) = entry.as_check_menuitem() {
                if item.id().as_ref() == id {
                    return item.set_checked(checked).map_err(|e| e.to_string());
                }
            } else if let Some(child) = entry.as_submenu() {
                pending.push(child.clone());
            }
        }
    }
    Err(format!("Case de menu inconnue : {id}"))
}

/// Remplace les entrées du sous-menu des fichiers récents ; l'entrée n porte
/// l'identifiant « file-recent-n ».
#[tauri::command]
fn set_recent_files(app: AppHandle, labels: Vec<String>) -> Result<(), String> {
    let menu = app.menu().ok_or("Barre de menu introuvable")?;
    let submenu = menu
        .items()
        .map_err(|e| e.to_string())?
        .iter()
        .filter_map(|entry| entry.as_submenu().and_then(|file| file.get("file-recent")))
        .find_map(|found| found.as_submenu().cloned())
        .ok_or("Sous-menu des récents introuvable")?;
    for entry in submenu.items().map_err(|e| e.to_string())? {
        submenu.remove(&entry).map_err(|e| e.to_string())?;
    }
    for (index, label) in labels.iter().enumerate() {
        let entry = MenuItemBuilder::with_id(format!("file-recent-{index}"), label).build(&app).map_err(|e| e.to_string())?;
        submenu.append(&entry).map_err(|e| e.to_string())?;
    }
    submenu.set_enabled(!labels.is_empty()).map_err(|e| e.to_string())
}

/// Affiche ou masque la barre de menu (masquée en plein écran).
#[tauri::command]
fn set_menu_visible(window: WebviewWindow, visible: bool) -> Result<(), String> {
    if visible { window.show_menu() } else { window.hide_menu() }.map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Sous Linux, WebKitGTK dessine la page par zones, certaines par le
    // processeur et d'autres par la carte graphique, et les deux méthodes ne
    // donnent pas la même graisse au texte. On impose le rendu par le
    // processeur pour que tout le texte soit dessiné de la même façon.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_SKIA_ENABLE_CPU_RENDERING").is_none() {
        std::env::set_var("WEBKIT_SKIA_ENABLE_CPU_RENDERING", "1");
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .menu(build_menu)
        .on_menu_event(|app, event| {
            let _ = app.emit("menu", event.id().as_ref());
        })
        .invoke_handler(tauri::generate_handler![
            export_document,
            export_play,
            export_epub,
            import_document,
            export_cover,
            export_screenplay,
            read_text_file,
            read_optional_text_file,
            file_modified,
            write_text_file,
            create_folder,
            recovery_path,
            delete_recovery,
            list_monospace_fonts,
            set_menu_item_enabled,
            set_menu_item_checked,
            set_menu_visible,
            set_recent_files
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn remove_if_present_ignore_un_fichier_absent_et_efface_un_fichier_present() {
        let dir = std::env::temp_dir().join(format!("schreibdrang-secours-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("secours.json");
        assert!(remove_if_present(&file).is_ok());
        fs::write(&file, "{}").unwrap();
        assert!(remove_if_present(&file).is_ok());
        assert!(!file.exists());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn create_folder_refuse_un_dossier_existant() {
        let parent = std::env::temp_dir().join(format!("schreibdrang-serie-a-{}", std::process::id()));
        fs::create_dir_all(parent.join("Ma série")).unwrap();
        let files = vec![SeriesFile { name: "serie.json".into(), contents: "{}".into() }];
        let err = create_folder(parent.display().to_string(), "Ma série".into(), files).unwrap_err();
        assert!(err.contains("existe déjà"), "{err}");
        assert_eq!(fs::read_dir(parent.join("Ma série")).unwrap().count(), 0);
        fs::remove_dir_all(&parent).unwrap();
    }

    #[test]
    fn create_folder_renvoie_le_dossier() {
        let parent = std::env::temp_dir().join(format!("schreibdrang-serie-b-{}", std::process::id()));
        fs::create_dir_all(&parent).unwrap();
        let files = vec![
            SeriesFile { name: "serie.json".into(), contents: "{\"a\":1}".into() },
            SeriesFile { name: "episode-1.json".into(), contents: "un".into() },
        ];
        let dir = create_folder(parent.display().to_string(), "S".into(), files).unwrap();
        assert!(dir.ends_with(&format!("S{}", std::path::MAIN_SEPARATOR)), "{dir}");
        assert_eq!(fs::read_to_string(format!("{dir}serie.json")).unwrap(), "{\"a\":1}");
        assert_eq!(fs::read_to_string(parent.join("S").join("episode-1.json")).unwrap(), "un");
        // Un nom de fichier qui sort du dossier est refusé, sans rien créer.
        let mauvais = vec![SeriesFile { name: "../x".into(), contents: "".into() }];
        assert!(create_folder(parent.display().to_string(), "T".into(), mauvais).is_err());
        assert!(!parent.join("T").exists());
        fs::remove_dir_all(&parent).unwrap();
    }

    #[test]
    fn fichier_absent_ou_present() {
        let dir = std::env::temp_dir().join(format!("schreibdrang-fiches-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let absent = dir.join("absent.fiches.json");
        assert_eq!(read_optional_text_file(absent.display().to_string()), Ok(None));
        let present = dir.join("present.fiches.json");
        fs::write(&present, "{\"version\":1}").unwrap();
        assert_eq!(read_optional_text_file(present.display().to_string()), Ok(Some("{\"version\":1}".to_string())));
        // Un dossier à la place du fichier : il existe mais ne se lit pas.
        assert!(read_optional_text_file(dir.display().to_string()).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }

    /// Le contenu d'un fichier d'une archive embarquée.
    fn part(archive: &str, name: &str) -> String {
        let bytes = RESOURCES.iter().find(|(file, _)| *file == archive).expect("ressource embarquée").1;
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).expect("archive lisible");
        let mut text = String::new();
        std::io::Read::read_to_string(&mut zip.by_name(name).expect("fichier présent"), &mut text).expect("texte lisible");
        text
    }

    #[test]
    fn les_modeles_du_theatre_definissent_leurs_styles() {
        for model in PLAY_MODELS {
            let docx = part(&format!("theatre-{model}.docx"), "word/styles.xml");
            let odt = part(&format!("theatre-{model}.odt"), "styles.xml");
            for style in ["Acte", "Scene", "Personnages", "Distribution", "Personnage", "Replique", "Didascalie", "Texte"] {
                assert!(docx.contains(&format!(r#"w:styleId="{style}""#)), "theatre-{model}.docx : {style}");
                assert!(odt.contains(&format!(r#"style:name="{style}""#)), "theatre-{model}.odt : {style}");
            }
        }
    }

    #[test]
    fn chaque_modele_du_theatre_a_sa_page_et_sa_police() {
        assert!(part("theatre-edition-a5.docx", "word/document.xml").contains(r#"w:w="8391""#));
        assert!(part("theatre-edition-a5.odt", "styles.xml").contains(r#"fo:page-width="14.8cm""#));
        assert!(part("theatre-edition-a4.docx", "word/document.xml").contains(r#"w:w="11906""#));
        assert!(part("theatre-manuscrit.docx", "word/styles.xml").contains(r#"w:ascii="Courier Prime""#));
        assert!(part("theatre-edition-a4.odt", "styles.xml").contains(r#"style:font-name="EB Garamond""#));
        assert!(part("theatre-manuscrit.docx", "word/footer1.xml").contains("PAGE"));
    }

    #[test]
    fn le_pdf_d_une_piece_suit_sa_mise_en_page() {
        let resources = Path::new("/ressources");
        let a5 = play_pdf_args("edition-a5", resources).expect("modèle connu");
        for expected in ["papersize=a5", "fontsize=11pt", "geometry:margin=2cm", "mainfont=EBGaramond-Regular.ttf", "theatre-layout=edition"] {
            assert!(a5.contains(&expected.to_string()), "{expected}");
        }
        let manuscript = play_pdf_args("manuscrit", resources).expect("modèle connu");
        for expected in ["papersize=a4", "fontsize=12pt", "mainfont=CourierPrime-Regular.ttf", "theatre-layout=manuscrit"] {
            assert!(manuscript.contains(&expected.to_string()), "{expected}");
        }
        assert!(play_pdf_args("affiche", resources).is_err());
    }

    #[test]
    fn le_filtre_du_theatre_met_en_page_le_pdf() {
        let dir = std::env::temp_dir().join("schreibdrang-test-theatre");
        fs::create_dir_all(&dir).expect("dossier d'essai");
        let filter = dir.join("theatre.lua");
        fs::write(&filter, THEATRE_FILTER).expect("filtre écrit");
        let markdown = "::: {custom-style=\"Acte\"}\nACTE I\n:::\n\n::: {custom-style=\"Personnage\"}\nCLAIRE\n:::\n\n::: {custom-style=\"Replique\"}\nLe 1ᵉʳ mai, à 15\u{a0}h\u{a0}35\u{202f}!\n:::\n";
        let latex = |layout: &str| -> String {
            let mut child = Command::new("pandoc")
                .args(["--from", "markdown-smart", "--to", "latex", "--metadata"])
                .arg(format!("theatre-layout={layout}"))
                .arg(format!("--lua-filter={}", filter.display()))
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()
                .expect("Pandoc est installé");
            child.stdin.take().expect("stdin").write_all(with_superscripts(markdown).as_bytes()).expect("écrit");
            String::from_utf8(child.wait_with_output().expect("sortie").stdout).expect("UTF-8")
        };
        let manuscript = latex("manuscrit");
        assert!(manuscript.contains("\\clearpage\\begin{center}\\bfseries"));
        assert!(manuscript.contains("1\\textsuperscript{er}"));
        assert!(!manuscript.contains("\\begin{center}\\small"));
        assert!(latex("edition").contains("\\begin{center}\\small"));
    }

    #[test]
    fn les_ordinaux_deviennent_des_exposants_pour_pandoc() {
        assert_eq!(
            with_superscripts("Le 1ᵉʳ mai, au XIXᵉ siècle, les 2ᵈᵉˢ."),
            "Le 1^er^ mai, au XIX^e^ siècle, les 2^des^."
        );
        assert_eq!(with_superscripts("Rien à changer : 2 ^ 3."), "Rien à changer : 2 ^ 3.");
    }

    #[test]
    fn les_ordinaux_deviennent_des_exposants_pour_latex() {
        assert_eq!(latex_escape("Le 1ᵉʳ mai"), "Le 1\\textsuperscript{er} mai");
        assert_eq!(latex_escape("XIXᵉ"), "XIX\\textsuperscript{e}");
    }

    fn author(name: &str, email: &str) -> Author {
        Author {
            name: name.into(),
            email: email.into(),
            phone: "06 00 00 00 00".into(),
            agent_first_name: String::new(),
            agent_last_name: String::new(),
            agency: String::new(),
            agency_email: String::new(),
            agency_phone: String::new(),
        }
    }

    fn represented() -> Author {
        let mut with_agent = author("Élise Kœnig", "elise_koenig@exemple.fr");
        with_agent.agent_first_name = "Jeanne".into();
        with_agent.agent_last_name = "Martin".into();
        with_agent.agency = "Agence Plume & Cie".into();
        with_agent.agency_email = "contact@agence-plume.exemple".into();
        with_agent.agency_phone = "01 00 00 00 00".into();
        with_agent
    }

    fn cover(authors: Vec<Author>) -> Cover {
        Cover { title: "Cent quatre-vingt-trois marches".into(), source: String::new(), subtitle: String::new(), authors }
    }

    #[test]
    fn un_texte_saisi_est_rendu_inoffensif() {
        assert_eq!(latex_escape(r"a_b & 50 % #1 {x} $ ~ ^ \fin"), r"a\_b \& 50 \% \#1 \{x\} \$ \textasciitilde{} \textasciicircum{} \textbackslash{}fin");
        assert_eq!(latex_escape("deux\nlignes"), "deux lignes");
    }

    #[test]
    fn les_noms_des_auteurs_sont_relies_par_et() {
        let names = |list: &[&str]| join_names(&list.iter().map(|name| name.to_string()).collect::<Vec<_>>());
        assert_eq!(names(&["A"]), "A");
        assert_eq!(names(&["A", "B"]), "A et B");
        assert_eq!(names(&["A", "B", "C"]), "A, B et C");
    }

    #[test]
    fn la_couverture_sans_agent_ne_le_mentionne_pas() {
        let tex = cover_tex(&cover(vec![author("Élise Kœnig", "elise_koenig@exemple.fr")]), Path::new("/polices"));
        assert!(tex.contains("CENT QUATRE-VINGT-TROIS MARCHES"));
        assert!(tex.contains(r"elise\_koenig@exemple.fr"));
        assert!(!tex.contains("Représenté par"));
    }

    #[test]
    fn chaque_auteur_a_son_bloc_et_son_agent() {
        let tex = cover_tex(&cover(vec![represented(), author("Paul Morel", "paul@exemple.fr")]), Path::new("/polices"));
        assert!(tex.contains("Élise Kœnig et Paul Morel\n\\end{center}"));
        assert!(tex.contains("06 00 00 00 00\\\\\nReprésenté par Jeanne Martin\\\\\nAgence Plume \\& Cie\\\\\ncontact@agence-plume.exemple\\\\\n01 00 00 00 00\\\\[\\baselineskip]\nPaul Morel\\\\\npaul@exemple.fr"));
    }

    #[test]
    fn l_oeuvre_d_origine_suit_les_auteurs() {
        let mut adapted = cover(vec![author("Élise Kœnig", "elise_koenig@exemple.fr")]);
        adapted.source = "« Le Horla », de Guy de Maupassant".into();
        let tex = cover_tex(&adapted, Path::new("/polices"));
        assert!(tex.contains("Élise Kœnig\\\\[2\\baselineskip]\nd'après « Le Horla », de Guy de Maupassant\n\\end{center}"));
        assert!(!cover_tex(&cover(vec![author("A", "a@b.c")]), Path::new("/polices")).contains("d'après"));
    }

    #[test]
    fn l_episode_remplace_l_oeuvre_d_origine() {
        let mut episode = cover(vec![author("A", "a@b.c")]);
        episode.source = "Une œuvre".into();
        episode.subtitle = "Épisode 2 : La nuit".into();
        let tex = cover_tex(&episode, Path::new("/polices"));
        assert!(tex.contains("A\\\\[2\\baselineskip]\nÉpisode 2 : La nuit\n\\end{center}"));
        assert!(!tex.contains("Une œuvre"));
    }

    // Demande XeLaTeX : la page est réellement composée.
    #[test]
    fn la_couverture_est_un_pdf_d_une_page() {
        let path = std::env::temp_dir().join("schreibdrang-test-couverture.pdf");
        let authors = vec![represented(), author("Paul Morel", "paul@exemple.fr"), author("Anne Roy", "anne@exemple.fr")];
        let mut adapted = cover(authors);
        adapted.source = "« Le Horla », de Guy de Maupassant".into();
        cover_pdf(&path, &adapted).expect("la couverture est créée");
        assert!(fs::read(&path).expect("le PDF existe").starts_with(b"%PDF"));
    }

    fn run(text: &str, style: &str) -> Run {
        Run { text: text.into(), style: style.into() }
    }

    #[test]
    fn une_ligne_de_scenario_garde_son_retrait_et_ses_caracteres() {
        assert_eq!(screenplay_line(&[run("  Élise & Paul", "")]), r"\hbox to\hsize{\ \ Élise\ \&\ Paul\hss}");
        // L'espace fine insécable, absente de Courier Prime, devient une espace insécable.
        assert_eq!(screenplay_line(&[run("Quoi\u{202f}?", "")]), "\\hbox to\\hsize{Quoi\u{a0}?\\hss}");
        assert_eq!(screenplay_line(&[]), r"\hbox to\hsize{\hss}");
    }

    #[test]
    fn une_ligne_de_scenario_porte_le_gras_et_l_italique() {
        let line = [run("Elle ", ""), run("crie", "i"), run(" et ", ""), run("frappe", "b"), run(" fort", "bi")];
        assert_eq!(
            screenplay_line(&line),
            r"\hbox to\hsize{Elle\ {\itshape crie}\ et\ {\bfseries frappe}{\bfseries\itshape \ fort}\hss}"
        );
    }

    #[test]
    fn le_scenario_est_compose_page_par_page() {
        let pages = vec![vec![vec![run("INT. CUISINE - JOUR", "b")], vec![], vec![run("Élise entre.", "")]], vec![vec![run("FIN", "")]]];
        let tex = screenplay_tex(&pages, None, Path::new("/polices"));
        assert!(tex.contains("\\hbox to\\hsize{Élise\\ entre.\\hss}\n\\newpage\n\\hbox to\\hsize{FIN\\hss}\n\\end{document}"));
        assert!(!tex.contains("écrit par"));
        let with_cover = screenplay_tex(&pages, Some(&cover(vec![author("Élise Kœnig", "elise@exemple.fr")])), Path::new("/polices"));
        assert!(with_cover.contains("écrit par"));
        // La page de titre ne compte pas : le texte commence à la page 1.
        assert!(with_cover.contains("\\setcounter{page}{1}"));
    }

    // Demande XeLaTeX : chaque page de 55 lignes tient sur une page du PDF, et
    // la page de titre s'y ajoute.
    #[test]
    fn le_pdf_du_scenario_a_les_pages_demandees() {
        // Toutes les graisses, pour que chacune garde la hauteur de ligne.
        let full: Vec<Vec<Run>> = (1..=55)
            .map(|line| vec![run(&format!("Ligne {line} : É, p, q, _ et {}", "x".repeat(30)), ["", "b", "i", "bi"][line % 4])])
            .collect();
        let pages = vec![full.clone(), full.clone(), vec![vec![run("FIN", "")]]];
        let path = std::env::temp_dir().join("schreibdrang-test-scenario.pdf");
        assert_eq!(screenplay_pdf(&path, &pages, None).expect("le PDF est créé"), 3);
        assert!(fs::read(&path).expect("le PDF existe").starts_with(b"%PDF"));
        let titled = cover(vec![represented()]);
        assert_eq!(screenplay_pdf(&path, &pages, Some(&titled)).expect("le PDF est créé"), 4);
    }

    #[test]
    fn un_fichier_qu_on_vient_d_ecrire_date_de_maintenant() {
        let path = std::env::temp_dir().join("schreibdrang-test-date.txt");
        fs::write(&path, "texte").expect("le fichier est écrit");
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as u64;
        let modified = file_modified(path.to_string_lossy().into_owned()).expect("la date est lue");
        assert!(now.abs_diff(modified) < 60_000);
        assert!(file_modified("/aucun/fichier/ici".into()).is_err());
    }

    // Demande Pandoc : un document Word ou OpenDocument devient du Markdown.
    #[test]
    fn un_document_importe_garde_ses_titres_et_sa_mise_en_valeur() {
        let source = "# Chapitre 1\n\n## La cuisine\n\nUn *italique*, un **gras** et « l’apostrophe ».\n\nAvant ![](image.png) après.\n";
        for extension in ["docx", "odt"] {
            let path = std::env::temp_dir().join(format!("schreibdrang-test-import.{extension}"));
            run_pandoc(source, &path, &[]).expect("le document d'essai est créé");
            let text = import(&path).expect("le document est importé");
            assert!(text.starts_with("# Chapitre 1\n\n## La cuisine\n\n"), "{extension} : {text}");
            assert!(text.contains("Un *italique*, un **gras** et « l’apostrophe »."), "{extension} : {text}");
            // Ni image, ni balise, ni attribut de traitement de texte.
            assert!(text.contains("Avant après.") || text.contains("Avant  après."), "{extension} : {text}");
            assert!(!text.contains("image") && !text.contains('{') && !text.contains('<'), "{extension} : {text}");
        }
        assert!(import(Path::new("/aucun/fichier.docx")).is_err());
    }

    // Demande Pandoc : un RTF, écrit comme le font Word et LibreOffice
    // (« \u233\'e9 » pour « é »), devient du Markdown.
    #[test]
    fn un_rtf_importe_garde_ses_accents_et_sa_mise_en_valeur() {
        let source = r"{\rtf1\ansi\ansicpg1252\uc1{\fonttbl{\f0 Literata;}}
{\pard\outlinelevel0\b\fs32 Chapitre premier\par}
{\pard Il \u233\'e9tait une fois {\i Lucien} et {\b \u201\'c9lise}, le 1{\super er} jour.\par}
}
";
        let path = std::env::temp_dir().join("schreibdrang-test-import.rtf");
        fs::write(&path, source).expect("le document d'essai est écrit");
        let text = import(&path).expect("le document est importé");
        assert!(text.contains("Il était une fois *Lucien* et **Élise**"), "{text}");
        assert!(text.contains("1^er^ jour"), "{text}");
    }

    const LAYOUT: Layout = Layout { spacing: 1.5, top: 2.0, bottom: 3.0, left: 2.5, right: 1.2 };

    /// Un fichier d'une archive embarquée, en texte.
    fn entry(archive: &[u8], name: &str) -> String {
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(archive)).unwrap();
        let mut text = String::new();
        std::io::Read::read_to_string(&mut zip.by_name(name).unwrap(), &mut text).unwrap();
        text
    }

    fn resource(name: &str) -> &'static [u8] {
        RESOURCES.iter().find(|(file, _)| *file == name).unwrap().1
    }

    #[test]
    fn pdf_garde_ses_marges_sans_mise_en_page() {
        assert_eq!(pdf_layout(None), ["geometry:margin=2.5cm"]);
    }

    #[test]
    fn pdf_reprend_les_marges_et_l_interligne() {
        assert_eq!(pdf_layout(Some(LAYOUT)), ["geometry:top=2cm,bottom=3cm,left=2.5cm,right=1.2cm", "linestretch=1.5"]);
    }

    #[test]
    fn modele_word_recoit_la_feuille_a4_les_marges_et_l_interligne() {
        let document = docx_document(&entry(resource("reference.docx"), "word/document.xml"), LAYOUT).unwrap();
        // 2 cm font 1 134 vingtièmes de point.
        assert!(document.contains(r#"<w:pgSz w:w="11906" w:h="16838" /><w:pgMar w:top="1134" w:right="680" w:bottom="1701" w:left="1417" "#));
        let styles = docx_styles(&entry(resource("reference.docx"), "word/styles.xml"), LAYOUT).unwrap();
        assert!(styles.contains(r#"<w:spacing w:line="360" w:lineRule="auto" w:after="200" />"#));
    }

    #[test]
    fn modele_opendocument_recoit_la_feuille_a4_les_marges_et_l_interligne() {
        let styles = odt_styles(&entry(resource("reference.odt"), "styles.xml"), LAYOUT).unwrap();
        for attribute in [
            r#"fo:page-width="21cm""#,
            r#"fo:page-height="29.7cm""#,
            r#"fo:margin-top="2cm""#,
            r#"fo:margin-bottom="3cm""#,
            r#"fo:margin-left="2.5cm""#,
            r#"fo:margin-right="1.2cm""#,
            r#"<style:paragraph-properties fo:line-height="150%" fo:hyphenation-ladder-count"#,
        ] {
            assert!(styles.contains(attribute), "{attribute}");
        }
        // Les marges du pied de page, plus loin dans le modèle, ne changent pas.
        assert!(styles.contains(r#"fo:margin-left="0in" fo:margin-right="0in""#));
    }

    #[test]
    fn modeles_word_et_opendocument_sont_en_a4_avec_des_marges_de_2_5_cm() {
        // 2,5 cm font 1 417 vingtièmes de point.
        assert!(entry(resource("reference.docx"), "word/document.xml")
            .contains(r#"<w:pgSz w:w="11906" w:h="16838" /><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" "#));
        let styles = entry(resource("reference.odt"), "styles.xml");
        for attribute in [
            r#"fo:page-width="21cm""#,
            r#"fo:page-height="29.7cm""#,
            r#"fo:margin-top="2.5cm""#,
            r#"fo:margin-bottom="2.5cm""#,
            r#"fo:margin-left="2.5cm""#,
            r#"fo:margin-right="2.5cm""#,
        ] {
            assert!(styles.contains(attribute), "{attribute}");
        }
    }

    #[test]
    fn modele_inattendu_est_refuse() {
        assert!(docx_document("<w:body></w:body>", LAYOUT).is_err());
        assert!(docx_styles("<w:styles></w:styles>", LAYOUT).is_err());
        assert!(odt_styles("<office:styles></office:styles>", LAYOUT).is_err());
    }

    #[test]
    fn copie_du_modele_garde_ses_fichiers_dans_l_ordre() {
        let dir = std::env::temp_dir().join(format!("schreibdrang-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        for name in ["reference.docx", "reference.odt"] {
            let source = dir.join(name);
            let target = dir.join(format!("copie-{name}"));
            fs::write(&source, resource(name)).unwrap();
            reference_with_layout(&source, &target, LAYOUT).unwrap();
            let names = |bytes: &[u8]| {
                let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes.to_vec())).unwrap();
                (0..zip.len()).map(|index| zip.by_index_raw(index).unwrap().name().to_string()).collect::<Vec<_>>()
            };
            let copy = fs::read(&target).unwrap();
            assert_eq!(names(&copy), names(resource(name)));
            let styles = if name == "reference.odt" { "styles.xml" } else { "word/styles.xml" };
            assert!(entry(&copy, styles).contains(if name == "reference.odt" { "fo:line-height=\"150%\"" } else { "w:line=\"360\"" }));
        }
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn les_exports_d_un_texte_vanilla_portent_sa_mise_en_page() {
        let dir = std::env::temp_dir().join(format!("schreibdrang-test-export-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let text = "Un premier paragraphe.\n\nUn second paragraphe.\n";
        export(&dir.join("texte.docx"), "docx", text, Some(LAYOUT), None).unwrap();
        let docx = fs::read(dir.join("texte.docx")).unwrap();
        assert!(entry(&docx, "word/document.xml").contains(r#"w:top="1134""#));
        assert!(entry(&docx, "word/styles.xml").contains(r#"w:line="360""#));
        export(&dir.join("texte.odt"), "odt", text, Some(LAYOUT), None).unwrap();
        let odt = fs::read(dir.join("texte.odt")).unwrap();
        assert!(entry(&odt, "styles.xml").contains(r#"fo:margin-top="2cm""#));
        assert!(entry(&odt, "styles.xml").contains(r#"fo:line-height="150%""#));
        export(&dir.join("texte.pdf"), "pdf", text, Some(LAYOUT), None).unwrap();
        assert!(fs::read(dir.join("texte.pdf")).unwrap().starts_with(b"%PDF"));
        fs::remove_dir_all(&dir).unwrap();
    }

    // --- EPUB : contrôle par EPUBCheck (outil de développement, Java) ---
    // Ces tests sont ignorés par défaut : ils demandent Pandoc et EPUBCheck.
    // cargo test -- --ignored epub

    fn epub_essais() -> PathBuf {
        let dir = std::env::temp_dir().join("schreibdrang-epub-essais");
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn epub_source(name: &str) -> String {
        fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/epub").join(name)).unwrap()
    }

    /// Passe un EPUB à EPUBCheck : ni erreur ni avertissement.
    fn epubcheck(path: &Path) -> Result<(), String> {
        // En anglais : la recherche de « ERROR » et « WARNING » ne dépend
        // pas de la langue du système.
        let output = Command::new("epubcheck")
            .args(["--locale", "en"])
            .arg(path)
            .output()
            .map_err(|e| format!("EPUBCheck introuvable ({e})"))?;
        let text = format!("{}{}", String::from_utf8_lossy(&output.stdout), String::from_utf8_lossy(&output.stderr));
        if output.status.success() && !text.contains("ERROR") && !text.contains("WARNING") {
            Ok(())
        } else {
            Err(text)
        }
    }

    #[test]
    #[ignore]
    fn epubcheck_refuse_un_faux_epub() {
        let path = epub_essais().join("faux.epub");
        fs::write(&path, "pas une archive").unwrap();
        assert!(epubcheck(&path).is_err());
    }

    #[test]
    #[ignore]
    fn epub_roman_valide() {
        let path = epub_essais().join("roman.epub");
        export(&path, "epub", &epub_source("roman.md"), None, None).unwrap();
        if let Err(report) = epubcheck(&path) {
            panic!("EPUBCheck refuse roman.epub :\n{report}");
        }
    }

    /// Le texte de toutes les pages XHTML d'un EPUB, et la liste de ses fichiers.
    fn epub_contents(path: &Path) -> (String, Vec<String>) {
        let mut archive = zip::ZipArchive::new(fs::File::open(path).unwrap()).unwrap();
        let mut text = String::new();
        let mut names = Vec::new();
        for index in 0..archive.len() {
            let mut file = archive.by_index(index).unwrap();
            names.push(file.name().to_string());
            if file.name().ends_with(".xhtml") {
                std::io::Read::read_to_string(&mut file, &mut text).unwrap();
            }
        }
        (text, names)
    }

    #[test]
    #[ignore]
    fn epub_piece_et_scenario_valides() {
        let dir = epub_essais();
        let bun = Path::new(&std::env::var("HOME").unwrap()).join(".bun/bin/bun");
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../scripts/essais-epub.ts");
        let status = Command::new(bun).arg(script).arg(&dir).status().expect("Bun introuvable");
        assert!(status.success(), "le script des essais a échoué");

        let mut refused = Vec::new();
        for name in ["antoine", "piece-neuve", "grand-ciel", "grand-ciel-couverture", "scenario-cas", "scenario-sans-scene"] {
            let essai: serde_json::Value = serde_json::from_str(&fs::read_to_string(dir.join(format!("{name}.json"))).unwrap()).unwrap();
            let meta: EpubMeta = serde_json::from_value(essai["meta"].clone()).unwrap();
            let markdown = fs::read_to_string(dir.join(format!("{name}.md"))).unwrap();
            let path = dir.join(format!("{name}.epub"));
            if let Err(error) = export_epub_blocking(&path, essai["kind"].as_str().unwrap(), &markdown, &meta) {
                refused.push(format!("{name} : export impossible : {error}"));
                continue;
            }
            if let Err(report) = epubcheck(&path) {
                refused.push(format!("{name} :\n{report}"));
            }
        }
        assert!(refused.is_empty(), "EPUB refusés :\n{}", refused.join("\n\n"));

        let (text, _) = epub_contents(&dir.join("grand-ciel-couverture.epub"));
        assert!(text.contains("L’été : « tout » &amp; rien") || text.contains("L'été : « tout » &amp; rien"), "titre de la couverture absent");
        assert!(text.contains("Élise Martin"), "auteur absent");
        let (_, names) = epub_contents(&dir.join("grand-ciel.epub"));
        assert!(!names.iter().any(|name| name.ends_with("title_page.xhtml")), "page de titre sans couverture");
        let (text, _) = epub_contents(&dir.join("scenario-cas.epub"));
        assert!(text.contains("&lt;non&gt;") && !text.contains("<non>"), "« <non> » doit rester du texte");
        assert!(text.contains("<sup>er</sup>"), "l'ordinal doit rester en exposant");
        // La liste des personnages porte son propre titre : Pandoc n'en ajoute
        // pas au nom du fichier.
        let (text, _) = epub_contents(&dir.join("antoine.epub"));
        assert!(text.contains("<h1>Personnages</h1>"), "titre de la liste des personnages absent");
        assert!(!text.contains("<h1 class=\"unnumbered\">"), "titre ajouté par Pandoc");
    }
}
