import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Grawimetryczne wzorcowanie objętości (szklane naczynia miarowe)",
  description:
    "Grawimetryczne wzorcowanie szklanych naczyń miarowych (kolb, pipet, biuret) w temperaturze 20 °C: waży się naczynie puste i napełnione wodą; masę wody przelicza się na objętość według równania ISO 4787 / EURAMET cg-19 równ. (1), z gęstością wody ze wzoru Tanaki (równ. 2). Niepewność jest propagowana przez silnik obliczeniowy GUM od niepewności wielkości wejściowych (EA-4/02 / cg-19). Wersja robocza do przeglądu metrologicznego.",
  "field.determinacoes.label": "Pomiary grawimetryczne",
  "field.determinacoes.column.volume_nominal.label":
    "Pojemność nominalna naczynia miarowego",
  "field.determinacoes.column.I_L.label": "Ważenie naczynia napełnionego (I_L)",
  "field.determinacoes.column.I_E.label": "Ważenie naczynia pustego (I_E)",
  "field.determinacoes.column.t_w.label": "Temperatura wody (t_w)",
  "field.determinacoes.column.rho_a.label": "Gęstość powietrza (ρ_A)",
  "field.determinacoes.column.rho_b.label":
    "Gęstość odważników wzorcowych (ρ_B)",
  "field.determinacoes.column.gamma.label":
    "Wsp. rozszerzalności objętościowej materiału (γ)",
  "model.volume_v0.label": "Objętość w 20 °C (V₀)",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Metoda grawimetryczna (EURAMET cg-19 §6.1 równ. 5 / §6.4 równ. 16 / ISO 4787): masę wody zawartej/wylanej przelicza się na objętość w 20 °C, z gęstością wody ze wzoru Tanaki (równ. 2) i gęstością odważników wzorcowych (ρ_B) jako wielkością wejściową. Model dodaje składowe pomocnicze o wartości oczekiwanej równej zeru dla odczytu menisku (ΔV_men) i dla powtarzalności (ΔV_rep).",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Objętość w temperaturze odniesienia 20 °C.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Gęstość wody (Tanaka, cg-19 równ. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Gęstość odważników wzorcowych (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Niepewność rozszerzona U = k·u_c, z k wyznaczonym z efektywnej liczby stopni swobody ze wzoru Welch–Satterthwaite’a (rozkład t-Studenta, 95 %).",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Niepewność standardowa złożona jest propagowana zgodnie z EA-4/02 od niepewności wielkości wejściowych (masa, temperatura, gęstość powietrza, gęstość odważników wzorcowych, współczynnik rozszerzalności), z dodatkiem składowych pomocniczych odczytu menisku (cg-19 §6.3.7.1) i powtarzalności (cg-19 §6.3.9).",
  "certificate.section.2.paragraph.1":
    "Współczynnik rozszerzenia k nie jest ustalany na 2: efektywną liczbę stopni swobody szacuje się ze wzoru Welch–Satterthwaite’a (cg-19 §6.7 równ. 28 / EA-4/02 Załącznik E), a na jej podstawie wyznacza się k z rozkładu t-Studenta dla 95 %; składowa powtarzalności o skończonej liczbie stopni swobody (ν = n − 1) sprawia, że ν_eff jest skończona (por. cg-19 §7.1.5).",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.balao_100mL_20C.label": "Kolba ~100 mL w 20 °C",
  "scenario.envelope_agua_fria_5C.label":
    "Przypadek graniczny: woda o temperaturze 5 °C (potwierdza brak błędu DOMAIN/EXPONENT)",
  "governance.summary":
    "Grawimetryczne wzorcowanie szklanych naczyń miarowych (kolba miarowa / pipeta) w temperaturze odniesienia t0 = 20 °C. Równanie pomiaru odczytano z cytowanego przewodnika i jest z nim zgodne; niepewność jest propagowana przez silnik obliczeniowy GUM (bez ręcznie wyprowadzanych współczynników wrażliwości). WERSJA ROBOCZA do przeglądu metrologicznego.",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t − t0)] + ΔV_men + ΔV_rep (ISO 4787 / cg-19 równ. 5 i równ. 16)",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "źródło równania objętości, przywołane w cg-19",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Załącznik E (E.1 Welch–Satterthwaite + Tabela E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 równ. (5) i równ. (16)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, gdzie Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Składowe ΔV mają wartość oczekiwaną równą zeru: wnoszą jedynie niepewność standardową i własną liczbę stopni swobody.",
  "governance.conformance.1.ref": "cg-19 równ. (2)",
  "governance.conformance.1.note":
    "Gęstość wody ρ_W ze wzoru Tanaki ze współczynnikami a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL (dosłowny zapis ze s. 6). Wbudowana w wyrażenie na V0, aby niepewność temperatury propagowała się przez ρ_W i przez składnik γ (z poprawnie uwzględnioną korelacją).",
  "governance.conformance.2.ref": "cg-19 (gęstość odważników)",
  "governance.conformance.2.note":
    "ρ_B (gęstość odważników wzorcowych) przyjęta jako wielkość wejściowa, pochodząca ze świadectwa kompletu odważników lub z klasy wg OIML R 111-1 (wartość domyślna w cg-19 = 8,0 g/mL); t0 = 20 °C.",
  "governance.conformance.3.ref": "cg-19 (powtarzalność i menisk)",
  "governance.conformance.3.note":
    "ΔV_rep (powtarzalność, typ A, u = s(V0)/√n, ν = n − 1) i ΔV_men (odczyt menisku, typ B, ν = ∞). Przykład z cg-19 i ISO 4787 wykorzystują n = 10 napełnień → ν = 9.",
  "governance.conformance.4.ref": "cg-19 równ. (28) / EA-4/02 Załącznik E",
  "governance.conformance.4.note":
    "Współczynnik rozszerzenia k NIE jest ustalany na 2: ν_eff szacuje się ze wzoru Welch–Satterthwaite’a, a k z rozkładu t-Studenta dla 95 % wyznacza silnik obliczeniowy. Składowa ΔV_rep o skończonym ν sprawia, że ν_eff jest skończone → k > 1,96 (por. przykład z cg-19: ν_eff = 19 → k ≈ 2,15).",
  "governance.conformance.5.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.5.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t przyjmuje się przy efektywnych stopniach swobody obciętych do najbliższej mniejszej liczby całkowitej, jak przepisują EA-4/02 i NIT-DICLA-021 przy odczycie ich tablicy współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Ta metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre; poza nimi GUM dopuszcza też regułę ułamkową, którą laboratorium może zadeklarować w metodzie.",
  "governance.conformance.6.ref": "EA-4/02 i EURAMET cg-18 (dominujący udział)",
  "governance.conformance.6.note":
    "Zadeklarowany wybór, gdy dominuje jeden udział o rozkładzie prostokątnym, trójkątnym lub w kształcie litery U (pozostałe łącznie nie przekraczają 0,3 jego wartości): współczynnik tego rozkładu. Wynik ma wtedy zasadniczo rozkład tego udziału i metoda efektywnych stopni swobody nie ma zastosowania; k jest współczynnikiem rozkładu dla zadeklarowanego prawdopodobieństwa (1,65 dla prostokątnego przy 95 %), a świadectwo podaje, z którego rozkładu pochodzi. Silnik wskazuje dominujący udział; ekran przeglądu go pokazuje.",
  "governance.verificar.0.ref":
    "cg-19 / CIPM (niepewności wielkości wejściowych)",
  "governance.verificar.0.item":
    "NIEPEWNOŚCI STANDARDOWE wielkości wejściowych są wartościami REPREZENTATYWNYMI, wziętymi z przykładu obliczeniowego w cg-19 v4.1 (Tabela 2). Metrolog powinien zastąpić je wartościami z własnych świadectw (waga, termometr, komplet odważników, gęstość powietrza) i serią powtarzalności laboratorium.",
  "governance.verificar.1.ref": "cg-19 (gęstość powietrza)",
  "governance.verificar.1.item":
    "ρ_A przyjęto jako wielkość wejściową; cg-19 wyznacza ją z temperatury/ciśnienia/RH otoczenia (CIPM). W tej wersji wprowadzana bezpośrednio.",
  "governance.verificar.2.ref": "cg-19 (gęstość odważników)",
  "governance.verificar.2.item":
    "ρ_B (gęstość odważników wzorcowych) pochodzi ze świadectwa kompletu odważników lub z klasy wg OIML R 111-1; wartość domyślna 8,0 g/mL jest jedynie reprezentatywna.",
  "governance.verificar.3.ref": "cg-19 / ISO 4787 (powtarzalność)",
  "governance.verificar.3.item":
    "ΔV_rep (powtarzalność): wartość tymczasowa; laboratorium wyznacza u = s(V0)/√n z własnej serii. To liczba stopni swobody ν = n − 1 (n = 10 napełnień → ν = 9) sprawia, że ν_eff jest skończone, a silnik wyznacza k > 1,96.",
  "governance.verificar.4.ref": "cg-19 (menisk)",
  "governance.verificar.4.item":
    "ΔV_men (odczyt menisku): wartość tymczasowa, rozkład prostokątny (dzielnik √3) lub trójkątny (dzielnik √6) w zależności od układu optycznego; laboratorium podaje już przeliczoną niepewność standardową.",
  "governance.verificar.5.item":
    "Slug typu przyrządu to 'pipeta' — dotyczy także kolby miarowej / biurety.",
  "governance.verificar.6.ref": "cg-19 (rozszerzalność objętościowa)",
  "governance.verificar.6.item":
    "Współczynnik rozszerzalności objętościowej = 3 × współczynnik liniowy (cg-19, uwaga).",
  "governance.verificar.7.ref": "cg-19 (korelacje)",
  "governance.verificar.7.item":
    "Brak modelowanych korelacji między wielkościami wejściowymi (np. gęstość wody/temperatura ujęte przez wbudowane ρ_W(t_w)).",
  "governance.omitted.0.appliesWhen":
    "przyrządy tłokowe lub istotna zmienność obsługi",
  "governance.omitted.0.ref": "cg-19 (obsługa)",
  "governance.omitted.0.component": "obsługa przyrządu (pipety tłokowe)",
  "governance.omitted.1.appliesWhen":
    "długotrwała ekspozycja lub waga bez osłony",
  "governance.omitted.1.ref": "cg-19 (parowanie)",
  "governance.omitted.1.component": "parowanie",
  "governance.workedExample.source":
    "Przeliczone niezależnie: packages/method-templates/reference/independent-reference.py (dokładne ułamki i mpmath, bez kodu produktu) na podstawie wzorów i danych wejściowych przykładu; test porównuje z nim każdą podaną liczbę; k z rozkładu t-Studenta dla 95 % z ν_eff według Welcha–Satterthwaite’a obciętym do najbliższej mniejszej liczby całkowitej",
};
