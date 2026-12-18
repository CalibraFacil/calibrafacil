import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie multimetru (napięcie stałe DC) metodą błędu wskazania",
  description:
    "Wzorcowanie multimetrów cyfrowych przy napięciu stałym (DC) przez bezpośrednie porównanie wskazania ze źródłem/kalibratorem odniesienia. Błąd wskazania E = średni odczyt − wartość nastawy (EA-4/02, równ. S9.1); niepewność jako pierwiastek z sumy kwadratów powtarzalności/niestabilności krótkoterminowej (typ A), rozdzielczości (rozkład prostokątny, ½·rozdzielczość/√3, EA-4/02) i wzorca (niepewność rozszerzona U ze świadectwa podzielona przez k z tego samego świadectwa, EA-4/02). Dla DMM o niskiej rozdzielczości budżet jest zdominowany przez rozdzielczość (rozkład zasadniczo prostokątny): metoda efektywnej liczby stopni swobody z Załącznika E NIE ma zastosowania (EA-4/02) i przyjmuje się współczynnik k=2 zalecany przez cg-15. Tylko DC; AC odłożone. Wersja robocza do przeglądu metrologicznego.",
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
  "formula.media.label": "Średnie wskazanie",
  "formula.erro.label": "Błąd wskazania (E)",
  "formula.desvio_padrao.label": "Odchylenie standardowe eksperymentalne",
  "formula.u_repetibilidade.label": "Niepewność powtarzalności (typ A)",
  "formula.u_resolucao.label": "Niepewność rozdzielczości",
  "formula.u_referencia.label": "Niepewność wzorca odniesienia",
  "formula.u_combinada.label": "Niepewność standardowa złożona",
  "formula.u_expandida.label": "Niepewność rozszerzona (U)",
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
    "Niepewność rozszerzona (U = k·u_c), przy k = 2.",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Niepewność standardową złożoną wyznaczono zgodnie z EA-4/02 jako pierwiastek z sumy kwadratów udziałów powtarzalności/niestabilności krótkoterminowej, rozdzielczości (składowa prostokątna o półszerokości ½·rozdzielczości, EA-4/02 §S9.7) i wzorca odniesienia (EA-4/02 §S9.6); trzy podawane udziały są zgodne z cg-15 §5.1.5.1.",
  "certificate.section.2.paragraph.1":
    "Dla multimetru o niskiej rozdzielczości budżet jest zdominowany przez rozdzielczość, a wynikowy rozkład jest zasadniczo prostokątny. W takim przypadku metoda efektywnej liczby stopni swobody z Załącznika E do EA-4/02 nie ma zastosowania (EA-4/02 §S9.11). Niepewność rozszerzoną podaje się jako niepewność standardową pomnożoną przez współczynnik rozszerzenia k = 2, co odpowiada prawdopodobieństwu rozszerzenia co najmniej 95% — jest to współczynnik ogólnie zalecany przez cg-15 §5.1.5.4, który umieszcza k między 1,65 (gdy dominuje składowa prostokątna) a 2 (gdy dominuje składowa normalna) i wskazuje, że nie istnieje wzór zamknięty na k.",
  "certificate.section.2.paragraph.2":
    "Uwaga: dla konkretnego przykładu 100 V z EA-4/02 §S9.12, zdominowanego przez rozdzielczość, przewodnik podaje k = 1,65 (rozkład prostokątny). Ta metoda przyjmuje k = 2 zgodnie z ogólnym zaleceniem cg-15 §5.1.5.4 — kwestia do potwierdzenia przez metrologa dla każdego zakresu stosowania.",
  "certificate.section.2.paragraph.3":
    "Dotyczy wyłącznie napięcia stałego DC; AC odłożone. Udziały zależne od sytuacji (dryf, offset/nieliniowość/wzmocnienie, temperatura otoczenia i napięcie zasilania kalibratora — EA-4/02 §S9.8; siła termoelektryczna — cg-15 §3.4.6.1) laboratorium uwzględnia, gdy mają zastosowanie (patrz lista „Pominięte składniki” metody).",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania (cg-15 §5.1.6.1).",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.ponto_10V.label":
    "Punkt 10 V DC, U_wzorca 5 mV (k=2), rozdzielczość 1 mV",
  "governance.summary":
    "Wzorcowanie multimetru cyfrowego przy napięciu stałym DC metodą błędu wskazania. WERSJA ROBOCZA do przeglądu metrologicznego: pierwiastek z sumy kwadratów (RSS) powtarzalności/niestabilności (typ A), rozdzielczości (rozkład prostokątny ½·rozdzielczość/√3, EA-4/02) i wzorca (U ze świadectwa ÷ k z tego samego świadectwa, EA-4/02). Ponieważ dominuje rozdzielczość (rozkład zasadniczo prostokątny), Załącznik E do EA-4/02 nie ma zastosowania i przyjmuje się współczynnik k=2 zalecany przez cg-15.",
  "governance.measurand":
    "E = średni odczyt − wartość nastawy (EA-4/02, równ. S9.1)",
  "governance.source.0.section":
    "UWAGA dotycząca współczynnika k dla DMM o niskiej rozdzielczości",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v2.0 (03/2011)",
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
    "Dla DMM o niskiej rozdzielczości budżet jest zdominowany przez rozdzielczość: wynikowy rozkład jest zasadniczo prostokątny, więc metoda efektywnej liczby stopni swobody z Załącznika E NIE ma zastosowania (EA-4/02). cg-15 umieszcza współczynnik dla 95% między 1,65 (dominuje składowa prostokątna) a 2 (dominuje składowa normalna), stwierdza, że nie ma wzoru zamkniętego na k, i ogólnie ZALECA k=2. Stąd U = 2·u_c — decyzja oparta na cytowanym źródle, a nie ścieżka z Załącznika E stosowana dla siły/częstotliwości/ważenia.",
  "governance.conformance.5.ref": "cg-15 (deklaracja niepewności)",
  "governance.conformance.5.note":
    "Standardowe sformułowanie deklaracji niepewności rozszerzonej: U jest niepewnością standardową pomnożoną przez k = 2 (≈95%).",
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
    "DECYZJA oparta na cytowanym źródle (nie sprawa otwarta): dla DMM o niskiej rozdzielczości budżet jest zdominowany przez rozdzielczość (rozkład zasadniczo prostokątny) — Załącznik E do EA-4/02 nie ma zastosowania, a cg-15 ogólnie zaleca k=2. Dla przykładu 100 V EA-4/02 podaje k=1,65 (rozkład czysto prostokątny); przed ustaleniem k=2 potwierdź dla każdego zakresu stosowania, że składowa rozdzielczości rzeczywiście dominuje.",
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
