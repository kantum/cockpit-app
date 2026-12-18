import type { TextViewBlock, TextViewDocument, TextViewInline } from "nsh/base";
import { TextView } from "nsh/base";

export type TitreDoc = { niveau: number; ancre: string; texte: string };
export type SectionDoc = { ancre: string | null; document: TextViewDocument };
export type DocAnalyse = { titres: TitreDoc[]; sections: SectionDoc[] };

function texteInline(inline: TextViewInline): string {
  switch (inline.type) {
    case "text":
      return inline.text;
    case "code":
      return inline.code;
    case "keyboard":
      return inline.text;
    case "math":
      return inline.tex;
    case "image":
      return inline.alt ?? "";
    case "break":
      return " ";
    default:
      return "content" in inline && Array.isArray(inline.content) ? inline.content.map(texteInline).join("") : "";
  }
}

function sansFrontmatter(markdown: string): string {
  return markdown.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");
}

export function analyserMarkdown(markdown: string): DocAnalyse {
  const document = TextView.parse(sansFrontmatter(markdown));
  const titres: TitreDoc[] = [];
  const sections: SectionDoc[] = [];
  let blocs: TextViewBlock[] = [];
  let ancreCourante: string | null = null;
  const rangs = new Map<string, number>();

  const fermerSection = () => {
    if (!blocs.length && ancreCourante === null) return;
    sections.push({ ancre: ancreCourante, document: { blocks: blocs } });
    blocs = [];
  };

  for (const bloc of document.blocks) {
    if (bloc.type === "heading") {
      fermerSection();
      const texte = bloc.content.map(texteInline).join("").trim();
      let ancre = bloc.anchor?.trim() ?? "";
      if (!ancre) {
        const base =
          texte
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]+/gu, "-")
            .replace(/^-|-$/g, "") || "titre";
        const rang = (rangs.get(base) ?? 0) + 1;
        rangs.set(base, rang);
        ancre = rang === 1 ? base : `${base}-${rang - 1}`;
      }
      ancreCourante = ancre;
      blocs = [bloc];
      if (texte) titres.push({ niveau: bloc.level, ancre, texte });
    } else {
      blocs.push(bloc);
    }
  }
  fermerSection();

  if (!sections.length && document.footnotes?.length) {
    sections.push({ ancre: null, document: { blocks: [] } });
  }
  if (document.footnotes?.length && sections.length) {
    const derniere = sections[sections.length - 1];
    derniere.document = { ...derniere.document, footnotes: document.footnotes };
  }
  return { titres, sections };
}
