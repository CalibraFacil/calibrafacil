import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura gravimetrica di volume (vetreria)",
  description:
    "Taratura gravimetrica di vetreria volumetrica (matracci, pipette, burette) a 20 °C: si pesa il recipiente vuoto e pieno d’acqua; la massa d’acqua è convertita in volume con l’equazione ISO 4787 / EURAMET cg-19 Eq. (1), con la densità dell’acqua data dalla formula di Tanaka (Eq. 2). L’incertezza è propagata dal motore GUM a partire dalle incertezze dei dati di ingresso (EA-4/02 / cg-19). Bozza in attesa di riesame metrologico.",
  "field.determinacoes.label": "Determinazioni gravimetriche",
  "field.determinacoes.column.volume_nominal.label":
    "Volume nominale della vetreria",
  "field.determinacoes.column.I_L.label": "Pesata del recipiente pieno (I_L)",
  "field.determinacoes.column.I_E.label": "Pesata del recipiente vuoto (I_E)",
  "field.determinacoes.column.t_w.label": "Temperatura dell’acqua (t_w)",
  "field.determinacoes.column.rho_a.label": "Densità dell’aria (ρ_A)",
  "field.determinacoes.column.rho_b.label":
    "Densità dei pesi di riferimento (ρ_B)",
  "field.determinacoes.column.gamma.label":
    "Coeff. di dilatazione cubica del materiale (γ)",
  "model.volume_v0.label": "Volume a 20 °C (V₀)",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "Metodo gravimetrico (EURAMET cg-19 §6.1 Eq. 5 / §6.4 Eq. 16 / ISO 4787): la massa d’acqua contenuta/erogata è convertita in volume a 20 °C, con la densità dell’acqua data dalla formula di Tanaka (Eq. 2) e la densità dei pesi di riferimento (ρ_B) come grandezza d’ingresso. Il modello somma componenti ausiliarie a valore atteso nullo per la lettura del menisco (ΔV_men) e per la ripetibilità (ΔV_rep).",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume alla temperatura di riferimento di 20 °C.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Densità dell’acqua (Tanaka, cg-19 Eq. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Densità dei pesi di riferimento (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertezza estesa U = k·u_c, con k ricavato dai gradi di libertà effettivi mediante Welch–Satterthwaite (t di Student, 95 %).",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è propagata secondo EA-4/02 a partire dalle incertezze delle grandezze d’ingresso (massa, temperatura, densità dell’aria, densità dei pesi di riferimento, coefficiente di dilatazione), oltre alle componenti ausiliarie di lettura del menisco (cg-19 §6.3.7.1) e di ripetibilità (cg-19 §6.3.9).",
  "certificate.section.2.paragraph.1":
    "Il fattore di copertura k non è fissato a 2: i gradi di libertà effettivi sono stimati con la formula di Welch–Satterthwaite (cg-19 §6.7 Eq. 28 / EA-4/02 Appendice E) e da essi si ricava il k della t di Student per il 95 %; la componente di ripetibilità, con gradi di libertà finiti (ν = n − 1), rende finito ν_eff (cfr. cg-19 §7.1.5).",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.balao_100mL_20C.label": "Matraccio ~100 mL a 20 °C",
  "scenario.envelope_agua_fria_5C.label":
    "Caso limite: acqua a 5 °C (conferma l’assenza di errori DOMAIN/EXPONENT)",
  "governance.summary":
    "Taratura gravimetrica di vetreria volumetrica (matraccio tarato / pipetta) alla temperatura di riferimento t0 = 20 °C. L’equazione di misura è stata ripresa dalla guida citata e verificata; l’incertezza è propagata dal motore GUM (senza coefficienti di sensibilità ricavati a mano). BOZZA in attesa di riesame metrologico.",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t − t0)] + ΔV_men + ΔV_rep (ISO 4787 / cg-19 Eq. 5 e Eq. 16)",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "fonte dell’equazione del volume, citata dalla cg-19",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Appendice E (E.1 Welch–Satterthwaite + Tabella E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 Eq. (5) e Eq. (16)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, dove Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Le componenti ΔV hanno valore atteso nullo: portano solo un’incertezza tipo e gradi di libertà propri.",
  "governance.conformance.1.ref": "cg-19 Eq. (2)",
  "governance.conformance.1.note":
    "Densità dell’acqua ρ_W dalla formula di Tanaka con coefficienti a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL (trascrizione letterale di p. 6). Incorporata nell’espressione di V0 affinché l’incertezza della temperatura si propaghi attraverso ρ_W e il termine γ (correttamente correlati).",
  "governance.conformance.2.ref": "cg-19 (densità dei pesi)",
  "governance.conformance.2.note":
    "ρ_B (densità dei pesi di riferimento) promossa a grandezza d’ingresso, ricavata dal certificato della serie di pesi o dalla classe OIML R 111-1 (valore predefinito cg-19 = 8,0 g/mL); t0 = 20 °C.",
  "governance.conformance.3.ref": "cg-19 (ripetibilità e menisco)",
  "governance.conformance.3.note":
    "ΔV_rep (ripetibilità, categoria A, u = s(V0)/√n, ν = n − 1) e ΔV_men (lettura del menisco, categoria B, ν = ∞). L’esempio della cg-19 e la ISO 4787 usano n = 10 riempimenti → ν = 9.",
  "governance.conformance.4.ref": "cg-19 Eq. (28) / EA-4/02 Appendice E",
  "governance.conformance.4.note":
    "Fattore di copertura k NON fissato a 2: ν_eff stimato con Welch–Satterthwaite e k della t di Student per il 95 % ricavato dal motore. La componente ΔV_rep, con ν finito, rende finito ν_eff → k > 1,96 (cfr. l’esempio della cg-19: ν_eff = 19 → k ≈ 2,15).",
  "governance.conformance.5.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.5.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il fattore k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 per la lettura della loro tabella dei fattori di copertura e come ammette la GUM; il certificato stampa quell’intero. Questo metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre; al di fuori di esse, la GUM ammette anche la regola frazionaria, che il laboratorio può dichiarare nel metodo.",
  "governance.conformance.6.ref":
    "EA-4/02 e EURAMET cg-18 (contributo dominante)",
  "governance.conformance.6.note":
    "Scelta dichiarata quando domina un contributo rettangolare, triangolare o a U (gli altri sommano al massimo 0,3 volte quello): il fattore di quella distribuzione. L’uscita ha allora essenzialmente la distribuzione di quel contributo e il metodo dei gradi di libertà effettivi non è applicabile; k è il fattore della distribuzione per la probabilità dichiarata (1,65 per quella rettangolare al 95 %), e il certificato indica da quale distribuzione proviene. Il motore individua il contributo dominante; la schermata di revisione lo mostra.",
  "governance.verificar.0.ref":
    "cg-19 / CIPM (incertezze dei dati di ingresso)",
  "governance.verificar.0.item":
    "Le INCERTEZZE TIPO dei dati di ingresso sono valori RAPPRESENTATIVI, tratti dall’esempio svolto della cg-19 v4.1 (Tabella 2). Il metrologo deve sostituirle con quelle dei propri certificati (bilancia, termometro, serie di pesi, densità dell’aria) e con la serie di ripetibilità del laboratorio.",
  "governance.verificar.1.ref": "cg-19 (densità dell’aria)",
  "governance.verificar.1.item":
    "ρ_A è assunta come dato di ingresso; la cg-19 la ricava da T/P/UR ambientali (CIPM). In questa versione viene inserita direttamente.",
  "governance.verificar.2.ref": "cg-19 (densità dei pesi)",
  "governance.verificar.2.item":
    "ρ_B (densità dei pesi di riferimento) deriva dal certificato della serie di pesi o dalla classe OIML R 111-1; il valore predefinito 8,0 g/mL è solo rappresentativo.",
  "governance.verificar.3.ref": "cg-19 / ISO 4787 (ripetibilità)",
  "governance.verificar.3.item":
    "ΔV_rep (ripetibilità): valore provvisorio; il laboratorio definisce u = s(V0)/√n dalla propria serie. I gradi di libertà ν = n − 1 (n = 10 riempimenti → ν = 9) sono ciò che rende finito ν_eff e fa ricavare al motore k > 1,96.",
  "governance.verificar.4.ref": "cg-19 (menisco)",
  "governance.verificar.4.item":
    "ΔV_men (lettura del menisco): valore provvisorio, distribuzione rettangolare (divisore √3) o triangolare (divisore √6) a seconda del sistema ottico; il laboratorio inserisce l’incertezza tipo già ridotta.",
  "governance.verificar.5.item":
    "Lo slug del tipo di apparecchiatura è 'pipeta': vale anche per matraccio tarato / buretta.",
  "governance.verificar.6.ref": "cg-19 (dilatazione cubica)",
  "governance.verificar.6.item":
    "Coefficiente di dilatazione cubica = 3 × lineare (cg-19, nota).",
  "governance.verificar.7.ref": "cg-19 (correlazioni)",
  "governance.verificar.7.item":
    "Nessuna correlazione modellata tra le grandezze d’ingresso (p. es. densità dell’acqua/temperatura trattate tramite la ρ_W(t_w) incorporata).",
  "governance.omitted.0.appliesWhen":
    "strumenti a pistone o variabilità di manipolazione rilevante",
  "governance.omitted.0.ref": "cg-19 (manipolazione)",
  "governance.omitted.0.component":
    "manipolazione dello strumento (pipette a pistone)",
  "governance.omitted.1.appliesWhen":
    "esposizione prolungata o bilancia senza protezione",
  "governance.omitted.1.ref": "cg-19 (evaporazione)",
  "governance.omitted.1.component": "evaporazione",
  "governance.workedExample.source":
    "Ricalcolato in modo indipendente: packages/method-templates/reference/independent-reference.py (frazioni esatte e mpmath, senza codice del prodotto) a partire dalle formule e dagli input dell’esempio; il test confronta con esso ogni numero dichiarato; k dalla distribuzione t di Student al 95 % con il ν_eff di Welch–Satterthwaite troncato all’intero immediatamente inferiore",
};
