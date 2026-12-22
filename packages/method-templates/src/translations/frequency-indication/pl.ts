import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie tachometru metodą błędu wskazania",
  description:
    "Wzorcowanie tachometrów przez bezpośrednie porównanie wskazanej prędkości obrotowej z wartością odniesienia (rpm). Błąd wskazania E = średni odczyt − wartość odniesienia; niepewność rozszerzona łączy metodą pierwiastka z sumy kwadratów powtarzalność (typ A), rozdzielczość przyrządu, udział wzorca (U ze świadectwa ÷ k z tego samego świadectwa), dryf/starzenie się wzorca i rozdzielczość odczytu wzorca (EA-4/02). Współczynnik rozszerzenia k ze wzoru Welch–Satterthwaite’a + rozkład t-Studenta dla 95,45% (EA-4/02 Załącznik E). Nie istnieje dedykowany przewodnik dziedzinowy dla częstotliwości/prędkości obrotowej — jedynie ogólny EA-4/02. Wersja robocza do przeglądu metrologicznego.",
  "field.pontos_rotacao.label": "Punkty wzorcowania prędkości obrotowej",
  "field.pontos_rotacao.column.valor_referencia.label":
    "Prędkość obrotowa odniesienia (wartość umowna)",
  "field.pontos_rotacao.column.incerteza_referencia.label":
    "Niepewność rozszerzona wzorca (U)",
  "field.pontos_rotacao.column.k_referencia.label":
    "Współczynnik k ze świadectwa wzorca",
  "field.pontos_rotacao.column.resolucao.label": "Rozdzielczość przyrządu",
  "field.pontos_rotacao.column.deriva_padrao.label":
    "Granica dryfu/starzenia wzorca (± największa zmiana)",
  "field.pontos_rotacao.column.u_resolucao_referencia.label":
    "Niepewność rozdzielczości odczytu wzorca",
  "field.pontos_rotacao.column.leitura_1.label": "Odczyt 1",
  "field.pontos_rotacao.column.leitura_2.label": "Odczyt 2",
  "field.pontos_rotacao.column.leitura_3.label": "Odczyt 3",
  "model.erro_rotacao.label": "Błąd wskazania (E)",
  "model.erro_rotacao.quantity.n_i.label": "Średnie wskazanie tachometru",
  "model.erro_rotacao.quantity.n_ref.label": "Prędkość obrotowa odniesienia",
  "model.erro_rotacao.quantity.dn_res.label": "Rozdzielczość tachometru",
  "model.erro_rotacao.quantity.dn_deriva.label":
    "Dryft i starzenie się wzorca odniesienia",
  "model.erro_rotacao.quantity.dn_res_ref.label":
    "Rozdzielczość odczytu wzorca odniesienia",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Wzorcowanie wykonuje się przez bezpośrednie porównanie prędkości obrotowej odniesienia ze wskazaniem tachometru. Błąd wskazania wynosi E = średnie wskazanie − wartość odniesienia.",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "WU",
  "certificate.section.1.item.0.definition":
    "Wartość umowna prędkości obrotowej odniesienia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition": "Błąd wskazania (wskazanie − WU).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Niepewność rozszerzona (U = k·u_c), z k podanym wraz z wynikiem.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Współczynnik rozszerzenia z rozkładu t-Studenta dla ≈95,45% (Welch–Satterthwaite); zmienia się wraz z efektywną liczbą stopni swobody.",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Niepewność standardową złożoną wyznaczono zgodnie z EA-4/02 (§4.1), łącząc metodą pierwiastka z sumy kwadratów udziały powtarzalności (typ A), rozdzielczości przyrządu, wzorca odniesienia, dryfu/starzenia się wzorca i rozdzielczości odczytu wzorca.",
  "certificate.section.2.paragraph.1":
    "Niepewność rozszerzona wynosi U = k·u_c, przy czym współczynnik rozszerzenia k wyznaczono na podstawie efektywnej liczby stopni swobody (Welch–Satterthwaite) i rozkładu t-Studenta dla prawdopodobieństwa rozszerzenia wynoszącego około 95,45% (EA-4/02 Załącznik E). Ponieważ badanie obejmuje 3 odczyty (mniej niż 10 obserwacji), stały współczynnik k = 2 nie ma zastosowania (EA-4/02 §5.3): k dąży do 2, gdy przeważają składniki typu B, i rośnie, gdy przeważa powtarzalność. Gdy dominuje udział prostokątny (pozostałe łącznie nie przekraczają 0,3 jego wartości), k jest współczynnikiem rozkładu prostokątnego, 1,65 dla 95 % (EA-4/02 §S9.14). Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "certificate.section.2.paragraph.2":
    "Spójność pomiarowa: prędkość obrotowa odniesienia jest spójna pomiarowo z SI (sekunda / herc) poprzez łańcuch wzorcowań wzorca odniesienia zadeklarowany w jego świadectwie; ta metoda nie wprowadza własnego wzorca czasu/częstotliwości. Nie istnieje dedykowany przewodnik dziedzinowy dla prędkości obrotowej/częstotliwości — stosuje się ogólny EA-4/02, który może wymagać uzupełnienia specyficznego dla dziedziny (§1.1).",
  "certificate.section.2.paragraph.3":
    "Niemodelowane udziały dziedzinowe (odtwarzalność montażu/kąta, podstawa czasu/czas bramkowania, kwantyzacja stroboskopu przy odczycie optycznym vs. stykowym) laboratorium uwzględnia, gdy mają zastosowanie — patrz lista „Pominięte składniki” metody, która wskazuje, gdzie i kiedy każdy z nich ma zastosowanie.",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.ponto_1500rpm.label":
    "Punkt 1500 rpm, U_wzorca 1,0 rpm (k=2), rozdzielczość 1 rpm",
  "scenario.ponto_1500rpm_repeti_domina.label":
    "Punkt 1500 rpm z U_wzorca 0,02 rpm — dominuje powtarzalność",
  "governance.summary":
    "Wzorcowanie tachometru metodą błędu wskazania (rpm) przez bezpośrednie porównanie z prędkością obrotową odniesienia. WERSJA ROBOCZA do przeglądu metrologicznego: modeluje powtarzalność, rozdzielczość, wzorzec odniesienia, dryf/starzenie się wzorca i rozdzielczość odczytu wzorca; udziały dziedzinowe (odtwarzalność, podstawa czasu, kwantyzacja stroboskopu) zależą od sytuacji (patrz Pominięte składniki). Nie istnieje dedykowany przewodnik dziedzinowy — jedynie ogólny EA-4/02.",
  "governance.measurand": "E = średni odczyt − wartość odniesienia (rpm)",
  "governance.source.0.section": "Załącznik E (równ. E.1 + Tabela E.1)",
  "governance.source.0.title": "EA-4/02",
  "governance.source.0.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 (suma kwadratów)",
  "governance.conformance.0.note":
    "Udziały sumuje się metodą pierwiastka z sumy kwadratów (RSS), a niepewność rozszerzona wynosi U = k·u_c. Ten szablon sumuje w ten sposób powtarzalność, rozdzielczość, wzorzec odniesienia, dryf/starzenie się wzorca i rozdzielczość odczytu wzorca; k jest obliczane, a nie ustalane na 2.",
  "governance.conformance.1.ref": "EA-4/02 M:2022 (niepewność wzorca)",
  "governance.conformance.1.note":
    "Udział wzorca odniesienia przyjmuje niepewność standardową TAKĄ, JAKĄ PODAJE świadectwo: niepewność rozszerzoną ze świadectwa podzieloną przez współczynnik k TEGO świadectwa. Dlatego u_referencia = incerteza_referencia / k_referencia (k jest podawane, a nie zakładane).",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (rozdzielczość)",
  "governance.conformance.2.note":
    "Rozdzielczość przyrządu traktuje się jako rozkład prostokątny o półszerokości rozdzielczość/2, podzielony przez √3. Dlatego u_resolucao = (resolucao/2)/√3.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Załącznik E",
  "governance.conformance.3.note":
    "Stały współczynnik k = 2 wymaga, aby żaden składnik typu A nie pochodził z mniej niż dziesięciu obserwacji. Ponieważ badanie obejmuje 3 odczyty (ν = n−1 = 2), k wyznacza się z ν_eff ze wzoru Welch–Satterthwaite’a (równ. E.1) i rozkładu t-Studenta dla 95,45% (Tabela E.1); składniki typu B mają ν=∞.",
  "governance.conformance.4.ref": "EA-4/02 M:2022 (spójność pomiarowa)",
  "governance.conformance.4.note":
    "Prędkość obrotowa odniesienia jest spójna pomiarowo z SI (sekunda / herc) poprzez łańcuch wzorcowań wzorca, zadeklarowany w świadectwie wzorca; ta metoda nie wprowadza własnego wzorca czasu/częstotliwości. Nie istnieje dedykowany przewodnik dziedzinowy dla prędkości obrotowej/częstotliwości: stosuje się ogólny EA-4/02, który może wymagać uzupełnienia specyficznego dla dziedziny.",
  "governance.conformance.5.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.5.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t przyjmuje się przy efektywnych stopniach swobody obciętych do najbliższej mniejszej liczby całkowitej, jak przepisują EA-4/02 i NIT-DICLA-021 przy odczycie ich tablicy współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Ta metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre; poza nimi GUM dopuszcza też regułę ułamkową, którą laboratorium może zadeklarować w metodzie.",
  "governance.conformance.6.ref": "EA-4/02 i EURAMET cg-18 (dominujący udział)",
  "governance.conformance.6.note":
    "Zadeklarowany wybór, gdy dominuje jeden udział o rozkładzie prostokątnym, trójkątnym lub w kształcie litery U (pozostałe łącznie nie przekraczają 0,3 jego wartości): współczynnik tego rozkładu. Wynik ma wtedy zasadniczo rozkład tego udziału i metoda efektywnych stopni swobody nie ma zastosowania; k jest współczynnikiem rozkładu dla zadeklarowanego prawdopodobieństwa (1,65 dla prostokątnego przy 95 %), a świadectwo podaje, z którego rozkładu pochodzi. Silnik wskazuje dominujący udział; ekran przeglądu go pokazuje. Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "governance.verificar.0.ref": "EA-4/02 M:2022 (wzorzec odniesienia)",
  "governance.verificar.0.item":
    "Wartość umowna, niepewność rozszerzona U i współczynnik k wzorca odniesienia są wypełniane automatycznie na podstawie wybranego wzorca odniesienia (z możliwością edycji); przed wystawieniem świadectwa sprawdź je ze świadectwem wzorca.",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (dryf wzorca)",
  "governance.verificar.1.item":
    "Granica dryfu/starzenia wzorca odniesienia (deriva_padrao), największa oczekiwana zmiana ± między wzorcowaniami, wchodzi jako rozkład prostokątny, u = granica/√3; jest wypełniana automatycznie na podstawie wybranego wzorca odniesienia, gdy wzorzec deklaruje granicę dryfu (z możliwością edycji); 0 w razie braku historii — sprawdź ze świadectwem.",
  "governance.verificar.2.ref": "EA-4/02 M:2022 (rozdzielczość odczytu wzorca)",
  "governance.verificar.2.item":
    "WARTOŚĆ do podania: niepewność standardowa rozdzielczości ODCZYTU wzorca (u_resolucao_referencia), gdy wartość odniesienia jest ODCZYTYWANA (stroboskop/licznik), a nie jest certyfikowaną wartością umowną. Wpisz 0, gdy odniesieniem jest certyfikowana wartość nastawy; w przeciwnym razie podaj miejsce dziesiętne swojego wzorca.",
  "governance.verificar.3.ref": "EA-4/02 M:2022 (powtarzalność)",
  "governance.verificar.3.item":
    "Powtarzalność (typ A) wykorzystuje niepewność standardową ŚREDNIEJ = s/√n (n=3). Jeżeli wynik dotyczy pojedynczego odczytu zamiast średniej, stosuje się bezpośrednio s — punkt decyzyjny do przeglądu.",
  "governance.verificar.4.ref":
    "EA-4/02 M:2022 (brak przewodnika dziedzinowego)",
  "governance.verificar.4.item":
    "Nie istnieje przewodnik EURAMET cg właściwy dla prędkości obrotowej/częstotliwości — jedynie ogólny EA-4/02. Procedurę wzorcowania, metodę odczytu (optyczna vs. stykowa) i spójność pomiarową z SI (sekunda/herc) musi potwierdzić metrolog; podaj rzeczywisty kod procedury laboratorium.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (udziały dziedzinowe)",
  "governance.verificar.5.item":
    "Udziały dziedzinowe (odtwarzalność montażu/kąta, podstawa czasu/czas bramkowania, kwantyzacja stroboskopu) NIE są ujęte w modelu; dodaj je, gdy zastosowanie odpowiada przypadkowi wskazanemu w Pominiętych składnikach.",
  "governance.omitted.0.appliesWhen":
    "zastosowanie z innym montażem/kątem odczytu niż podczas wzorcowania; dodaj składową, powtarzając serie w różnych położeniach",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (odtwarzalność montażu)",
  "governance.omitted.0.component":
    "Odtwarzalność montażu/kąta odczytu — zmienność przy ponownym ustawianiu czujnika na wale między seriami",
  "governance.omitted.1.appliesWhen":
    "odczyt przez zliczanie impulsów z krótkim oknem czasowym, gdy kwantyzacja podstawy czasu jest istotna w porównaniu z rozdzielczością",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (podstawa czasu)",
  "governance.omitted.1.component":
    "Podstawa czasu / czas bramkowania — okno zliczania częstościomierza wzorca lub przyrządu",
  "governance.omitted.2.appliesWhen":
    "odczyt optyczny stroboskopem (zamiast czujnika stykowego); dodaj krok przestrajania jako składową prostokątną",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (stroboskop)",
  "governance.omitted.2.component":
    "Kwantyzacja stroboskopu — krok przestrajania częstotliwości przy odczycie optycznym stroboskopem",
  "governance.workedExample.source":
    "Przeliczone niezależnie: packages/method-templates/reference/independent-reference.py (dokładne ułamki i mpmath, bez kodu produktu) na podstawie wzorów i danych wejściowych przykładu; test porównuje z nim każdą podaną liczbę",
};
