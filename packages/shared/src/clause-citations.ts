const STANDARD = String.raw`(?:ISO|IEC|NBR|ABNT|IATF)`;
const CLAUSE = String.raw`(?:[4-9]|10)\.[1-9]\d?(?:\.[1-9]\d?){0,3}`;

const NAMED_DOCUMENT = String.raw`\b(?:(?:ABNT|NBR|ISO|IEC)(?:[\s/]+(?:ABNT|NBR|ISO|IEC))*(?:\s+\d{3,5}(?:-\d+)?)?|IATF\s+\d{5}|ILAC(?:-G\d+)?|EURAMET(?:\s+cg-\d+)?|cg-\d+|EA-\d+\/\d+|OIML(?:\s+[DR]\s*\d+(?:-\d+)?)?|UKAS(?:\s+LAB\s*\d+)?)`;
const EDITION = String.raw`(?:\s*(?:v\d+(?:\.\d+)*|M:\d{4}|:\d{2}\/\d{4}|:\d{4}|ed\.\s*\d+|\(\d{2}\/\d{4}\)))*`;
const CLAUSE_AFTER_NAME = String.raw`(?:\s*,\s*|\s+)(?:(?:item|cláusula|requisito|seção|clause|section|Abschnitt|Kapitel|Klausel|Anforderung|Ziffer|article|chapitre|exigence|paragraphe|apartado|sección|punto|paragrafo|requisito|sezione|capitolo|clausola|clausule|paragraaf|hoofdstuk|eis|punkt|rozdział|wymaganie|secção|ponto|capítulo)\s+)?[A-Z]?\d+(?:\.\d+)+`;
const SECTION_AFTER_NAME = String.raw`\s*,?\s*§\s*[A-Z]?\d`;

const CITATION_PATTERNS: readonly RegExp[] = [
  new RegExp(String.raw`\(\s*§?\s*${CLAUSE}[a-z]?\s*\)`),
  new RegExp(String.raw`§\s*\d+(?:\.\d+)+`),
  new RegExp(
    String.raw`${NAMED_DOCUMENT}${EDITION}(?:${CLAUSE_AFTER_NAME}|${SECTION_AFTER_NAME}[A-Za-z0-9.()-]*)`,
  ),
  new RegExp(
    String.raw`\b${STANDARD}\b[^.;\n]{0,24}?\b\d{4,5}:(?:19|20)\d{2}\b`,
    "i",
  ),
  new RegExp(
    String.raw`(?:^|[^\p{L}])(?:item|itens|cláusula|cláusulas|requisito|requisitos|clause|clauses|notificação|impacto|aviso|nc|nk|recall|abschnitt|kapitel|klausel|anforderung|ziffer|exigence|exigences|chapitre|paragraphe|apartado|sección|punto|paragrafo|sezione|capitolo|clausola|clausule|paragraaf|hoofdstuk|eis|punkt|rozdział|wymaganie|wymagania|secção|ponto|capítulo|nz|aw)\s+${CLAUSE}\b`,
    "iu",
  ),
];

export function findClauseCitation(text: string): string | null {
  for (const pattern of CITATION_PATTERNS) {
    const match = pattern.exec(text);
    if (match) return match[0].trim();
  }
  return null;
}
