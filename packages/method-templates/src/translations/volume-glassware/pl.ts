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
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.envelope_agua_fria_5C.label":
    "Przypadek graniczny: woda o temperaturze 5 °C (potwierdza brak błędu DOMAIN/EXPONENT)",
  "governance.summary":
    "Grawimetryczne wzorcowanie szklanych naczyń miarowych (kolba miarowa / pipeta) w temperaturze odniesienia t0 = 20 °C. Równanie pomiaru odczytano z cytowanego przewodnika i jest z nim zgodne; niepewność jest propagowana przez silnik obliczeniowy GUM (bez ręcznie wyprowadzanych współczynników wrażliwości). WERSJA ROBOCZA do przeglądu metrologicznego.",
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
  "governance.conformance.5.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.5.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t przyjmuje się przy efektywnych stopniach swobody obciętych do najbliższej mniejszej liczby całkowitej, jak przepisują EA-4/02 i NIT-DICLA-021 przy odczycie ich tablicy współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Ta metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre; poza nimi GUM dopuszcza też regułę ułamkową, którą laboratorium może zadeklarować w metodzie.",
  "governance.conformance.6.ref": "EA-4/02 i EURAMET cg-18 (dominujący udział)",
  "governance.conformance.6.note":
    "Zadeklarowany wybór, gdy dominuje jeden udział o rozkładzie prostokątnym, trójkątnym lub w kształcie litery U (pozostałe łącznie nie przekraczają 0,3 jego wartości): współczynnik tego rozkładu. Wynik ma wtedy zasadniczo rozkład tego udziału i metoda efektywnych stopni swobody nie ma zastosowania; k jest współczynnikiem rozkładu dla zadeklarowanego prawdopodobieństwa (1,65 dla prostokątnego przy 95 %), a świadectwo podaje, z którego rozkładu pochodzi. Silnik wskazuje dominujący udział; ekran przeglądu go pokazuje. Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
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
  "field.determinacoes.column.t_a.label": "Temperatura powietrza (t_A0)",
  "field.determinacoes.column.amplitude_t_w.label":
    "Największa różnica temperatury w wodzie (t_max − t_min)",
  "field.determinacoes.column.pureza_agua.label":
    "Granica różnicy gęstości z powodu czystości wody (ppm)",
  "field.determinacoes.column.u_evaporacao.label":
    "Niepewność standardowa parowania (u(δV_evap))",
  "model.volume_v0.quantity.dt_w.label": "Niejednorodność temperatury wody",
  "model.volume_v0.quantity.dt_s.label":
    "Różnica temperatury między wodą a przyrządem",
  "model.volume_v0.quantity.drho_w_form.label": "Wzór na gęstość wody (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Czystość wody",
  "model.volume_v0.quantity.dv_evap.label": "Parowanie",
  "scenario.balao_1000mL_cg19.label":
    "Kolba 1000 mL (EURAMET cg-19 v4.1, przykład 1)",
  "certificate.section.2.paragraph.0":
    "Złożoną niepewność standardową propaguje się zgodnie z EA-4/02 z niepewności wielkości wejściowych równania (5) EURAMET cg-19: ważeń, temperatury wody, jej niejednorodności i różnicy względem temperatury przyrządu (cg-19 §6.3.2), gęstości wody z niepewnością wzoru Tanaki i czystości wody (§6.3.3), gęstości powietrza z niepewnością wzoru CIPM (§6.3.4), gęstości odważników wzorcowych, współczynnika rozszerzalności oraz składników odczytu menisku (§6.3.7.1), parowania (§6.3.8) i powtarzalności (§6.3.9).",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W(t_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep (ISO 4787 / cg-19 Eq. 5 i Eq. 16)",
  "governance.conformance.7.ref": "cg-19 (składniki równania 5)",
  "governance.conformance.7.note":
    "Równanie 5 cg-19 zawiera składniki, które model uwzględnia: δt_W, niejednorodność temperatury wody, prostokątny o połowie szerokości (t_max − t_min)/2; δt_s, różnicę temperatury wody i przyrządu, prostokątny o połowie szerokości |t_A0 − t_W|/8 (ostrożne podejście przewodnika); δρ_W,form, niepewność wzoru Tanaki, 4,5 × 10⁻⁷ g/mL, którą według przewodnika trzeba dodać; δρ_W, czystość wody, prostokątny z granicą w ppm, którą deklaruje laboratorium (od kilku ppm dla czystej wody o kontrolowanym składzie do 20 ppm); ΔV_evap, parowanie. Niepewność wzoru CIPM na gęstość powietrza (2,4 × 10⁻⁴ względnie) jest już w u(ρ_A), jak w równaniu 12 przewodnika.",
  "governance.conformance.8.ref": "cg-19 (przykład 1)",
  "governance.conformance.8.note":
    "Przykład kolby 1000 mL odtworzono w wydrukowanych cyfrach u (0,017 mL), ν_eff (19) i U (0,036 mL). Dwie różnice mają przyczynę w samym przewodniku: objętość wynosi 999,622 mL, a nie 999,628 mL, ponieważ gęstość wody według Tanaki w 19,11 °C to 0,998386 g/mL, a wydrukowana objętość zakłada bez wyjaśnienia 0,998381 g/mL; a k wynosi 2,14, a nie 2,15, ponieważ rdzeń obliczeniowy bierze k przy ν = 19, liczbie całkowitej bezpośrednio poniżej ν_eff, podczas gdy przewodnik czyta wiersz ν = 18 tablicy. Niepewność temperatury wchodzi raz, przez wzór Tanaki i składnik rozszerzalności; przewodnik dodaje u(ρ_W,t) = 1,24 × 10⁻⁶ g/mL tam, gdzie jego równanie 10 przy jego własnym u(t_W) = 0,0045 °C daje 8,86 × 10⁻⁷ g/mL.",
  "governance.verificar.8.ref": "cg-19 (temperatura, czystość i parowanie)",
  "governance.verificar.8.item":
    "Podaj dla każdego oznaczenia temperaturę powietrza (dla różnicy między wodą a przyrządem), największą różnicę temperatury zmierzoną w wodzie, granicę czystości wody w ppm i niepewność standardową parowania (zero, gdy ważenie następuje zaraz po ustawieniu menisku lub przyrząd jest zamknięty).",
  "governance.omitted.1.ref": "cg-19 (korelacja między ważeniami)",
  "governance.omitted.1.component":
    "korelacja r(I_L, I_E) między ważeniami pełnego i pustego naczynia, którą przewodnik nazywa słabą i być może pomijalną, nie podając jej wartości",
  "governance.omitted.1.appliesWhen":
    "gdy laboratorium ją oszacowało: zadeklaruj ją w modelu jako korelację między I_L a I_E",
  "governance.omitted.2.ref": "cg-19 (masa)",
  "governance.omitted.2.component":
    "δm, wpływy na masę, których nie obejmują u(I_L) i u(I_E) i dla których przewodnik nie podaje wartości",
  "governance.omitted.2.appliesWhen": "gdy laboratorium je zidentyfikuje",
  "certificate.section.1.item.3.definition":
    "Niepewność rozszerzona U = k·u_c, z k wyznaczonym z efektywnej liczby stopni swobody ze wzoru Welch–Satterthwaite’a (rozkład t-Studenta, 95,45 %).",
  "certificate.section.2.paragraph.1":
    "Współczynnik rozszerzenia k nie jest ustalany na 2: efektywną liczbę stopni swobody szacuje się ze wzoru Welch–Satterthwaite’a (cg-19 §6.7 równ. 28 / EA-4/02 Załącznik E), a na jej podstawie wyznacza się k z rozkładu t-Studenta dla 95,45 %; składowa powtarzalności o skończonej liczbie stopni swobody (ν = n − 1) sprawia, że ν_eff jest skończona (por. cg-19 §7.1.5).",
  "governance.conformance.4.note":
    "Współczynnik rozszerzenia k NIE jest ustalany na 2: ν_eff szacuje się ze wzoru Welch–Satterthwaite’a, a k z rozkładu t-Studenta dla 95,45 % wyznacza silnik obliczeniowy, jak w tablicy współczynników rozszerzenia EA-4/02 i w przykładzie z cg-19. Składowa ΔV_rep o skończonym ν sprawia, że ν_eff jest skończone → k > 2 (por. przykład z cg-19: ν_eff = 19 → k = 2,14).",
  "governance.workedExample.source":
    "Przeliczone niezależnie: packages/method-templates/reference/independent-reference.py (dokładne ułamki i mpmath, bez kodu produktu) na podstawie wzorów i danych wejściowych przykładu; test porównuje z nim każdą podaną liczbę; k z rozkładu t-Studenta dla 95,45 % z ν_eff według Welcha–Satterthwaite’a obciętym do najbliższej mniejszej liczby całkowitej",
};
