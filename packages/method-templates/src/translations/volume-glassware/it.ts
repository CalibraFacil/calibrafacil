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
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.envelope_agua_fria_5C.label":
    "Caso limite: acqua a 5 °C (conferma l’assenza di errori DOMAIN/EXPONENT)",
  "governance.summary":
    "Taratura gravimetrica di vetreria volumetrica (matraccio tarato / pipetta) alla temperatura di riferimento t0 = 20 °C. L’equazione di misura è stata ripresa dalla guida citata e verificata; l’incertezza è propagata dal motore GUM (senza coefficienti di sensibilità ricavati a mano). BOZZA in attesa di riesame metrologico.",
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
  "governance.conformance.5.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.5.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il fattore k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 per la lettura della loro tabella dei fattori di copertura e come ammette la GUM; il certificato stampa quell’intero. Questo metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre; al di fuori di esse, la GUM ammette anche la regola frazionaria, che il laboratorio può dichiarare nel metodo.",
  "governance.conformance.6.ref":
    "EA-4/02 e EURAMET cg-18 (contributo dominante)",
  "governance.conformance.6.note":
    "Scelta dichiarata quando domina un contributo rettangolare, triangolare o a U (gli altri sommano al massimo 0,3 volte quello): il fattore di quella distribuzione. L’uscita ha allora essenzialmente la distribuzione di quel contributo e il metodo dei gradi di libertà effettivi non è applicabile; k è il fattore della distribuzione per la probabilità dichiarata (1,65 per quella rettangolare al 95 %), e il certificato indica da quale distribuzione proviene. Il motore individua il contributo dominante; la schermata di revisione lo mostra. Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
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
  "field.determinacoes.column.t_a.label": "Temperatura dell’aria (t_A0)",
  "field.determinacoes.column.amplitude_t_w.label":
    "Massima differenza di temperatura nell’acqua (t_max − t_min)",
  "field.determinacoes.column.pureza_agua.label":
    "Limite della differenza di densità per la purezza dell’acqua (ppm)",
  "field.determinacoes.column.u_evaporacao.label":
    "Incertezza tipo dell’evaporazione (u(δV_evap))",
  "model.volume_v0.quantity.dt_w.label":
    "Disomogeneità della temperatura dell’acqua",
  "model.volume_v0.quantity.dt_s.label":
    "Differenza di temperatura tra l’acqua e lo strumento",
  "model.volume_v0.quantity.drho_w_form.label":
    "Formula della densità dell’acqua (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Purezza dell’acqua",
  "model.volume_v0.quantity.dv_evap.label": "Evaporazione",
  "scenario.balao_1000mL_cg19.label":
    "Matraccio da 1000 mL (EURAMET cg-19 v4.1, Esempio 1)",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è propagata secondo la EA-4/02 dalle incertezze delle grandezze d’ingresso dell’equazione (5) della EURAMET cg-19: le pesate, la temperatura dell’acqua, la disomogeneità di tale temperatura e la sua differenza da quella dello strumento (cg-19 §6.3.2), la densità dell’acqua con l’incertezza della formula di Tanaka e quella della purezza dell’acqua (§6.3.3), la densità dell’aria con quella della formula CIPM (§6.3.4), la densità dei pesi di riferimento, il coefficiente di dilatazione, e i termini di lettura del menisco (§6.3.7.1), di evaporazione (§6.3.8) e di ripetibilità (§6.3.9).",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W(t_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep (ISO 4787 / cg-19 Eq. 5 e Eq. 16)",
  "governance.conformance.7.ref": "cg-19 (termini dell’equazione 5)",
  "governance.conformance.7.note":
    "L’equazione 5 della cg-19 contiene termini che il modello include: δt_W, la disomogeneità della temperatura dell’acqua, rettangolare con semiampiezza (t_max − t_min)/2; δt_s, la differenza tra la temperatura dell’acqua e quella dello strumento, rettangolare con semiampiezza |t_A0 − t_W|/8 (l’approccio prudente della guida); δρ_W,form, l’incertezza della formula di Tanaka, 4,5 × 10⁻⁷ g/mL, che la guida dice di sommare; δρ_W, la purezza dell’acqua, rettangolare con il limite in ppm che il laboratorio dichiara (da pochi ppm per acqua pura di composizione controllata a 20 ppm); ΔV_evap, l’evaporazione. L’incertezza della formula CIPM della densità dell’aria (2,4 × 10⁻⁴ relativa) è già dentro u(ρ_A), come nell’equazione 12 della guida.",
  "governance.conformance.8.ref": "cg-19 (Esempio 1)",
  "governance.conformance.8.note":
    "L’esempio del matraccio da 1000 mL è riprodotto nelle cifre stampate di u (0,017 mL), ν_eff (19) e U (0,036 mL). Due differenze hanno causa nella guida stessa: il volume risulta 999,622 mL e non 999,628 mL, perché la densità dell’acqua secondo Tanaka a 19,11 °C è 0,998386 g/mL e il volume stampato presuppone 0,998381 g/mL senza dire perché; e k risulta 2,14 e non 2,15, perché il motore prende k a ν = 19, l’intero immediatamente inferiore a ν_eff, mentre la guida legge la riga ν = 18 della tabella. L’incertezza della temperatura entra una sola volta, tramite la formula di Tanaka e il termine di dilatazione; la guida somma u(ρ_W,t) = 1,24 × 10⁻⁶ g/mL dove la sua equazione 10 dà 8,86 × 10⁻⁷ g/mL con il suo stesso u(t_W) = 0,0045 °C.",
  "governance.verificar.8.ref": "cg-19 (temperatura, purezza ed evaporazione)",
  "governance.verificar.8.item":
    "Indica per ogni determinazione la temperatura dell’aria (per la differenza tra acqua e strumento), la massima differenza di temperatura misurata nell’acqua, il limite di purezza dell’acqua in ppm e l’incertezza tipo dell’evaporazione (zero quando la pesata segue la regolazione del menisco o lo strumento è tappato).",
  "governance.omitted.1.ref": "cg-19 (correlazione tra le pesate)",
  "governance.omitted.1.component":
    "la correlazione r(I_L, I_E) tra le pesate del recipiente pieno e vuoto, che la guida definisce debole e forse trascurabile senza darle un valore",
  "governance.omitted.1.appliesWhen":
    "quando il laboratorio l’ha stimata: dichiarala come correlazione tra I_L e I_E nel modello",
  "governance.omitted.2.ref": "cg-19 (massa)",
  "governance.omitted.2.component":
    "δm, influenze sulla massa che u(I_L) e u(I_E) non coprono, per le quali la guida non dà un valore",
  "governance.omitted.2.appliesWhen": "quando il laboratorio le individua",
  "certificate.section.1.item.3.definition":
    "Incertezza estesa U = k·u_c, con k ricavato dai gradi di libertà effettivi mediante Welch–Satterthwaite (t di Student, 95,45 %).",
  "certificate.section.2.paragraph.1":
    "Il fattore di copertura k non è fissato a 2: i gradi di libertà effettivi sono stimati con la formula di Welch–Satterthwaite (cg-19 §6.7 Eq. 28 / EA-4/02 Appendice E) e da essi si ricava il k della t di Student per il 95,45 %; la componente di ripetibilità, con gradi di libertà finiti (ν = n − 1), rende finito ν_eff (cfr. cg-19 §7.1.5).",
  "governance.conformance.4.note":
    "Fattore di copertura k NON fissato a 2: ν_eff stimato con Welch–Satterthwaite e k della t di Student per il 95,45 % ricavato dal motore, come nella tabella dei fattori di copertura della EA-4/02 e nell’esempio della cg-19. La componente ΔV_rep, con ν finito, rende finito ν_eff → k > 2 (cfr. l’esempio della cg-19: ν_eff = 19 → k = 2,14).",
  "governance.workedExample.source":
    "Ricalcolato in modo indipendente: packages/method-templates/reference/independent-reference.py (frazioni esatte e mpmath, senza codice del prodotto) a partire dalle formule e dagli input dell’esempio; il test confronta con esso ogni numero dichiarato; k dalla distribuzione t di Student al 95,45 % con il ν_eff di Welch–Satterthwaite troncato all’intero immediatamente inferiore",
};
