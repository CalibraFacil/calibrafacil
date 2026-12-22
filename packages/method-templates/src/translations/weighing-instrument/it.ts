import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura di strumenti per pesare a funzionamento non automatico (NAWI) mediante l’errore di indicazione",
  description:
    "Taratura di strumenti per pesare a funzionamento non automatico (bilance elettroniche) mediante l’errore di indicazione E = indicazione − m_ref (massa convenzionale dei campioni), secondo EURAMET cg-18. Incertezza che combina in somma quadratica ripetibilità (categoria A), arrotondamento a zero e sotto carico, eccentricità, incertezza dei campioni, spinta aerostatica e deriva; fattore di copertura k mediante Welch–Satterthwaite + t di Student al 95,45 % (Appendice B3). Convezione rinviata ({{verify}}). Bozza in attesa di riesame metrologico.",
  "field.pontos_pesagem.label": "Punti di taratura in pesatura",
  "field.pontos_pesagem.column.carga_nominal.label":
    "Carico nominale del punto",
  "field.pontos_pesagem.column.m_ref.label":
    "Massa convenzionale dei campioni (m_ref)",
  "field.pontos_pesagem.column.indicacao.label":
    "Indicazione nella prova di errore (I)",
  "field.pontos_pesagem.column.incerteza_padrao.label":
    "Incertezza estesa dei campioni (U)",
  "field.pontos_pesagem.column.k_referencia.label":
    "Fattore k del certificato del campione",
  "field.pontos_pesagem.column.resolucao.label": "Risoluzione / divisione (d)",
  "field.pontos_pesagem.column.u_empuxo.label":
    "Incertezza della spinta aerostatica (u(δm_B))",
  "field.pontos_pesagem.column.deriva.label":
    "Limite di deriva dei pesi campione (D)",
  "model.erro_indicacao.label": "Errore di indicazione (E)",
  "curveFit.aproximacao_erro.label":
    "Errore di indicazione approssimato da una retta per l’origine (E_appr)",
  "model.erro_indicacao.quantity.I.label": "Indicazione nella prova di errore",
  "model.erro_indicacao.quantity.m_ref.label":
    "Massa convenzionale dei campioni",
  "model.erro_indicacao.quantity.dI_dig0.label": "Arrotondamento a zero",
  "model.erro_indicacao.quantity.dI_digL.label": "Arrotondamento sotto carico",
  "model.erro_indicacao.quantity.dI_rep.label":
    "Ripetibilità di un’indicazione",
  "model.erro_indicacao.quantity.dI_ecc.label": "Eccentricità",
  "model.erro_indicacao.quantity.dm_B.label": "Spinta dell’aria",
  "model.erro_indicacao.quantity.dm_D.label": "Deriva dei campioni",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "La taratura è eseguita per confronto tra la massa convenzionale dei campioni e l’indicazione dello strumento. L’errore di indicazione è E = indicazione − m_ref (EURAMET cg-18 §7.1-1).",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "m_ref",
  "certificate.section.1.item.0.definition":
    "Massa convenzionale dei campioni di riferimento.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Errore di indicazione (indicazione − m_ref).",
  "certificate.section.1.item.2.term": "d",
  "certificate.section.1.item.2.definition": "Risoluzione / divisione.",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition": "Incertezza estesa (U = k·u_c).",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è stata determinata secondo EA-4/02 / cg-18 §7.1.3, combinando in somma quadratica la ripetibilità (categoria A), l’arrotondamento a zero e sotto carico, l’eccentricità, l’incertezza dei campioni, la spinta aerostatica e la deriva.",
  "certificate.section.2.paragraph.1":
    "L’incertezza estesa è U = k·u_c, con il fattore di copertura k determinato a partire dai gradi di libertà effettivi (Welch–Satterthwaite) e dalla distribuzione t di Student per una probabilità di copertura di circa il 95,45 % (cg-18 Appendice B3). k tende a 2 quando prevalgono i contributi di categoria B e aumenta (p. es. ~2,87 a carico nullo) quando prevale la ripetibilità. Quando domina un contributo rettangolare (gli altri sommano al massimo 0,3 volte quello), k è il fattore della distribuzione rettangolare, 1,65 al 95 % (EA-4/02 §S9.14). Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "certificate.section.2.paragraph.2":
    "{{verify}} Il contributo della convezione (§7.1.2.4) non è incluso (rilevante per la classe F1 o superiore).",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.ponto_100g_h1.label":
    "Punto 100 g (cg-18 Appendice H1, classe E2, opzione 1)",
  "scenario.aproximacao_h1.label":
    "Quattro carichi e l’approssimazione dell’errore con una retta per l’origine (cg-18 Appendice H1, spinta dell’aria dalla variazione di temperatura, H1.4/A)",
  "governance.summary":
    "Modello generico per la massa, basato su una guida (EURAMET cg-18): taratura di bilance/NAWI mediante l’errore di indicazione, con il bilancio di incertezza convalidato sull’esempio H1 della guida. Bozza in attesa di riesame metrologico.",
  "governance.measurand": "E = indicazione − m_ref (cg-18)",
  "governance.source.0.title": "EURAMET cg-18",
  "governance.source.0.edition": "v4.0",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.source.2.section": "Tabella 2",
  "governance.source.2.title": "UKAS LAB 14",
  "governance.source.2.edition": "ed.8 (dic. 2025)",
  "governance.conformance.0.ref": "cg-18 (errore di indicazione)",
  "governance.conformance.0.note":
    "E = I − m_ref, dove I è l’indicazione della PROVA DI ERRORE (lettura netta carico−scarico) e m_ref è la massa convenzionale dei campioni. Lo scarto tipo di ripetibilità s deriva da una prova SEPARATA con ≥5 caricamenti: qui le due prove restano distinte.",
  "governance.conformance.1.ref": "cg-18 (incertezza dell’indicazione)",
  "governance.conformance.1.note":
    "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): arrotondamento nelle letture a zero E sotto carico (ciascuna rettangolare d/(2√3)), ripetibilità (categoria A, s) ed eccentricità. In un punto senza pesi (massa di riferimento nulla) l’indicazione è lo zero stesso: contribuiscono solo l’arrotondamento a zero e la ripetibilità, come nell’esempio della guida, e l’arrotondamento sotto carico non entra.",
  "governance.conformance.2.ref":
    "cg-18 (incertezza della massa di riferimento)",
  "governance.conformance.2.note":
    "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: valore certificato U/k, spinta aerostatica e deriva.",
  "governance.conformance.3.ref": "cg-18 (incertezza tipo composta)",
  "governance.conformance.3.note":
    "Combinazione in somma quadratica (RSS), grandezze d’ingresso non correlate.",
  "governance.conformance.4.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.4.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il fattore k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 per la lettura della loro tabella dei fattori di copertura e come ammette la GUM; il certificato stampa quell’intero. Questo metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre; al di fuori di esse, la GUM ammette anche la regola frazionaria, che il laboratorio può dichiarare nel metodo.",
  "governance.conformance.5.ref":
    "EA-4/02 e EURAMET cg-18 (contributo dominante)",
  "governance.conformance.5.note":
    "Scelta dichiarata quando domina un contributo rettangolare, triangolare o a U (gli altri sommano al massimo 0,3 volte quello): il fattore di quella distribuzione. L’uscita ha allora essenzialmente la distribuzione di quel contributo e il metodo dei gradi di libertà effettivi non è applicabile; k è il fattore della distribuzione per la probabilità dichiarata (1,65 per quella rettangolare al 95 %), e il certificato indica da quale distribuzione proviene. Il motore individua il contributo dominante; la schermata di revisione lo mostra. Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "governance.verificar.0.item":
    "La spinta aerostatica u(δm_B) entra come incertezza tipo (u_empuxo); calcolala con le equazioni della spinta aerostatica della cg-18, dalla densità dell’aria o dall’emt della classe del peso. Per i pesi E2/E1 la spinta aerostatica di norma DOMINA il bilancio: non usare 0. Il limite di deriva D dei pesi (deriva: D = k_D·U, con k_D tra 1 e 3, o l’emt della classe in assenza di storico, secondo la cg-18) entra come rettangolare, u(δm_D) = D/√3; è compilato automaticamente dal campione di riferimento selezionato quando il campione dichiara un limite di deriva (modificabile); confrontalo con il certificato. Questo modello prende la spinta aerostatica come incertezza tipo con distribuzione normale; il metodo di bilancia per equilibrio di massa la prende come rettangolare di semiampiezza data. Con la spinta dominante, qui k segue Student (circa 2,00) e là può essere il fattore rettangolare 1,65, il che dà un U di circa il 17 % più piccolo per lo stesso bilancio (nell’esempio di 150 g della guida: 0,00221 g contro 0,00267 g).",
  "governance.verificar.1.item":
    "La convezione dipende dalla situazione: è rilevante per la classe F1 o migliore e dipende dall’acclimatazione; aggiungi u(δm_conv)=Δm_conv/√3 quando si applica.",
  "governance.verificar.2.item":
    "Il divisore della ripetibilità è s (indicazione singola della prova di errore); usa s/√N solo se l’indicazione riportata è la media di N letture. Qui indicacao è una lettura singola, quindi si usa s.",
  "governance.verificar.3.item":
    "La massa convenzionale m_ref, l’incertezza estesa U e il fattore k del peso campione sono compilati automaticamente dal campione di riferimento selezionato (modificabili); confrontali con il certificato del campione prima dell’emissione (cg-18: u(δm_c) = U/k; nella maggior parte dei certificati k=2). Per un carico composto da più pesi, somma i δm_c dei singoli pesi ARITMETICAMENTE (correlati), non in quadratura (cg-18; UKAS LAB 14): la somma aritmetica ≥ somma quadratica, quindi è il trattamento CONSERVATIVO.",
  "governance.verificar.4.item":
    "CONFERMATO (audit su cg-18 Appendice B3 + EA-4/02 Tabella E.1): il fattore di copertura k è CALCOLATO (ν_eff con Welch–Satterthwaite + t di Student bilaterale al 95,45 %) e riproduce la tabella H1 della guida (ν_eff≈15538, k=2,00 nel punto da 100 g). Le formule di copertura sono rimaste invariate. ν_rep = n−1 = 4 vale per esattamente 5 letture di ripetibilità; termini di categoria B con ν=∞.",
  "governance.omitted.0.appliesWhen":
    "classe F1 o migliore; dipende dall’acclimatazione",
  "governance.omitted.0.ref": "cg-18 (convezione)",
  "governance.omitted.0.component": "Convezione u(δm_conv) = Δm_conv/√3",
  "governance.omitted.1.appliesWhen":
    "strumento a più scale di divisione / con più campi di pesatura (d varia con il carico)",
  "governance.omitted.1.ref": "cg-18 (divisione)",
  "governance.omitted.1.component":
    "Divisione unica: il modello usa un solo d (colonna resolucao) sia a zero (d₀) sia sotto carico (d_L), cioè presuppone d₀ = d_L. Per uno strumento a più scale di divisione d_I varia con il carico (nota della cg-18 sugli strumenti a più scale di divisione): inserisci il d del campo parziale di pesatura di ciascun punto.",
  "governance.workedExample.source":
    "EURAMET cg-18 v4.0, Appendice H1/A, opzione 1, carico di 99,9999 g; le cifre stampate dalla guida (errore, contributi, u(E), ν(eff), k e U(E)) e gli altri numeri dichiarati sono verificati con il riferimento indipendente packages/method-templates/reference/independent-reference.py",
  "field.repetibilidade.label": "Prova di ripetibilità",
  "field.repetibilidade.column.carga.label": "Carico di prova",
  "field.repetibilidade.column.leitura_1.label": "Lettura 1",
  "field.repetibilidade.column.leitura_2.label": "Lettura 2",
  "field.repetibilidade.column.leitura_3.label": "Lettura 3",
  "field.repetibilidade.column.leitura_4.label": "Lettura 4",
  "field.repetibilidade.column.leitura_5.label": "Lettura 5",
  "field.excentricidade.label": "Prova di eccentricità",
  "field.excentricidade.column.posicao.label": "Posizione del carico",
  "field.excentricidade.column.indicacao.label":
    "Indicazione nella posizione (I_Li)",
  "field.indicacao_centro.label": "Indicazione con il carico al centro (I_L1)",
  "field.carga_excentricidade.label":
    "Carico della prova di eccentricità (L_ecc)",
  "formula.media_repetibilidade.label": "Media della prova di ripetibilità",
  "formula.variancia.label": "Varianza di un’indicazione (s²)",
  "formula.desvio_padrao.label": "Scarto tipo di un’indicazione (s)",
  "formula.maior_variancia.label":
    "Massima varianza della prova di ripetibilità (s²)",
  "formula.diferenca_excentricidade.label":
    "Differenza dall’indicazione al centro (ΔI_ecc)",
  "formula.diferenca_excentricidade_abs.label":
    "Differenza assoluta dall’indicazione al centro",
  "formula.maior_diferenca_excentricidade.label":
    "Massima differenza di eccentricità (|ΔI_ecc|max)",
  "certificate.section.2.paragraph.3":
    "Lo scarto tipo di ripetibilità dichiarato si riferisce a una singola indicazione, e il maggiore di essi entra nell’incertezza di ogni punto (EURAMET cg-18 §7.1.1.3, §8.3). L’eccentricità è dichiarata con la differenza ΔI_ecc tra l’indicazione in ogni posizione e l’indicazione con il carico al centro, e con la maggiore di esse, che entra nell’incertezza in proporzione al carico (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
  "governance.omitted.2.ref": "cg-18 (incertezza in uso)",
  "governance.omitted.2.component":
    "Incertezza di un risultato di pesata in uso: non è un risultato della taratura. La cg-18 la ammette come informazione allegata al certificato «senza diventarne parte», e dipende da condizioni d’uso che la taratura non misura (variazione di temperatura nel luogo, spinta dell’aria sugli oggetti pesati, intervallo tra le regolazioni, modalità di funzionamento).",
  "governance.omitted.2.appliesWhen":
    "quando il cliente chiede l’incertezza in uso; calcolala con le condizioni d’uso che dichiara",
};
