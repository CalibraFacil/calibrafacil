import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie multimetru (napięcie stałe DC) metodą błędu wskazania",
  description:
    "Wzorcowanie multimetrów cyfrowych przy napięciu stałym (DC) przez bezpośrednie porównanie wskazania ze źródłem/kalibratorem odniesienia. Błąd wskazania E = średni odczyt − wartość nastawy (EA-4/02, równ. S9.1); niepewność jako pierwiastek z sumy kwadratów powtarzalności/niestabilności krótkoterminowej (typ A), rozdzielczości (rozkład prostokątny, ½·rozdzielczość/√3, EA-4/02) i wzorca (niepewność rozszerzona U ze świadectwa podzielona przez k z tego samego świadectwa, EA-4/02). Współczynnik rozszerzenia k wynika z rozkładu t-Studenta z efektywną liczbą stopni swobody (Welch–Satterthwaite) dla około 95,45 %, jak zaleca cg-15 v3.0: przy 3 odczytach powtarzalność jest wyznaczana metodą typu A na podstawie mniej niż dziesięciu obserwacji, a stały współczynnik k = 2 może dać prawdopodobieństwo rozszerzenia mniejsze niż 95 % (EA-4/02). Tylko DC; AC odłożone. Wersja robocza do przeglądu metrologicznego.",
  "field.pontos_tensao.label": "Punkty wzorcowania napięcia DC",
  "field.pontos_tensao.column.valor_referencia.label":
    "Zadane napięcie odniesienia (wartość umowna)",
  "field.pontos_tensao.column.incerteza_referencia.label":
    "Niepewność rozszerzona wzorca (U)",
  "field.pontos_tensao.column.k_referencia.label":
    "Współczynnik k ze świadectwa wzorca",
  "field.pontos_tensao.column.resolucao.label": "Rozdzielczość przyrządu",
  "field.pontos_tensao.column.leitura_1.label": "Odczyt 1",
  "field.pontos_tensao.column.leitura_2.label": "Odczyt 2",
  "field.pontos_tensao.column.leitura_3.label": "Odczyt 3",
  "model.erro_tensao.label": "Błąd wskazania (E)",
  "model.erro_tensao.quantity.V_i.label": "Średnie wskazanie multimetru",
  "model.erro_tensao.quantity.V_S.label": "Napięcie podane przez wzorzec",
  "model.erro_tensao.quantity.dV_res.label": "Rozdzielczość multimetru",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Wzorcowanie wykonuje się przez bezpośrednie porównanie zadanego napięcia stałego odniesienia (źródło/kalibrator) ze wskazaniem multimetru. Błąd wskazania wynosi E = średni odczyt − wartość nastawy (EA-4/02 §S9.3, równ. S9.1).",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "WU",
  "certificate.section.1.item.0.definition":
    "Wartość umowna zadanego napięcia odniesienia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition": "Błąd wskazania (wskazanie − WU).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Niepewność rozszerzona (U = k·u_c), z k podanym wraz z wynikiem.",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Niepewność standardową złożoną wyznaczono zgodnie z EA-4/02 jako pierwiastek z sumy kwadratów udziałów powtarzalności/niestabilności krótkoterminowej, rozdzielczości (składowa prostokątna o półszerokości ½·rozdzielczości, EA-4/02 §S9.7) i wzorca odniesienia (EA-4/02 §S9.6); trzy podawane udziały są zgodne z cg-15 v3.0 §5.2.3.1.",
  "certificate.section.2.paragraph.1":
    "Współczynnik rozszerzenia k jest współczynnikiem rozkładu t-Studenta z efektywną liczbą stopni swobody ν(eff) złożonej niepewności standardowej (wzór Welcha–Satterthwaite’a, EA-4/02 Załącznik E) dla prawdopodobieństwa rozszerzenia około 95 %, jak zaleca cg-15 v3.0 §5.2.3.4 (Uwaga). Przy 3 odczytach powtarzalność jest wyznaczana metodą typu A na podstawie mniej niż dziesięciu obserwacji i kryterium wiarygodności z EA-4/02 §5.3 dla k = 2 nie jest spełnione: gdy powtarzalność ma znaczący udział w budżecie, k = 2 dałoby prawdopodobieństwo rozszerzenia mniejsze niż 95 % (EA-4/02 §5.4).",
  "certificate.section.2.paragraph.2":
    "Gdy dominuje rozdzielczość (pozostałe udziały łącznie nie przekraczają 0,3 jej wartości), wynikowy rozkład jest zasadniczo prostokątny i metoda efektywnych stopni swobody nie ma zastosowania (EA-4/02 §S9.11 i §S9.14): k jest wtedy współczynnikiem rozkładu prostokątnego, 1,65 dla 95 % (EA-4/02 §S9.12), a deklaracja niepewności podaje, że pochodzi z tego rozkładu. Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "certificate.section.2.paragraph.3":
    "Dotyczy wyłącznie napięcia stałego DC; AC odłożone. Udziały zależne od sytuacji (dryf, offset/nieliniowość/wzmocnienie, temperatura otoczenia i napięcie zasilania kalibratora — EA-4/02 §S9.8; siła termoelektryczna — cg-15 v3.0 §3.4.2.1) laboratorium uwzględnia, gdy mają zastosowanie (patrz lista „Pominięte składniki” metody).",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania (cg-15 v3.0 §5.2.4.1).",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.ponto_10V.label":
    "Punkt 10 V DC, U_wzorca 5 mV (k=2), rozdzielczość 1 mV",
  "scenario.ponto_10V_repeti_domina.label":
    "Punkt 10 V DC z dominującą powtarzalnością: U_wzorca 0,2 mV (k=2), rozdzielczość 0,01 mV",
  "governance.summary":
    "Wzorcowanie multimetru cyfrowego przy napięciu stałym metodą błędu wskazania. WERSJA ROBOCZA do przeglądu metrologicznego: suma kwadratowa (RSS) powtarzalności/niestabilności (typ A), rozdzielczości (prostokątny ½·rozdzielczość/√3, EA-4/02) i wzorca (U ze świadectwa ÷ własne k tego świadectwa, EA-4/02). Współczynnik k wynika z rozkładu t z efektywną liczbą stopni swobody (Welch–Satterthwaite), jak zaleca cg-15 v3.0: przy 3 odczytach stały współczynnik k = 2 może zaniżać U, gdy powtarzalność ma znaczący udział.",
  "governance.measurand":
    "E = średni odczyt − wartość nastawy (EA-4/02, równ. S9.1)",
  "governance.source.0.section":
    "UWAGA dotycząca rozdzielczości DMM i współczynnika rozszerzenia",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v3.0 (02/2015)",
  "governance.source.1.section": "Suplement 2",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 równ. (S9.1)",
  "governance.conformance.0.note":
    "Model błędu wskazania E = odczyt − wartość nastawy odpowiada równ. (S9.1): E_X = Vi_X − V_S (+ poprawki). cg-15 podaje jedynie nagłówki kolumn świadectwa, a nie model.",
  "governance.conformance.1.ref": "cg-15 (składowe niepewności)",
  "governance.conformance.1.note":
    "Podawana niepewność uwzględnia rozdzielczość i niestabilność krótkoterminową przyrządu, sumowane kwadratowo ze składową wzorca (wzorcowania). Są to trzy składowe modelowane w tym szablonie.",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (rozdzielczość)",
  "governance.conformance.2.note":
    "Poprawka na rozdzielczość ma granice ½ najmniej znaczącej cyfry (½·rozdzielczość) ⇒ składowa PROSTOKĄTNA u = (rozdzielczość/2)/√3. (UWAGA w cg-15 dotyczy współczynnika rozszerzenia, a nie dzielnika rozdzielczości.)",
  "governance.conformance.3.ref": "EA-4/02 M:2022 (niepewność kalibratora)",
  "governance.conformance.3.note":
    "Świadectwo kalibratora deklaruje WŁASNY współczynnik rozszerzenia (k=2 w przykładzie z EA-4/02). Dlatego u_referencia = incerteza_referencia / k_referencia — k jest podawane, a nie ustalane na 2.",
  "governance.conformance.4.ref": "cg-15 + EA-4/02 (współczynnik k)",
  "governance.conformance.4.note":
    "cg-15 v3.0 umieszcza współczynnik dla 95 % między 1,65 (dominuje składowa prostokątna) a 2 (dominuje składowa normalna), stwierdza, że nie ma wzoru w postaci zamkniętej na k, i ZALECA wybór k z rozkładu t z efektywną liczbą stopni swobody ν_eff. EA-4/02 dopuszcza stały współczynnik k = 2 tylko wtedy, gdy żaden wkład nie pochodzi z wyznaczenia metodą typu A na podstawie mniej niż dziesięciu obserwacji; tutaj są 3 odczyty. Stąd k = t(ν_eff) według Welcha–Satterthwaite’a, ta sama droga co dla siły/częstotliwości/ważenia.",
  "governance.conformance.5.ref": "cg-15 (deklaracja niepewności)",
  "governance.conformance.5.note":
    "Standardowe stwierdzenie niepewności rozszerzonej: U jest niepewnością standardową pomnożoną przez współczynnik rozszerzenia k, tak że prawdopodobieństwo rozszerzenia odpowiada około 95 %.",
  "governance.conformance.6.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.6.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t przyjmuje się przy efektywnych stopniach swobody obciętych do najbliższej mniejszej liczby całkowitej, jak przepisują EA-4/02 i NIT-DICLA-021 przy odczycie ich tablicy współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Ta metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre; poza nimi GUM dopuszcza też regułę ułamkową, którą laboratorium może zadeklarować w metodzie.",
  "governance.conformance.7.ref": "EA-4/02 i EURAMET cg-18 (dominujący udział)",
  "governance.conformance.7.note":
    "Zadeklarowany wybór, gdy dominuje jeden udział o rozkładzie prostokątnym, trójkątnym lub w kształcie litery U (pozostałe łącznie nie przekraczają 0,3 jego wartości): współczynnik tego rozkładu. Wynik ma wtedy zasadniczo rozkład tego udziału i metoda efektywnych stopni swobody nie ma zastosowania; k jest współczynnikiem rozkładu dla zadeklarowanego prawdopodobieństwa (1,65 dla prostokątnego przy 95 %), a świadectwo podaje, z którego rozkładu pochodzi. Silnik wskazuje dominujący udział; ekran przeglądu go pokazuje. Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "governance.verificar.0.ref": "cg-15 Tabele 1–2",
  "governance.verificar.0.item":
    "ZAKRES: tylko napięcie stałe DC (cg-15 obejmuje także prąd stały DC, rezystancję oraz napięcie/prąd przemienny AC — Tabele 1–2). AC ODŁOŻONE do v1. Prąd stały DC i rezystancja wykorzystują ten sam model błędu wskazania + RSS z własnymi jednostkami (osobne szablony, do dodania po przeglądzie).",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (niepewność kalibratora)",
  "governance.verificar.1.item":
    "Niepewność ROZSZERZONA U ze świadectwa kalibratora (incerteza_referencia) jest wypełniana automatycznie na podstawie wybranego wzorca odniesienia (z możliwością edycji) i poniżej przeliczana na niepewność standardową przez k z tego samego świadectwa; sprawdź ją ze świadectwem.",
  "governance.verificar.2.ref": "cg-15 (niestabilność krótkoterminowa)",
  "governance.verificar.2.item":
    "3 powtórzone odczyty; średnia arytmetyczna. cg-15 traktuje niestabilność krótkoterminową odczytu jako składową budżetu.",
  "governance.verificar.3.item":
    "Stałe n=3, odpowiadające 3 kolumnom odczytów.",
  "governance.verificar.4.item":
    "Niepewność standardowa ŚREDNIEJ = s/√n (n=3). Jeżeli podawany wynik dotyczy pojedynczego odczytu, EA-4/02 stosowałby bezpośrednio s.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (wzorzec odniesienia)",
  "governance.verificar.5.item":
    "Wartość umowna, niepewność rozszerzona U i współczynnik k kalibratora/wzorca odniesienia są wypełniane automatycznie na podstawie wybranego wzorca odniesienia (z możliwością edycji); przed wystawieniem świadectwa sprawdź je ze świadectwem kalibratora.",
  "governance.verificar.6.ref":
    "EA-4/02 M:2022 + cg-15 (udziały zależne od sytuacji)",
  "governance.verificar.6.item":
    "Dodaj składowe zależne od sytuacji, gdy wymaga tego układ pomiarowy: poprawki kalibratora z EA-4/02 (dryf od ostatniego wzorcowania, offset/nieliniowość/wzmocnienie, temperatura otoczenia, napięcie zasilania, wpływ obciążenia wejścia) oraz siłę termoelektryczną (nieskompensowane zero, cg-15). Niemodelowane — patrz Pominięte składniki.",
  "governance.verificar.7.ref": "cg-15 + EA-4/02 (współczynnik k)",
  "governance.verificar.7.item":
    "Uzasadniona DECYZJA (nie kwestia otwarta): k wynika z rozkładu t z ν_eff, jak zaleca cg-15 v3.0, z wyjątkiem sytuacji, gdy dominuje rozdzielczość (pozostałe udziały łącznie nie przekraczają 0,3 jej wartości): wynik ma wtedy zasadniczo rozkład prostokątny, metoda efektywnych stopni swobody nie ma zastosowania, a k jest współczynnikiem rozkładu prostokątnego, 1,65 dla 95 %, jak w przykładzie 100 V w EA-4/02. Silnik wskazuje ten przypadek, a ekran przeglądu go pokazuje. Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "governance.omitted.0.appliesWhen":
    "kalibrator po upływie terminu wzorcowania lub z istotną historią dryfu",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (dryf kalibratora)",
  "governance.omitted.0.component":
    "Dryf kalibratora od ostatniego wzorcowania — składowa prostokątna poprawki δV_S (niemodelowana; wartość podaje laboratorium).",
  "governance.omitted.1.appliesWhen":
    "stosowanie poza warunkami specyfikacji dokładności kalibratora lub punkt odległy od punktów adiustacji",
  "governance.omitted.1.ref":
    "EA-4/02 M:2022 (offset, nieliniowość i wzmocnienie)",
  "governance.omitted.1.component":
    "Wpływ offsetu, nieliniowości i zmian wzmocnienia kalibratora — składowa prostokątna poprawki δV_S.",
  "governance.omitted.2.appliesWhen":
    "temperatura otoczenia poza zakresem specyfikacji kalibratora (np. od 18 °C do 23 °C)",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (temperatura otoczenia)",
  "governance.omitted.2.component":
    "Odchylenie temperatury otoczenia poza określony zakres kalibratora — składowa prostokątna poprawki δV_S.",
  "governance.omitted.3.appliesWhen":
    "napięcie zasilania poza zakresem specyfikacji kalibratora (np. od 210 V do 250 V)",
  "governance.omitted.3.ref": "EA-4/02 M:2022 (napięcie zasilania)",
  "governance.omitted.3.component":
    "Odchylenie napięcia zasilania kalibratora poza określony zakres — składowa prostokątna poprawki δV_S.",
  "governance.omitted.4.appliesWhen":
    "rezystancja obciążenia na zaciskach kalibratora poniżej określonego minimum (np. < 100 kΩ)",
  "governance.omitted.4.ref": "EA-4/02 M:2022 (obciążenie wejścia)",
  "governance.omitted.4.component":
    "Wpływ obciążenia wynikający ze skończonej rezystancji wejściowej DMM — składowa poprawki δV_S.",
  "governance.omitted.5.appliesWhen": "nieskompensowane zero zgodnie z cg-15",
  "governance.omitted.5.ref": "cg-15 (siła termoelektryczna)",
  "governance.omitted.5.component":
    "Siła termoelektryczna (EMF) — nieskompensowane zero.",
  "governance.omitted.6.appliesWhen":
    "wzorcowanie przy prądzie/napięciu przemiennym (AC)",
  "governance.omitted.6.ref": "cg-15 Tabele 1–2",
  "governance.omitted.6.component":
    "Napięcie/prąd AC, reaktancja i faza — metoda tylko dla DC; AC odłożone do v1.",
  "governance.workedExample.source":
    "Przeliczone niezależnie: packages/method-templates/reference/independent-reference.py (dokładne ułamki i mpmath, bez kodu produktu) na podstawie wzorów i danych wejściowych przykładu; test porównuje z nim każdą podaną liczbę",
};
