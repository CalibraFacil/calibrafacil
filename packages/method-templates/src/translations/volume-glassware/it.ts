import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura gravimetrica di volume (vetreria)",
  description:
    "Taratura gravimetrica di vetreria volumetrica a un tratto (matracci, pipette) a 20 °C: a ogni riempimento si pesa il recipiente vuoto e pieno d’acqua, e la massa d’acqua è convertita in volume con l’equazione ISO 4787 / EURAMET cg-19 Eq. (1), con la densità dell’acqua dalla formula di Tanaka (Eq. 2). Il risultato è la media dei riempimenti, con la ripetibilità s(V₀)/√n dei riempimenti stessi; le incertezze della bilancia, del termometro, del menisco, delle densità dell’aria e dei pesi e del coefficiente di dilatazione sono dati della taratura. L’incertezza è propagata dal motore GUM (EA-4/02 / cg-19). Bozza in attesa di revisione metrologica.",
  "field.ponto.label": "Volume tarato",
  "field.ponto.column.volume_nominal.label": "Volume nominale della vetreria",
  "field.determinacoes.label": "Riempimenti (almeno due)",
  "field.determinacoes.column.I_L.label": "Pesata del recipiente pieno (I_L)",
  "field.determinacoes.column.I_E.label": "Pesata del recipiente vuoto (I_E)",
  "field.determinacoes.column.t_w.label": "Temperatura dell’acqua (t_w)",
  "field.t_a.label": "Temperatura dell’aria (t_A0)",
  "field.amplitude_t_w.label":
    "Massima differenza di temperatura nell’acqua (t_max − t_min)",
  "field.pureza_agua.label":
    "Limite della differenza di densità per la purezza dell’acqua (ppm)",
  "field.u_evaporacao.label": "Incertezza tipo dell’evaporazione (u(δV_evap))",
  "field.rho_a.label": "Densità dell’aria (ρ_A)",
  "field.rho_b.label": "Densità dei pesi di riferimento (ρ_B)",
  "field.gamma.label": "Coeff. di dilatazione cubica del materiale (γ)",
  "field.u_balanca.label":
    "Incertezza tipo di una pesata (taratura e risoluzione della bilancia)",
  "field.u_termometro.label":
    "Incertezza tipo della temperatura dell’acqua (taratura e risoluzione del termometro)",
  "field.u_rho_a.label": "Incertezza tipo della densità dell’aria (u(ρ_A))",
  "field.u_rho_b.label": "Incertezza tipo della densità dei pesi (u(ρ_B))",
  "field.gamma_semiamplitude.label":
    "Semiampiezza del coefficiente di dilatazione (rettangolare)",
  "field.menisco_semiamplitude.label":
    "Semiampiezza della regolazione del menisco di questo strumento (rettangolare)",
  "formula.volume_enchimento.label": "Volume a 20 °C di ciascun riempimento",
  "formula.media_I_L.label": "Media delle pesate del recipiente pieno",
  "formula.media_I_E.label": "Media delle pesate del recipiente vuoto",
  "formula.media_t_w.label": "Media della temperatura dell’acqua",
  "formula.desvio_v0.label": "Scarto tipo dei volumi dei riempimenti (s(V₀))",
  "formula.n_enchimentos.label": "Numero di riempimenti (n)",
  "model.volume_v0.label": "Volume a 20 °C (V₀), media dei riempimenti",
  "model.volume_v0.quantity.I_L.label":
    "Media delle pesate del recipiente pieno",
  "model.volume_v0.quantity.I_E.label":
    "Media delle pesate del recipiente vuoto",
  "model.volume_v0.quantity.t_w.label": "Media della temperatura dell’acqua",
  "model.volume_v0.quantity.dt_w.label":
    "Disomogeneità della temperatura dell’acqua",
  "model.volume_v0.quantity.dt_s.label":
    "Differenza di temperatura tra l’acqua e lo strumento",
  "model.volume_v0.quantity.drho_w_form.label":
    "Formula della densità dell’acqua (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Purezza dell’acqua",
  "model.volume_v0.quantity.rho_a.label": "Densità dell’aria",
  "model.volume_v0.quantity.rho_b.label": "Densità dei pesi di riferimento",
  "model.volume_v0.quantity.gamma.label": "Coefficiente di dilatazione cubica",
  "model.volume_v0.quantity.dv_men.label": "Regolazione del menisco",
  "model.volume_v0.quantity.dv_evap.label": "Evaporazione",
  "model.volume_v0.quantity.dv_rep.label":
    "Ripetibilità della media dei riempimenti",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "Metodo gravimetrico (EURAMET cg-19 §6.1 Eq. 5 / §6.4 Eq. 16 / ISO 4787): a ogni riempimento, la massa d’acqua contenuta o erogata è convertita in volume a 20 °C, con la densità dell’acqua dalla formula di Tanaka (Eq. 2). Il volume dichiarato è la media degli n riempimenti; lo scarto tipo s(V₀) dei volumi dei riempimenti e n sono dichiarati con esso (cg-19 §6.3.9, Nota 1).",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume alla temperatura di riferimento di 20 °C, media dei riempimenti.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Densità dell’acqua (Tanaka, cg-19 Eq. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Densità dei pesi di riferimento (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertezza estesa U = k·u_c, con k ricavato dai gradi di libertà effettivi mediante Welch–Satterthwaite (t di Student, 95,45 %).",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è propagata secondo la EA-4/02 dalle incertezze delle grandezze d’ingresso dell’equazione (5) della EURAMET cg-19, ciascuna quella della taratura stessa: le pesate (bilancia), la temperatura dell’acqua (termometro), la disomogeneità di tale temperatura e la sua differenza da quella dello strumento (cg-19 §6.3.2), la densità dell’acqua con l’incertezza della formula di Tanaka e quella della purezza dell’acqua (§6.3.3), la densità dell’aria (§6.3.4), la densità dei pesi di riferimento, il coefficiente di dilatazione, la regolazione del menisco di questo strumento (§6.3.7.1), l’evaporazione (§6.3.8) e la ripetibilità della media dei riempimenti, u(δV_rep) = s(V₀)/√n (§6.3.9, Eq. 15).",
  "certificate.section.2.paragraph.1":
    "Il fattore di copertura k non è fissato a 2: i gradi di libertà effettivi sono stimati con la formula di Welch–Satterthwaite (cg-19 §6.7 Eq. 28 / EA-4/02 Appendice E), con ν = n − 1 per la ripetibilità, e il k di Student per il 95,45 % ne è ricavato; con pochi riempimenti, k è ben maggiore di 2.",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.pipeta_10mL_tres_enchimentos.label":
    "Pipetta tarata da 10 mL, classe A, tre riempimenti, bilancia da 0,1 mg",
  "scenario.envelope_agua_fria_5C.label":
    "Caso limite: acqua a 5 °C (conferma l’assenza di errori DOMAIN/EXPONENT)",
  "governance.summary":
    "Taratura gravimetrica di vetreria volumetrica a un tratto (matraccio tarato / pipetta) alla temperatura di riferimento t0 = 20 °C. Il risultato è la media dei riempimenti, come nella cg-19, con la ripetibilità dei riempimenti stessi; l’incertezza è propagata dal motore GUM (senza coefficienti di sensibilità ricavati a mano). BOZZA in attesa di revisione metrologica.",
  "governance.measurand":
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, con le medie degli n riempimenti (ISO 4787 / cg-19 Eq. 5 e Eq. 16)",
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
  "governance.conformance.0.ref": "cg-19 (equazione del volume)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, dove Δm è la media di I_L − I_E sui riempimenti, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). I termini ΔV hanno valore atteso nullo: portano solo un’incertezza tipo e gradi di libertà propri.",
  "governance.conformance.1.ref": "cg-19 (densità dell’acqua)",
  "governance.conformance.1.note":
    "Densità dell’acqua ρ_W dalla formula di Tanaka con i coefficienti a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. Inclusa nell’espressione di V0 perché l’incertezza della temperatura si propaghi tramite ρ_W e il termine γ; l’incertezza della formula stessa, 4,5 × 10⁻⁷ g/mL, è quella della guida e non dipende dal laboratorio.",
  "governance.conformance.2.ref": "cg-19 (ripetibilità)",
  "governance.conformance.2.note":
    "Il volume dichiarato è la media degli n riempimenti della tabella, e u(δV_rep) = s(V₀)/√n viene dai volumi dei riempimenti stessi, con ν = n − 1; la tabella ne chiede almeno due. Il certificato dichiara s(V₀) e n, perché chi fa una sola misura prenda s(V₀) e non s(V₀)/√n. Un laboratorio con una ripetibilità combinata dal proprio storico può dichiararla nel metodo e usarla al posto di s(V₀).",
  "governance.conformance.3.ref": "cg-19 (menisco)",
  "governance.conformance.3.note":
    "La regolazione del menisco dipende dallo strumento: con una scala, la semiampiezza è metà della risoluzione della scala; con un tratto, u = u_p·E, l’incertezza di posizionamento del punto più basso del menisco per l’area della sezione in cui si trova, da inserire come semiampiezza rettangolare √3·u. L’esempio della guida (matraccio da 1000 mL) usa 0,015 mL; una pipetta da 10 mL con stelo di 3,5 mm e u_p = 0,05 mm dà circa 0,0008 mL.",
  "governance.conformance.4.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.4.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come la EA-4/02 e la NIT-DICLA-021 prescrivono per la lettura della loro tabella dei fattori di copertura e come il GUM ammette; il certificato stampa quell’intero. Con tre riempimenti, ν_eff è vicino a 2 e k vicino a 4,5.",
  "governance.conformance.5.ref":
    "EA-4/02 e EURAMET cg-18 (contributo dominante)",
  "governance.conformance.5.note":
    "Scelta dichiarata quando domina un contributo rettangolare, triangolare o a U (gli altri sommano al massimo 0,3 volte quello): il fattore di quella distribuzione. L’uscita ha allora essenzialmente la distribuzione di quel contributo e il metodo dei gradi di libertà effettivi non è applicabile; k è il fattore della distribuzione per la probabilità dichiarata (1,65 per quella rettangolare al 95 %), e il certificato indica da quale distribuzione proviene. Il motore individua il contributo dominante; la schermata di revisione lo mostra. Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "governance.conformance.6.ref": "cg-19 (termini dell’equazione 5)",
  "governance.conformance.6.note":
    "L’equazione 5 della cg-19 contiene termini che il modello include: δt_W, la disomogeneità della temperatura dell’acqua, rettangolare di semiampiezza (t_max − t_min)/2; δt_s, la differenza tra la temperatura dell’acqua e quella dello strumento, rettangolare di semiampiezza |t_A0 − t_W|/8 (l’approccio prudente della guida); δρ_W,form, l’incertezza della formula di Tanaka; δρ_W, la purezza dell’acqua, rettangolare con il limite in ppm che il laboratorio dichiara; ΔV_evap, l’evaporazione. L’incertezza della formula CIPM della densità dell’aria è già compresa in u(ρ_A), come nell’equazione 12 della guida.",
  "governance.conformance.7.ref": "cg-19 (Esempio 1)",
  "governance.conformance.7.note":
    "L’esempio del matraccio da 1000 mL è verificato in un test con i dati della guida, le medie della tabella 1 e lo s(V₀) = 0,044 mL di n = 10 riempimenti, dichiarato come ripetibilità combinata (la guida non stampa i riempimenti): u, ν_eff e U alle cifre stampate. Due differenze hanno causa nella guida stessa: il volume risulta 999,622 mL e non 999,628 mL, perché la densità dell’acqua dalla formula di Tanaka a 19,11 °C è 0,998386 g/mL e il volume stampato presuppone 0,998381 g/mL; e k risulta 2,14, non 2,15, perché il motore prende k a ν = 19, l’intero immediatamente inferiore a ν_eff, mentre la guida legge la riga ν = 18 della tabella.",
  "governance.verificar.0.ref": "cg-19 (densità dell’aria)",
  "governance.verificar.0.item":
    "ρ_A e la sua incertezza vengono dalla misura di temperatura, pressione e umidità dell’aria durante la taratura (formula CIPM, cg-19); inserisci i valori della tua misura.",
  "governance.verificar.1.ref": "cg-19 (densità dei pesi)",
  "governance.verificar.1.item":
    "ρ_B e la sua incertezza vengono dal certificato della serie di pesi o dalla classe OIML R 111-1.",
  "governance.verificar.2.ref": "cg-19 (bilancia e termometro)",
  "governance.verificar.2.item":
    "u_balanca combina la taratura e la risoluzione della bilancia per una pesata; u_termometro, la taratura e la risoluzione del termometro: vengono dai certificati delle tue apparecchiature.",
  "governance.verificar.3.item":
    "L’identificativo del tipo di apparecchiatura è 'pipeta' — vale anche per i matracci tarati.",
  "governance.verificar.4.ref": "cg-19 (dilatazione cubica)",
  "governance.verificar.4.item":
    "Coefficiente di dilatazione cubica = 3 × lineare (cg-19, nota); la semiampiezza è quella del fabbricante o, in mancanza di informazioni, ±5 % di esso.",
  "governance.verificar.5.ref": "cg-19 (correlazioni)",
  "governance.verificar.5.item":
    "Nessuna correlazione modellata tra le grandezze d’ingresso (p. es. densità dell’acqua/temperatura trattate tramite la ρ_W(t_w) incorporata).",
  "governance.verificar.6.ref": "cg-19 (temperatura, purezza ed evaporazione)",
  "governance.verificar.6.item":
    "Inserisci la temperatura dell’aria (per la differenza tra l’acqua e lo strumento), la massima differenza di temperatura misurata nell’acqua, il limite di purezza dell’acqua in ppm e l’incertezza tipo dell’evaporazione (zero quando la pesata segue la regolazione del menisco o lo strumento è tappato).",
  "governance.omitted.0.appliesWhen":
    "strumenti a pistone o variabilità di manipolazione rilevante",
  "governance.omitted.0.ref": "cg-19 (manipolazione)",
  "governance.omitted.0.component":
    "manipolazione dello strumento (pipette a pistone)",
  "governance.omitted.1.appliesWhen":
    "quando il laboratorio l’ha stimata: dichiarala come correlazione tra I_L e I_E nel modello",
  "governance.omitted.1.ref": "cg-19 (correlazione tra le pesate)",
  "governance.omitted.1.component":
    "la correlazione r(I_L, I_E) tra le pesate del recipiente pieno e vuoto, che la guida definisce debole e forse trascurabile senza darle un valore",
  "governance.omitted.2.appliesWhen": "quando il laboratorio le individua",
  "governance.omitted.2.ref": "cg-19 (massa)",
  "governance.omitted.2.component":
    "δm, influenze sulla massa che u(I_L) e u(I_E) non coprono, per le quali la guida non dà un valore",
  "governance.omitted.3.appliesWhen":
    "strumenti graduati: un metodo con una tabella di riempimenti per punto",
  "governance.omitted.3.ref": "cg-19 (vetreria graduata)",
  "governance.omitted.3.component":
    "più punti di una buretta o di un cilindro graduato, ciascuno con i propri riempimenti",
  "governance.workedExample.source":
    "Ricalcolato in modo indipendente: packages/method-templates/reference/independent-reference.py (frazioni esatte e mpmath, senza codice del prodotto) a partire dalle formule e dagli input dell’esempio; il test confronta con esso ogni numero dichiarato; k dalla distribuzione t di Student al 95,45 % con il ν_eff di Welch–Satterthwaite troncato all’intero immediatamente inferiore",
};
