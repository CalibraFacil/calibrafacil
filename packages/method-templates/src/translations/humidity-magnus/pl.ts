import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie termohigrometru (RH) metodą błędu wskazania",
  description:
    "Wzorcowanie termohigrometrów w zakresie wilgotności względnej przez porównanie z odniesieniem temperatury punktu rosy. Wilgotność względną odniesienia oblicza się jako RH = 100·e_w(t_d)/e_w(t) ze wzoru Magnusa (WMO CIMO Załącznik 4.B, nad wodą, ważny od −45 do 60 °C); błąd wskazania wynosi E = RH wskazana − RH odniesienia. Niepewność standardowa złożona jest propagowana przez silnik obliczeniowy GUM poprzez wyrażenia exp() (EA-4/02) i obejmuje składnik przybliżenia samego wzoru Magnusa (prostokątna granica odchylenia). Współczynnik rozszerzenia wynosi k = 2: ponieważ wszystkie wielkości wejściowe są typu B, ν_eff = ∞ (EA-4/02 Załącznik E), a Tabela E.1 daje k = 2,00. Wersja robocza do przeglądu metrologicznego.",
  "field.pontos_umidade.label": "Punkty wzorcowania wilgotności",
  "field.pontos_umidade.column.temperatura.label": "Temperatura powietrza (t)",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Temperatura punktu rosy odniesienia (t_d)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Wskazana wilgotność względna",
  "formula.es_t.label":
    "Ciśnienie pary nasyconej w temperaturze powietrza (e_w(t))",
  "formula.es_td.label": "Ciśnienie pary w temperaturze punktu rosy (e_w(t_d))",
  "formula.ur_referencia.label": "RH odniesienia",
  "model.erro_ur.label": "Błąd wskazania RH (E)",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Wilgotność względną odniesienia oblicza się z temperatury punktu rosy i temperatury powietrza ze wzoru Magnusa (WMO CIMO Załącznik 4.B): RH = 100·e_w(t_d)/e_w(t), przy czym e_w(T) = 6,112·exp(17,62·T/(243,12+T)) hPa. Błąd wskazania wynosi E = RH wskazana − RH odniesienia. Wzór dla wody jest ważny od −45 do 60 °C (WMO Załącznik 4.B); poniżej 0 °C stosuje się zestaw współczynników dla lodu, wykraczający poza zakres tej metody.",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Ciśnienie pary wodnej nasyconej nad wodą (Magnus, WMO Załącznik 4.B, ważne od −45 do 60 °C).",
  "certificate.section.1.item.1.term": "t_d",
  "certificate.section.1.item.1.definition":
    "Temperatura punktu rosy odniesienia.",
  "certificate.section.1.item.2.term": "E",
  "certificate.section.1.item.2.definition":
    "Błąd wskazania RH (wskazana − odniesienia).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Niepewność rozszerzona (U = k·u_c, k = 2).",
  "certificate.section.1.item.4.term": "k",
  "certificate.section.1.item.4.definition":
    "Współczynnik rozszerzenia równy 2 (wszystkie wielkości wejściowe są typu B, ν_eff = ∞; EA-4/02 §5.1, Załącznik E, Tabela E.1).",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Niepewność standardowa złożona jest propagowana zgodnie z EA-4/02 od niepewności wielkości wejściowych (wskazana RH, temperatura, temperatura punktu rosy) przez wyrażenia exp() wzoru Magnusa i powiększona o niepewność przybliżenia samego wzoru (granica odchylenia modelowana jako rozkład prostokątny).",
  "certificate.section.2.paragraph.1":
    "Niepewność rozszerzona wynosi U = k·u_c przy k = 2. Ponieważ wszystkie wielkości wejściowe są typu B, efektywna liczba stopni swobody jest nieskończona (EA-4/02 Załącznik E), a Tabela E.1 daje k = 2,00, co jest zgodne z §5.1 (rozkład normalny i wiarygodna niepewność).",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.ponto_23C_orvalho12C.label":
    "Punkt: powietrze 23 °C, punkt rosy 12 °C, wskazanie 50,5 %RH (w dziedzinie, −45…60 °C)",
  "scenario.envelope_90C.label":
    "Przypadek graniczny (POZA DZIEDZINĄ −45…60 °C): powietrze 90 °C, punkt rosy 85 °C — wyłącznie test numeryczny silnika",
  "governance.summary":
    "Wzorcowanie termohigrometru (wilgotność względna) metodą błędu wskazania względem odniesienia temperatury punktu rosy, ze wzoru Magnusa na ciśnienie pary nasyconej (ważnego od −45 do 60 °C nad wodą). Niepewność standardowa jest propagowana przez wyrażenia exp() w silniku obliczeniowym GUM (bez ręcznie wyprowadzanych współczynników wrażliwości) i obejmuje składnik przybliżenia samego wzoru. Współczynnik k = 2 jest ROZSTRZYGNIĘTY: wszystkie wielkości wejściowe są typu B, zatem ν_eff = ∞, a Tabela E.1 z EA-4/02 daje k = 2,00. WERSJA ROBOCZA do przeglądu metrologicznego.",
  "governance.measurand":
    "E = RH wskazana − RH odniesienia; RH_ref = 100·e_w(t_d)/e_w(t) wg Magnusa (WMO CIMO Załącznik 4.B, nad wodą, od −45 do 60 °C)",
  "governance.source.0.section":
    "Załącznik 4.B — ciśnienie pary nasyconej nad wodą e_w(t) = 6.112·exp(17.62·t/(243.12 + t)) hPa, ważne od −45 do 60 °C; RH = 100·e'_w(p,t_d)/e'_w(p,t)",
  "governance.source.0.title": "WMO No. 8 (Przewodnik CIMO)",
  "governance.source.0.edition": "wyd. 2018 (t. I)",
  "governance.source.1.section":
    "oficjalna strona przewodnika (dostęp do tomów/rozdziałów)",
  "governance.source.1.title": "WMO No. 8 (Przewodnik CIMO) — strona programu",
  "governance.source.1.edition": "ŚOM/CIMO",
  "governance.source.2.section":
    "maksymalny błąd względny 0,597 % zestawu 6.112/17.62/243.12 nad wodą (od −40 do 50 °C) — źródło składnika przybliżenia, NIE WMO",
  "governance.source.2.title":
    "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
  "governance.source.2.edition": "Tabela III (zestaw SA90)",
  "governance.source.3.section":
    "k=2 dla rozkładu normalnego i wiarygodnej niepewności + Załącznik E (typ B ⇒ ν=∞) + Tabela E.1 (ν=∞ ⇒ k=2,00)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "WMO No. 8 Załącznik 4.B",
  "governance.conformance.0.note":
    "Model: RH_ref = 100·e_w(t_d)/e_w(t) (rzeczywiste ciśnienie pary w temperaturze punktu rosy odniesienia t_d względem ciśnienia nasycenia w temperaturze powietrza t); E = RH_ind − RH_ref. Mnożnik 6,112 hPa i współczynnik poprawkowy f(p) skracają się w ilorazie.",
  "governance.conformance.1.ref": "WMO No. 8 Załącznik 4.B",
  "governance.conformance.1.note":
    "Dziedzina ważności: wzór dla wody obowiązuje od −45 do 60 °C (czysta faza). Poniżej 0 °C istnieje odrębny zestaw dla lodu (6,112·exp(22,46·t/(272,62 + t)), od −65 do 0 °C), tutaj niemodelowany.",
  "governance.conformance.2.ref": "Alduchov & Eskridge (1996) Tabela III",
  "governance.conformance.2.note":
    "Zestaw 6,112/17,62/243,12 to zestaw Sonntaga z 1990 r. (SA90); jego maksymalny błąd względny wynosi 0,597 % w zakresie od −40 do 50 °C (najgorszy przypadek w pobliżu −35 °C). Jest to GRANICA odchylenia, modelowana jako prostokątna półszerokość a = 0,597 % ⇒ u = a/√3 (ν = ∞) względem RH odniesienia. Tej liczby NIE ma w załączniku WMO.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Załącznik E + Tabela E.1",
  "governance.conformance.3.note":
    "Współczynnik rozszerzenia ROZSTRZYGNIĘTY: ponieważ żadna wielkość wejściowa nie jest typu A z małą liczbą obserwacji, EA-4/02 uznaje estymatę za wystarczająco wiarygodną; ponieważ wszystkie są typu B, ν_eff = ∞ (Załącznik E), a Tabela E.1 daje k = 2,00, co jest zgodne z k = 2 dopuszczanym przez EA-4/02 dla rozkładu normalnego i wiarygodnej niepewności. Dlatego k ustalono w modelu na 2.",
  "governance.conformance.4.ref": "EA-4/02 M:2022",
  "governance.conformance.4.note":
    "Niepewność standardowa jest propagowana od wielkości wejściowych (wskazana RH, temperatura, temperatura punktu rosy) przez wyrażenia exp() wzoru Magnusa i powiększana o składnik przybliżenia; niepewność rozszerzona wynosi U = k·u_c (wrażliwości symboliczne, bez ręcznie wyprowadzanych współczynników).",
  "governance.verificar.0.ref": "Alduchov & Eskridge (1996) Tabela III",
  "governance.verificar.0.item":
    "WARTOŚĆ do potwierdzenia: półszerokość składnika przybliżenia Magnusa (c_aprox). Domyślnie 0,597 % (granica maksymalna od −40 do 50 °C, zestaw SA90), rozkład prostokątny ⇒ u = a/√3, ν = ∞. W typowych punktach stosowania odchylenie jest mniejsze niż ten najgorszy przypadek — metrolog może uzasadnić mniejszą wartość. Źródło: Alduchov & Eskridge, NIE WMO.",
  "governance.verificar.1.ref": "WMO No. 8 Załącznik 4.B",
  "governance.verificar.1.item":
    "Współczynniki Magnusa (6,112 hPa, 17,62, 243,12 °C) zgadzają się DOKŁADNIE z zestawem dla wody z Załącznika 4.B — nie należy ich zmieniać.",
  "governance.verificar.2.ref": "WMO No. 8 Załącznik 4.B",
  "governance.verificar.2.item":
    "Dziedzina ważności: ta metoda obejmuje wyłącznie fazę nad wodą, od −45 do 60 °C. Poniżej 0 °C stosuje się zestaw dla lodu (poza zakresem). Punkty wzorcowania utrzymuj w przedziale od −45 do 60 °C.",
  "governance.verificar.3.item":
    "Niepewności standardowe wielkości wejściowych są tymczasowymi wartościami reprezentatywnymi (ustal je na podstawie świadectw higrometru punktu rosy z chłodzonym lustrem / termometru / rozdzielczości przyrządu).",
  "governance.verificar.4.ref": "EA-4/02 M:2022 Załącznik E",
  "governance.verificar.4.item":
    "k = 2 jest rozstrzygnięte (wszystkie wielkości wejściowe typu B ⇒ ν_eff = ∞ ⇒ Tabela E.1 daje 2,00), a nie założone. Jeżeli kiedyś dojdzie składnik typu A z małą liczbą obserwacji (np. kolumna powtarzanych odczytów), usuń stałe coverageFactor, aby silnik wyznaczył k z rozkładu t-Studenta (ν_eff).",
  "governance.verificar.5.item":
    "Założenie t_d ≈ t_wody; brak składnika gradientu temperatury między czujnikiem a odniesieniem.",
  "governance.verificar.6.item":
    "Rozdzielczość i niestabilność krótkoterminowa odczytu przyrządu.",
  "governance.verificar.7.item":
    "Niepewność standardowa termometru odniesienia.",
  "governance.verificar.8.item":
    "Niepewność standardowa higrometru punktu rosy z chłodzonym lustrem (odniesienia).",
  "governance.verificar.9.item":
    "Pole procedureCode zawiera kreskę (—) jako symbol zastępczy; zdefiniuj kod procedury laboratorium w treści świadectwa.",
  "governance.omitted.0.appliesWhen": "temperatura poniżej 0 °C",
  "governance.omitted.0.ref": "WMO No. 8 Załącznik 4.B",
  "governance.omitted.0.component":
    "Współczynniki Magnusa dla lodu (inny zestaw współczynników)",
  "governance.omitted.1.appliesWhen":
    "istotny gradient temperatury między czujnikiem a odniesieniem",
  "governance.omitted.1.ref": "WMO No. 8 Załącznik 4.B",
  "governance.omitted.1.component":
    "Składnik gradientu temperatury (założenie t_d ≈ t_wody)",
  "governance.workedExample.source":
    "Przeliczone niezależnie: packages/method-templates/reference/independent-reference.py (dokładne ułamki i mpmath, bez kodu produktu) na podstawie wzorów i danych wejściowych przykładu; test porównuje z nim każdą podaną liczbę",
};
