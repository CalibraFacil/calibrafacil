# Translation glossary (pt-BR → en, fr-CA, es, de, fr-FR, it, nl, pl, pt-PT)

The terms the translated catalogs use, so a word reads the same on every screen. The domain
terms follow the international vocabulary of metrology (VIM, JCGM 200), the GUM
(JCGM 100) and ISO/IEC 17025:2017, in their official translations for French, Spanish and German.
How the catalogs work: [i18n.md](architecture/i18n.md).

- [English](#english-glossary-pt-br--en)
- [Français canadien](#français-canadien-pt-br--fr-ca)
- [Español](#español-pt-br--es)
- [Deutsch](#deutsch-pt-br--de)
- [Français de France](#français-de-france-pt-br--fr-fr)
- [Italiano](#italiano-pt-br--it)
- [Nederlands](#nederlands-pt-br--nl)
- [Polski](#polski-pt-br--pl)
- [Português europeu](#português-europeu-pt-br--pt-pt)

## English glossary (pt-BR → en)

### Style

- US English, sentence case ("Service orders", not "Service Orders"), plain and short. The
  voice matches the pt-BR text: direct, no exclamation marks, no "please" in labels.
- "Sign in" / "Sign out" (verbs), "Email" (one word), "Set up" (verb) / "Setup" (noun).
- Buttons are verbs: "Save", "Issue certificate", "Approve". Keep the object the pt-BR text
  names ("Salvar rascunho" → "Save draft").
- Keep as written: Calibra Fácil, ISO/IEC 17025, ABNT NBR, NIT-DICLA-021, Cgcre, RBC,
  Inmetro, CNPJ, CPF, CEP, NF-e, ICP-Brasil, units and symbols (U, k, u_c, ν(eff)).
- Dates, numbers and money are formatted by the code; never put a format in a translation.

### Laboratory and workflow

| pt-BR                              | en                                                           |
| :--------------------------------- | :----------------------------------------------------------- |
| Laboratório                        | Laboratory (lab in tight labels)                             |
| Calibração / Calibrações           | Calibration / Calibrations                                   |
| Calibração avulsa                  | Standalone calibration                                       |
| Instrumento                        | Instrument                                                   |
| Tipo de instrumento                | Instrument type                                              |
| Família                            | Family                                                       |
| Padrão (de referência) / Padrões   | Reference standard / Standards ("Standard" in a short label) |
| Material de referência             | Reference material                                           |
| Cliente / Clientes                 | Customer / Customers                                         |
| Grupo de clientes                  | Customer group                                               |
| Solicitação (de calibração)        | (Calibration) request                                        |
| Pedido (portal)                    | Request                                                      |
| Ordem de serviço (OS)              | Service order (SO)                                           |
| Entrada · triagem                  | Intake · triage                                              |
| Recebimento (do instrumento)       | Receipt                                                      |
| Coleta / Retirada (do instrumento) | Pickup / Collection                                          |
| Devolução / Entrega                | Return / Delivery                                            |
| Visita (em campo)                  | Visit (on-site visit where it needs saying)                  |
| Bancada                            | Bench                                                        |
| Execução / Executar                | Execution / Run                                              |
| Em execução                        | In progress                                                  |
| Revisão técnica                    | Technical review                                             |
| Em revisão                         | In review                                                    |
| Devolvida (para correção)          | Returned                                                     |
| Aprovação / Aprovar                | Approval / Approve                                           |
| Signatário                         | Signatory                                                    |
| Responsável técnico                | Technical manager                                            |
| Técnico                            | Technician                                                   |
| Proprietário                       | Owner                                                        |
| Rascunho                           | Draft                                                        |
| Meu trabalho                       | My work                                                      |
| Filas                              | Queues                                                       |
| Início / Visão geral               | Home / Overview                                              |
| Cadastros                          | Records                                                      |
| Operação                           | Operations                                                   |
| Qualidade                          | Quality                                                      |
| Financeiro                         | Finance                                                      |
| Relatórios                         | Reports                                                      |
| Configurações                      | Settings                                                     |
| Portal do cliente                  | Customer portal                                              |

### Certificates

| pt-BR                                  | en                      |
| :------------------------------------- | :---------------------- |
| Certificado de calibração              | Calibration certificate |
| Emitir / Emissão                       | Issue / Issuance        |
| Emitido                                | Issued                  |
| Falha na emissão                       | Issuance failed         |
| Revisão (etapa, revisão técnica)       | Review                  |
| Revisão (de certificado) / Retificação | Amendment               |
| Retirar (certificado) / Retirado       | Withdraw / Withdrawn    |
| Liberação (ao cliente)                 | Release                 |
| Envio automático                       | Automatic sending       |
| Assinatura digital                     | Digital signature       |
| Carteira de certificados ICP           | ICP certificate wallet  |
| Verificação (de autenticidade)         | Verification            |
| Selo de acreditação                    | Accreditation mark      |
| Escopo acreditado                      | Accredited scope        |
| Acreditação                            | Accreditation           |

### Measurement and uncertainty

| pt-BR                                       | en                                                         |
| :------------------------------------------ | :--------------------------------------------------------- |
| Grandeza                                    | Quantity                                                   |
| Mensurando                                  | Measurand                                                  |
| Leitura / Indicação                         | Reading / Indication                                       |
| Valor de referência                         | Reference value                                            |
| Valor nominal                               | Nominal value                                              |
| Ponto (de calibração)                       | (Calibration) point                                        |
| Faixa                                       | Range                                                      |
| Resolução                                   | Resolution                                                 |
| Erro / Tendência (de medição, de um padrão) | Error / Bias                                               |
| Tendência (carta de controle)               | Trend                                                      |
| Correção                                    | Correction                                                 |
| Repetibilidade                              | Repeatability                                              |
| Incerteza expandida (U)                     | Expanded uncertainty (U)                                   |
| Incerteza padrão combinada (u_c)            | Combined standard uncertainty (u_c)                        |
| Fator de abrangência (k)                    | Coverage factor (k)                                        |
| Graus de liberdade efetivos (ν(eff))        | Effective degrees of freedom (ν(eff))                      |
| Probabilidade de abrangência                | Coverage probability                                       |
| Orçamento de incerteza                      | Uncertainty budget                                         |
| Fonte de incerteza                          | Uncertainty source                                         |
| Coeficiente de sensibilidade                | Sensitivity coefficient                                    |
| Distribuição (normal, retangular)           | Distribution (normal, rectangular)                         |
| Rastreabilidade                             | Traceability                                               |
| Condições ambientais                        | Environmental conditions                                   |
| Tolerância / Fora de tolerância             | Tolerance / Out of tolerance                               |
| Regra de decisão                            | Decision rule                                              |
| Conforme / Não conforme                     | Pass / Fail (verdict); Conforming / Nonconforming (record) |
| Zona de guarda                              | Guard band                                                 |
| Intervalo de calibração                     | Calibration interval                                       |
| Vencimento / Vence em                       | Due date / Due on                                          |
| Vencido / A vencer                          | Overdue / Due soon                                         |
| Verificação intermediária                   | Intermediate check                                         |
| Carta de controle (CEP)                     | Control chart (SPC)                                        |
| Método / Procedimento                       | Method / Procedure                                         |

### Quality

| pt-BR                        | en                         |
| :--------------------------- | :------------------------- |
| Não conformidade (NC)        | Nonconformity (NC)         |
| Ação corretiva (CAPA)        | Corrective action (CAPA)   |
| Disposição                   | Disposition                |
| Análise de causa             | Root cause analysis        |
| Verificação de eficácia      | Effectiveness check        |
| Ensaio de proficiência (EP)  | Proficiency test (PT)      |
| Comparação interlaboratorial | Interlaboratory comparison |
| Pessoal / Competência        | Personnel / Competence     |
| Autorização (de pessoal)     | Authorization              |
| Treinamento                  | Training                   |
| Reclamação                   | Complaint                  |
| Auditoria                    | Audit                      |

### Finance

| pt-BR                                  | en                             |
| :------------------------------------- | :----------------------------- |
| Orçamento                              | Quote                          |
| Serviço / Tabela de preços             | Service / Price list           |
| Faturamento / Faturar                  | Billing / Bill                 |
| Fatura / Nota fiscal                   | Invoice                        |
| Nota de crédito / Documento de crédito | Credit note / Credit statement |
| Pronto para faturar                    | Ready to bill                  |
| Acordo comercial                       | Commercial agreement           |
| Sob consulta                           | On request                     |

### One pt-BR word, two English labels

These pt-BR words carry a context in the code (`t({ message, context })`), so each meaning
has its own entry in the catalogs. A new use of the word picks the context it means, or adds
one. How it works: [i18n.md](architecture/i18n.md).

| pt-BR    | context             | en           | without a context |
| :------- | :------------------ | :----------- | :---------------- |
| Unidade  | organization unit   | Branch       | Unit (of measure) |
| Valor    | measured value      | Value        | Amount (money)    |
| Valor    | DNS record value    | Value        | Amount (money)    |
| Envio    | bench step          | Submission   | Shipping          |
| Sair     | leave the bench     | Exit         | Sign out          |
| Padrão   | default item        | Default      | Standard          |
| Revisão  | revision number     | Revision     | Review            |
| Prazo    | payment term        | Payment term | Due date          |
| Prazo    | service turnaround  | Lead time    | Due date          |
| Aberta   | opened (age prefix) | Opened       | Open (status)     |
| Enviada  | request submitted   | Submitted    | Sent (status)     |
| Aprovada | review stage        | Approved     | Approved          |

## Français canadien (pt-BR → fr-CA)

French as written in Quebec, for a calibration laboratory: the vocabulary of the VIM
(_Vocabulaire international de métrologie_, JCGM 200, French edition), the GUM
(_Évaluation des données de mesure — Guide pour l'expression de l'incertitude de mesure_)
and ISO/IEC 17025 (_Exigences générales concernant la compétence des laboratoires
d'étalonnages et d'essais_). Where Quebec usage differs from France, Quebec wins, following
the Office québécois de la langue française (OQLF).

### Style

- Address the person as **vous**. Sentence case: only the first word and proper names take
  a capital ("Bons de travail", never "Bons De Travail").
- Quebec words: **courriel** (never "e-mail" or "mail"), **téléverser** (upload),
  **télécharger** (download), **soumission** (a quote, never "devis"), **entente** (agreement),
  **clavarder** (chat), **fin de semaine**, **cellulaire**.
- **Se connecter** / **Se déconnecter** / **Connexion**; **Mot de passe**; **Tableau de
  bord**; **Paramètres** (settings); **Enregistrer** (save); **Annuler**; **Supprimer**;
  **Modifier** (edit); **Ajouter**; **Rechercher**; **Filtrer**.
- Typography (OQLF): a no-break space (U+00A0) before the colon, none before ; ? ! (Quebec
  practice); French quotation marks « » with a no-break space inside when the source quotes
  with “ ”. Keep an ellipsis "…" as the source writes it.
- The apostrophe is the typographic one, **’** (U+2019): "l’étalonnage", "d’un étalon". A
  straight `'` before a placeholder starts an ICU quote and hides it ("l'{name}" shows
  `{name}` as text), so the catalogs never use it.
- Agree adjectives and participles with the French noun, whose gender often differs from the
  Portuguese one: **un étalonnage** (masculine: "Étalonnage approuvé"), **un bon de
  travail**, **une non-conformité**, **une demande**, **un certificat**, **un étalon**. A
  bare status label ("Aberta", "Concluída") takes the gender of the thing the screen lists
  (look at the file the message comes from).
- Plurals: French puts 0 and 1 in `one`. Keep every `=0` branch of the source, translated
  ("0 instrument", singular as French counts zero).
- Keep as written: Calibra Fácil, ISO/IEC 17025, ABNT NBR, NIT-DICLA-021, Cgcre, RBC,
  Inmetro, CNPJ, CPF, CEP, NF-e, NFS-e, ICP-Brasil, Conta Azul, Omie, units and symbols
  (U, k, u_c, ν(eff)), placeholders (`{name}`, `#`), markup tags (`<0>…</0>`).

### Laboratory and workflow

| pt-BR                              | fr-CA                                          |
| :--------------------------------- | :--------------------------------------------- |
| Laboratório                        | Laboratoire                                    |
| Calibração / Calibrações           | Étalonnage / Étalonnages (never "calibration") |
| Calibração avulsa                  | Étalonnage ponctuel                            |
| Instrumento                        | Instrument                                     |
| Tipo de instrumento                | Type d'instrument                              |
| Família                            | Famille                                        |
| Padrão (de referência) / Padrões   | Étalon (de référence) / Étalons                |
| Material de referência             | Matériau de référence                          |
| Cliente / Clientes                 | Client / Clients                               |
| Grupo de clientes                  | Groupe de clients                              |
| Solicitação (de calibração)        | Demande (d'étalonnage)                         |
| Pedido (portal)                    | Demande                                        |
| Ordem de serviço (OS)              | Bon de travail (BT)                            |
| Entrada · triagem                  | Réception · tri                                |
| Recebimento (do instrumento)       | Réception                                      |
| Coleta / Retirada (do instrumento) | Collecte / Récupération                        |
| Devolução / Entrega                | Retour / Livraison                             |
| Visita (em campo)                  | Visite (sur place)                             |
| Bancada                            | Banc (d'étalonnage)                            |
| Execução / Executar                | Exécution / Exécuter                           |
| Em execução                        | En cours                                       |
| Revisão técnica                    | Revue technique                                |
| Em revisão                         | En revue                                       |
| Devolvida (para correção)          | Retourné(e) (pour correction)                  |
| Aprovação / Aprovar                | Approbation / Approuver                        |
| Signatário                         | Signataire                                     |
| Responsável técnico                | Responsable technique                          |
| Técnico                            | Technicien / Technicienne                      |
| Proprietário                       | Propriétaire                                   |
| Rascunho                           | Brouillon                                      |
| Meu trabalho                       | Mon travail                                    |
| Filas                              | Files d'attente                                |
| Início / Visão geral               | Accueil / Vue d'ensemble                       |
| Cadastros                          | Registres                                      |
| Operação                           | Opérations                                     |
| Qualidade                          | Qualité                                        |
| Financeiro                         | Finances                                       |
| Relatórios                         | Rapports                                       |
| Configurações                      | Paramètres                                     |
| Portal do cliente                  | Portail client                                 |
| E-mail                             | Courriel                                       |
| Anexo / Enviar arquivo             | Pièce jointe / Téléverser un fichier           |

### Certificates

| pt-BR                                  | fr-CA                           |
| :------------------------------------- | :------------------------------ |
| Certificado de calibração              | Certificat d'étalonnage         |
| Emitir / Emissão                       | Émettre / Émission              |
| Emitido                                | Émis                            |
| Falha na emissão                       | Échec de l'émission             |
| Revisão (etapa, revisão técnica)       | Revue                           |
| Revisão (de certificado) / Retificação | Modification (du certificat)    |
| Retirar (certificado) / Retirado       | Retirer / Retiré                |
| Liberação (ao cliente)                 | Mise à disposition (au client)  |
| Envio automático                       | Envoi automatique               |
| Assinatura digital                     | Signature numérique             |
| Carteira de certificados ICP           | Portefeuille de certificats ICP |
| Verificação (de autenticidade)         | Vérification                    |
| Selo de acreditação                    | Symbole d'accréditation         |
| Escopo acreditado                      | Portée d'accréditation          |
| Acreditação                            | Accréditation                   |

### Measurement and uncertainty (VIM, GUM)

| pt-BR                                       | fr-CA                                              |
| :------------------------------------------ | :------------------------------------------------- |
| Grandeza                                    | Grandeur                                           |
| Mensurando                                  | Mesurande                                          |
| Leitura / Indicação                         | Lecture / Indication                               |
| Valor de referência                         | Valeur de référence                                |
| Valor nominal                               | Valeur nominale                                    |
| Ponto (de calibração)                       | Point (d'étalonnage)                               |
| Faixa                                       | Étendue (de mesure); "Plage" in a tight label      |
| Resolução                                   | Résolution                                         |
| Erro / Tendência (de medição, de um padrão) | Erreur / Biais                                     |
| Tendência (carta de controle)               | Tendance                                           |
| Correção                                    | Correction                                         |
| Repetibilidade                              | Répétabilité                                       |
| Incerteza de medição                        | Incertitude de mesure                              |
| Incerteza expandida (U)                     | Incertitude élargie (U)                            |
| Incerteza padrão / combinada (u_c)          | Incertitude-type / Incertitude-type composée (u_c) |
| Fator de abrangência (k)                    | Facteur d'élargissement (k)                        |
| Graus de liberdade efetivos (ν(eff))        | Nombre effectif de degrés de liberté (ν(eff))      |
| Probabilidade de abrangência                | Probabilité de couverture                          |
| Avaliação tipo A / tipo B                   | Évaluation de type A / de type B                   |
| Orçamento de incerteza                      | Bilan d'incertitude                                |
| Fonte de incerteza                          | Source d'incertitude                               |
| Coeficiente de sensibilidade                | Coefficient de sensibilité                         |
| Distribuição (normal, retangular)           | Loi (normale, rectangulaire)                       |
| Rastreabilidade (metrológica)               | Traçabilité (métrologique)                         |
| Condições ambientais                        | Conditions ambiantes                               |
| Tolerância / Fora de tolerância             | Tolérance / Hors tolérance                         |
| Regra de decisão                            | Règle de décision                                  |
| Conforme / Não conforme                     | Conforme / Non conforme                            |
| Zona de guarda                              | Bande de garde                                     |
| Intervalo de calibração                     | Intervalle d'étalonnage                            |
| Vencimento / Vence em                       | Échéance / Échéance le                             |
| Vencido / A vencer                          | Échu / Bientôt échu                                |
| Verificação intermediária                   | Vérification intermédiaire                         |
| Carta de controle (CEP)                     | Carte de contrôle (MSP)                            |
| Método / Procedimento                       | Méthode / Procédure                                |

### Quality

| pt-BR                        | fr-CA                         |
| :--------------------------- | :---------------------------- |
| Não conformidade (NC)        | Non-conformité (NC)           |
| Ação corretiva (CAPA)        | Action corrective (CAPA)      |
| Disposição                   | Traitement                    |
| Análise de causa             | Analyse des causes            |
| Verificação de eficácia      | Vérification de l'efficacité  |
| Ensaio de proficiência (EP)  | Essai d'aptitude (EA)         |
| Comparação interlaboratorial | Comparaison interlaboratoires |
| Pessoal / Competência        | Personnel / Compétence        |
| Autorização (de pessoal)     | Autorisation                  |
| Treinamento                  | Formation                     |
| Reclamação                   | Plainte                       |
| Auditoria                    | Audit                         |

### Finance

| pt-BR                                  | fr-CA                             |
| :------------------------------------- | :-------------------------------- |
| Orçamento                              | Soumission                        |
| Serviço / Tabela de preços             | Service / Liste de prix           |
| Faturamento / Faturar                  | Facturation / Facturer            |
| Fatura / Nota fiscal                   | Facture                           |
| Nota de crédito / Documento de crédito | Note de crédit / Relevé de crédit |
| Pronto para faturar                    | Prêt à facturer                   |
| Acordo comercial                       | Entente commerciale               |
| Sob consulta                           | Sur demande                       |

### One pt-BR word, two French labels

| pt-BR    | context             | fr-CA                | without a context    |
| :------- | :------------------ | :------------------- | :------------------- |
| Unidade  | organization unit   | Succursale           | Unité (de mesure)    |
| Valor    | measured value      | Valeur               | Montant (argent)     |
| Valor    | DNS record value    | Valeur               | Montant (argent)     |
| Envio    | bench step          | Soumission           | Expédition           |
| Sair     | leave the bench     | Quitter              | Se déconnecter       |
| Padrão   | default item        | Par défaut           | Étalon               |
| Revisão  | revision number     | Révision             | Revue                |
| Prazo    | payment term        | Délai de paiement    | Échéance             |
| Prazo    | service turnaround  | Délai d'exécution    | Échéance             |
| Aberta   | opened (age prefix) | Ouvert(e)            | Ouvert(e) (statut)   |
| Enviada  | request submitted   | Soumise              | Envoyé(e) (statut)   |
| Aprovada | review stage        | Approuvée (la revue) | Approuvé(e) (statut) |

## Español (pt-BR → es)

Neutral Latin American Spanish (es-419), the one Spanish catalog for every Spanish-speaking
country: the vocabulary of the VIM (_Vocabulario Internacional de Metrología_, JCGM 200,
Spanish edition), the GUM (_Evaluación de datos de medición — Guía para la expresión de la
incertidumbre de medida_) and ISO/IEC 17025 (_Requisitos generales para la competencia de
los laboratorios de ensayo y calibración_). Where Latin America and Spain differ, Latin
America wins; prefer the word Mexico, Colombia and Chile share.

### Style

- Address the person as **usted** ("Ingrese el correo", "Guarde los cambios"), never
  "tú" or "vosotros". Sentence case ("Órdenes de servicio").
- Latin American words: **computadora**, **celular**, **correo electrónico** ("correo" in a
  tight label), **cotización** (a quote), **capacitación** (training), **cargar** / **subir**
  (upload), **descargar** (download), **reporte** only for a generated report file, otherwise
  **informe**.
- **Iniciar sesión** / **Cerrar sesión**; **Contraseña**; **Panel** (dashboard);
  **Configuración** (settings); **Guardar**; **Cancelar**; **Eliminar**; **Editar**;
  **Agregar**; **Buscar**; **Filtrar**.
- Opening ¿ and ¡ with every closing ? and !. Quotation marks as the source writes them.
- Agree with the Spanish noun: **la calibración**, **la orden de servicio**, **el
  certificado**, **el patrón**, **la no conformidad**, **la solicitud**. A bare status label
  takes the gender of the thing the screen lists.
- Plurals: Spanish `one` is 1 only. Keep every `=0` branch of the source, translated
  ("0 instrumentos").
- Keep as written: Calibra Fácil, ISO/IEC 17025, ABNT NBR, NIT-DICLA-021, Cgcre, RBC,
  Inmetro, CNPJ, CPF, CEP, NF-e, NFS-e, ICP-Brasil, Conta Azul, Omie, units and symbols
  (U, k, u_c, ν(eff)), placeholders (`{name}`, `#`), markup tags (`<0>…</0>`).

### Laboratory and workflow

| pt-BR                              | es                                    |
| :--------------------------------- | :------------------------------------ |
| Laboratório                        | Laboratorio                           |
| Calibração / Calibrações           | Calibración / Calibraciones           |
| Calibração avulsa                  | Calibración individual                |
| Instrumento                        | Instrumento                           |
| Tipo de instrumento                | Tipo de instrumento                   |
| Família                            | Familia                               |
| Padrão (de referência) / Padrões   | Patrón (de referencia) / Patrones     |
| Material de referência             | Material de referencia                |
| Cliente / Clientes                 | Cliente / Clientes                    |
| Grupo de clientes                  | Grupo de clientes                     |
| Solicitação (de calibração)        | Solicitud (de calibración)            |
| Pedido (portal)                    | Solicitud                             |
| Ordem de serviço (OS)              | Orden de servicio (OS)                |
| Entrada · triagem                  | Ingreso · clasificación               |
| Recebimento (do instrumento)       | Recepción                             |
| Coleta / Retirada (do instrumento) | Recolección / Retiro                  |
| Devolução / Entrega                | Devolución / Entrega                  |
| Visita (em campo)                  | Visita (en sitio)                     |
| Bancada                            | Banco de trabajo ("Banco" in a label) |
| Execução / Executar                | Ejecución / Ejecutar                  |
| Em execução                        | En ejecución                          |
| Revisão técnica                    | Revisión técnica                      |
| Em revisão                         | En revisión                           |
| Devolvida (para correção)          | Devuelto(a) (para corrección)         |
| Aprovação / Aprovar                | Aprobación / Aprobar                  |
| Signatário                         | Signatario                            |
| Responsável técnico                | Responsable técnico                   |
| Técnico                            | Técnico                               |
| Proprietário                       | Propietario                           |
| Rascunho                           | Borrador                              |
| Meu trabalho                       | Mi trabajo                            |
| Filas                              | Colas                                 |
| Início / Visão geral               | Inicio / Resumen                      |
| Cadastros                          | Registros                             |
| Operação                           | Operación                             |
| Qualidade                          | Calidad                               |
| Financeiro                         | Finanzas                              |
| Relatórios                         | Informes                              |
| Configurações                      | Configuración                         |
| Portal do cliente                  | Portal del cliente                    |
| E-mail                             | Correo electrónico / Correo           |
| Anexo / Enviar arquivo             | Adjunto / Cargar archivo              |

### Certificates

| pt-BR                                  | es                             |
| :------------------------------------- | :----------------------------- |
| Certificado de calibração              | Certificado de calibración     |
| Emitir / Emissão                       | Emitir / Emisión               |
| Emitido                                | Emitido                        |
| Falha na emissão                       | Error en la emisión            |
| Revisão (etapa, revisão técnica)       | Revisión                       |
| Revisão (de certificado) / Retificação | Modificación (del certificado) |
| Retirar (certificado) / Retirado       | Retirar / Retirado             |
| Liberação (ao cliente)                 | Liberación (al cliente)        |
| Envio automático                       | Envío automático               |
| Assinatura digital                     | Firma digital                  |
| Carteira de certificados ICP           | Cartera de certificados ICP    |
| Verificação (de autenticidade)         | Verificación                   |
| Selo de acreditação                    | Símbolo de acreditación        |
| Escopo acreditado                      | Alcance de acreditación        |
| Acreditação                            | Acreditación                   |

### Measurement and uncertainty (VIM, GUM)

| pt-BR                                       | es                                                |
| :------------------------------------------ | :------------------------------------------------ |
| Grandeza                                    | Magnitud                                          |
| Mensurando                                  | Mensurando                                        |
| Leitura / Indicação                         | Lectura / Indicación                              |
| Valor de referência                         | Valor de referencia                               |
| Valor nominal                               | Valor nominal                                     |
| Ponto (de calibração)                       | Punto (de calibración)                            |
| Faixa                                       | Intervalo de medida; "Rango" in a tight label     |
| Resolução                                   | Resolución                                        |
| Erro / Tendência (de medição, de um padrão) | Error / Sesgo                                     |
| Tendência (carta de controle)               | Tendencia                                         |
| Correção                                    | Corrección                                        |
| Repetibilidade                              | Repetibilidad                                     |
| Incerteza de medição                        | Incertidumbre de medida                           |
| Incerteza expandida (U)                     | Incertidumbre expandida (U)                       |
| Incerteza padrão / combinada (u_c)          | Incertidumbre estándar / estándar combinada (u_c) |
| Fator de abrangência (k)                    | Factor de cobertura (k)                           |
| Graus de liberdade efetivos (ν(eff))        | Grados de libertad efectivos (ν(eff))             |
| Probabilidade de abrangência                | Probabilidad de cobertura                         |
| Avaliação tipo A / tipo B                   | Evaluación tipo A / tipo B                        |
| Orçamento de incerteza                      | Presupuesto de incertidumbre                      |
| Fonte de incerteza                          | Fuente de incertidumbre                           |
| Coeficiente de sensibilidade                | Coeficiente de sensibilidad                       |
| Distribuição (normal, retangular)           | Distribución (normal, rectangular)                |
| Rastreabilidade (metrológica)               | Trazabilidad (metrológica)                        |
| Condições ambientais                        | Condiciones ambientales                           |
| Tolerância / Fora de tolerância             | Tolerancia / Fuera de tolerancia                  |
| Regra de decisão                            | Regla de decisión                                 |
| Conforme / Não conforme                     | Conforme / No conforme                            |
| Zona de guarda                              | Banda de guarda                                   |
| Intervalo de calibração                     | Intervalo de calibración                          |
| Vencimento / Vence em                       | Vencimiento / Vence el                            |
| Vencido / A vencer                          | Vencido / Por vencer                              |
| Verificação intermediária                   | Comprobación intermedia                           |
| Carta de controle (CEP)                     | Carta de control (CEP)                            |
| Método / Procedimento                       | Método / Procedimiento                            |

### Quality

| pt-BR                        | es                           |
| :--------------------------- | :--------------------------- |
| Não conformidade (NC)        | No conformidad (NC)          |
| Ação corretiva (CAPA)        | Acción correctiva (CAPA)     |
| Disposição                   | Tratamiento                  |
| Análise de causa             | Análisis de causa raíz       |
| Verificação de eficácia      | Verificación de la eficacia  |
| Ensaio de proficiência (EP)  | Ensayo de aptitud (EA)       |
| Comparação interlaboratorial | Comparación interlaboratorio |
| Pessoal / Competência        | Personal / Competencia       |
| Autorização (de pessoal)     | Autorización                 |
| Treinamento                  | Capacitación                 |
| Reclamação                   | Queja                        |
| Auditoria                    | Auditoría                    |

### Finance

| pt-BR                                  | es                                     |
| :------------------------------------- | :------------------------------------- |
| Orçamento                              | Cotización                             |
| Serviço / Tabela de preços             | Servicio / Lista de precios            |
| Faturamento / Faturar                  | Facturación / Facturar                 |
| Fatura / Nota fiscal                   | Factura                                |
| Nota de crédito / Documento de crédito | Nota de crédito / Documento de crédito |
| Pronto para faturar                    | Listo para facturar                    |
| Acordo comercial                       | Acuerdo comercial                      |
| Sob consulta                           | A consultar                            |

### One pt-BR word, two Spanish labels

| pt-BR    | context             | es                     | without a context    |
| :------- | :------------------ | :--------------------- | :------------------- |
| Unidade  | organization unit   | Sucursal               | Unidad (de medida)   |
| Valor    | measured value      | Valor                  | Monto (dinero)       |
| Valor    | DNS record value    | Valor                  | Monto (dinero)       |
| Envio    | bench step          | Envío                  | Envío (despacho)     |
| Sair     | leave the bench     | Salir                  | Cerrar sesión        |
| Padrão   | default item        | Predeterminado         | Patrón               |
| Revisão  | revision number     | Revisión               | Revisión             |
| Prazo    | payment term        | Plazo de pago          | Fecha límite         |
| Prazo    | service turnaround  | Plazo de entrega       | Fecha límite         |
| Aberta   | opened (age prefix) | Abierto(a)             | Abierto(a) (estado)  |
| Enviada  | request submitted   | Enviada                | Enviado(a) (estado)  |
| Aprovada | review stage        | Aprobada (la revisión) | Aprobado(a) (estado) |

## Deutsch (pt-BR → de)

German as written in Germany (de-DE; Austria reads the same catalog), for a calibration
laboratory: the vocabulary of the German VIM (_Internationales Wörterbuch der Metrologie_,
DIN/Beuth edition of JCGM 200), the German GUM (_Leitfaden zur Angabe der Unsicherheit beim
Messen_) and DIN EN ISO/IEC 17025 (_Allgemeine Anforderungen an die Kompetenz von Prüf- und
Kalibrierlaboratorien_), with the words the Deutsche Akkreditierungsstelle (DAkkS) and the
Physikalisch-Technische Bundesanstalt (PTB) use. **Kalibrierung is never Eichung**: Eichung is
the legal-metrology verification by a state verification authority, a different act.

### Style

- Address the person as **Sie** ("Geben Sie den Namen ein", "Speichern Sie die Änderungen").
  Buttons and menu items are infinitives: **Speichern**, **Abbrechen**, **Löschen**,
  **Bearbeiten**, **Hinzufügen**, **Suchen**, **Filtern**, **Schließen**, **Weiter**,
  **Zurück**. **Anmelden** / **Abmelden**; **Passwort**; **Dashboard** (the start page:
  **Startseite**); **Einstellungen**.
- Nouns take a capital, as German writes them; otherwise sentence case ("Neuer Serviceauftrag",
  never "Neuer ServiceAuftrag"). Compound nouns are one word or hyphenated, never split
  ("Kalibrierschein", "E-Mail-Adresse").
- Typography: German quotation marks „…“ where the source quotes with “ ”; no space before
  `:` `;` `?` `!`; a decimal comma in numbers written in the text ("0,5 %"); the ellipsis "…".
  The apostrophe is **’** (U+2019): a straight `'` before a placeholder starts an ICU quote
  and hides it.
- Plurals: German `one` is 1 only. Keep every `=0` branch of the source, translated
  ("0 Messgeräte").
- Prefer neutral wording for people where it reads naturally ("Ansprechperson",
  "Mitarbeitende"); no gender asterisks or colons.
- Keep as written: Calibra Fácil, ISO/IEC 17025, ABNT NBR, NIT-DICLA-021, Cgcre, RBC,
  Inmetro, CNPJ, CPF, CEP, NF-e, NFS-e, ICP-Brasil, Conta Azul, Omie, units and symbols
  (U, k, u_c, ν(eff)), placeholders (`{name}`, `#`), markup tags (`<0>…</0>`).

### Laboratory and workflow

| pt-BR                              | de                                              |
| :--------------------------------- | :---------------------------------------------- |
| Laboratório                        | Labor (Kalibrierlabor)                          |
| Calibração / Calibrações           | Kalibrierung / Kalibrierungen (never "Eichung") |
| Calibração avulsa                  | Einzelkalibrierung                              |
| Instrumento                        | Messgerät                                       |
| Tipo de instrumento                | Gerätetyp                                       |
| Família                            | Familie                                         |
| Padrão (de referência) / Padrões   | Normal (Bezugsnormal) / Normale                 |
| Material de referência             | Referenzmaterial                                |
| Cliente / Clientes                 | Kunde / Kunden                                  |
| Grupo de clientes                  | Kundengruppe                                    |
| Solicitação (de calibração)        | Anfrage (Kalibrieranfrage)                      |
| Pedido (portal)                    | Anfrage                                         |
| Ordem de serviço (OS)              | Serviceauftrag (SA)                             |
| Entrada · triagem                  | Eingang · Sichtung                              |
| Recebimento (do instrumento)       | Wareneingang                                    |
| Coleta / Retirada (do instrumento) | Abholung                                        |
| Devolução / Entrega                | Rücksendung / Auslieferung                      |
| Visita (em campo)                  | Vor-Ort-Einsatz                                 |
| Bancada                            | Messplatz                                       |
| Execução / Executar                | Durchführung / Durchführen                      |
| Em execução                        | In Bearbeitung                                  |
| Revisão técnica                    | Technische Prüfung                              |
| Em revisão                         | In Prüfung                                      |
| Devolvida (para correção)          | Zurückgewiesen (zur Korrektur)                  |
| Aprovação / Aprovar                | Freigabe / Freigeben                            |
| Signatário                         | Unterzeichner                                   |
| Responsável técnico                | Technische Leitung                              |
| Técnico                            | Techniker                                       |
| Proprietário                       | Eigentümer                                      |
| Rascunho                           | Entwurf                                         |
| Meu trabalho                       | Meine Arbeit                                    |
| Filas                              | Warteschlangen                                  |
| Início / Visão geral               | Startseite / Übersicht                          |
| Cadastros                          | Stammdaten                                      |
| Operação                           | Betrieb                                         |
| Qualidade                          | Qualität                                        |
| Financeiro                         | Finanzen                                        |
| Relatórios                         | Berichte                                        |
| Configurações                      | Einstellungen                                   |
| Portal do cliente                  | Kundenportal                                    |
| E-mail                             | E-Mail                                          |
| Anexo / Enviar arquivo             | Anhang / Datei hochladen                        |

### Certificates

| pt-BR                                  | de                              |
| :------------------------------------- | :------------------------------ |
| Certificado de calibração              | Kalibrierschein                 |
| Emitir / Emissão                       | Ausstellen / Ausstellung        |
| Emitido                                | Ausgestellt                     |
| Falha na emissão                       | Ausstellung fehlgeschlagen      |
| Revisão (de certificado) / Retificação | Änderung / Berichtigung         |
| Retirar (certificado) / Retirado       | Zurückziehen / Zurückgezogen    |
| Liberação (ao cliente)                 | Bereitstellung (für den Kunden) |
| Envio automático                       | Automatischer Versand           |
| Assinatura digital                     | Elektronische Signatur          |
| Carteira de certificados ICP           | ICP-Zertifikatsspeicher         |
| Verificação (de autenticidade)         | Echtheitsprüfung                |
| Selo de acreditação                    | Akkreditierungssymbol           |
| Escopo acreditado                      | Akkreditierungsumfang           |
| Acreditação                            | Akkreditierung                  |
| Verificação metrológica (legal)        | Eichung                         |
| Aprovação de modelo (Inmetro)          | Bauartzulassung                 |

### Measurement and uncertainty (VIM, GUM)

| pt-BR                                       | de                                                            |
| :------------------------------------------ | :------------------------------------------------------------ |
| Grandeza                                    | Größe                                                         |
| Mensurando                                  | Messgröße                                                     |
| Leitura / Indicação                         | Ablesung / Anzeige                                            |
| Valor de referência                         | Referenzwert                                                  |
| Valor nominal                               | Nennwert                                                      |
| Ponto (de calibração)                       | Kalibrierpunkt (Messpunkt)                                    |
| Faixa                                       | Messbereich; "Bereich" in a tight label                       |
| Resolução                                   | Auflösung                                                     |
| Erro / Tendência (de medição, de um padrão) | Messabweichung / systematische Messabweichung                 |
| Tendência (carta de controle)               | Trend                                                         |
| Correção                                    | Korrektion                                                    |
| Repetibilidade                              | Wiederholpräzision                                            |
| Incerteza de medição                        | Messunsicherheit                                              |
| Incerteza expandida (U)                     | Erweiterte Messunsicherheit (U)                               |
| Incerteza padrão / combinada (u_c)          | Standardunsicherheit / kombinierte Standardunsicherheit (u_c) |
| Fator de abrangência (k)                    | Erweiterungsfaktor (k)                                        |
| Graus de liberdade efetivos (ν(eff))        | Effektive Anzahl der Freiheitsgrade (ν(eff))                  |
| Probabilidade de abrangência                | Überdeckungswahrscheinlichkeit                                |
| Avaliação tipo A / tipo B                   | Ermittlung nach Typ A / Typ B                                 |
| Orçamento de incerteza                      | Messunsicherheitsbudget                                       |
| Fonte de incerteza                          | Unsicherheitsquelle                                           |
| Coeficiente de sensibilidade                | Sensitivitätskoeffizient                                      |
| Distribuição (normal, retangular)           | Verteilung (Normal-, Rechteckverteilung)                      |
| Rastreabilidade (metrológica)               | (Metrologische) Rückführbarkeit                               |
| Condições ambientais                        | Umgebungsbedingungen                                          |
| Tolerância / Fora de tolerância             | Toleranz / Außerhalb der Toleranz                             |
| Regra de decisão                            | Entscheidungsregel                                            |
| Conforme / Não conforme                     | Konform / Nicht konform                                       |
| Declaração de conformidade                  | Konformitätsaussage                                           |
| Zona de guarda                              | Schutzband                                                    |
| Ajuste                                      | Justierung (never "Kalibrierung")                             |
| Intervalo de calibração                     | Kalibrierintervall                                            |
| Vencimento / Vence em                       | Fälligkeit / Fällig am                                        |
| Vencido / A vencer                          | Überfällig / Bald fällig                                      |
| Verificação intermediária                   | Zwischenprüfung                                               |
| Carta de controle (CEP)                     | Regelkarte (SPC)                                              |
| Método / Procedimento                       | Methode / Verfahren                                           |

### Quality

| pt-BR                        | de                       |
| :--------------------------- | :----------------------- |
| Não conformidade (NC)        | Nichtkonformität (NK)    |
| Ação corretiva (CAPA)        | Korrekturmaßnahme (CAPA) |
| Disposição                   | Behandlung               |
| Análise de causa             | Ursachenanalyse          |
| Verificação de eficácia      | Wirksamkeitsprüfung      |
| Ensaio de proficiência (EP)  | Eignungsprüfung (EP)     |
| Comparação interlaboratorial | Ringvergleich            |
| Pessoal / Competência        | Personal / Kompetenz     |
| Autorização (de pessoal)     | Befugnis                 |
| Treinamento                  | Schulung                 |
| Reclamação                   | Beschwerde               |
| Auditoria                    | Audit                    |

### Finance

| pt-BR                                  | de                                                                              |
| :------------------------------------- | :------------------------------------------------------------------------------ |
| Orçamento                              | Angebot                                                                         |
| Serviço / Tabela de preços             | Leistung / Preisliste                                                           |
| Faturamento / Faturar                  | Abrechnung / Abrechnen                                                          |
| Fatura / Nota fiscal                   | Rechnung                                                                        |
| Nota de crédito / Documento de crédito | Rechnungskorrektur (never "Gutschrift", which is self-billing) / Korrekturbeleg |
| Pronto para faturar                    | Abrechnungsbereit                                                               |
| Acordo comercial                       | Rahmenvereinbarung                                                              |
| Sob consulta                           | Auf Anfrage                                                                     |

### One pt-BR word, two German labels

| pt-BR    | context             | de                    | without a context    |
| :------- | :------------------ | :-------------------- | :------------------- |
| Unidade  | organization unit   | Standort              | Einheit (Maßeinheit) |
| Valor    | measured value      | Wert                  | Betrag (Geld)        |
| Valor    | DNS record value    | Wert                  | Betrag (Geld)        |
| Envio    | bench step          | Einreichung           | Versand              |
| Sair     | leave the bench     | Verlassen             | Abmelden             |
| Padrão   | default item        | Standard              | Normal               |
| Revisão  | revision number     | Revision              | Prüfung              |
| Prazo    | payment term        | Zahlungsziel          | Frist                |
| Prazo    | service turnaround  | Bearbeitungszeit      | Frist                |
| Aberta   | opened (age prefix) | Geöffnet              | Offen (Status)       |
| Enviada  | request submitted   | Eingereicht           | Gesendet (Status)    |
| Aprovada | review stage        | Freigegeben (Prüfung) | Freigegeben (Status) |

## Français de France (pt-BR → fr-FR)

French as written in France (Belgium, Switzerland and Luxembourg read the same catalog). The
catalog starts from the Canadian French one, whose metrology vocabulary (VIM, GUM and ISO/IEC
17025 in their official French versions) is the same on both sides of the Atlantic, and changes
what France writes differently: the words below and the typography. The terms of the
accreditation body and the legal-metrology authority are those of the Comité français
d'accréditation (Cofrac) and the Laboratoire national de métrologie et d'essais (LNE). Where
this section says nothing, the [Canadian French](#français-canadien-pt-br--fr-ca) tables apply.

### Style

- Address the person as **vous**; sentence case, as in fr-CA.
- France's words, not Quebec's:

  | fr-CA                           | fr-FR                                      |
  | :------------------------------ | :----------------------------------------- |
  | courriel / adresse courriel     | e-mail / adresse e-mail                    |
  | téléverser / téléversement      | importer / import (télécharger = download) |
  | soumission (a quote: Orçamento) | devis                                      |
  | bon de travail (BT)             | ordre de travail (OT)                      |
  | entente (commerciale)           | accord (commercial)                        |
  | liste de prix                   | grille tarifaire                           |
  | succursale (organization unit)  | site                                       |
  | cellulaire                      | portable                                   |
  | fin de semaine                  | week-end                                   |

  **Soumission** / **soumettre** stay where the source means submitting something (Envio,
  Enviar, Enviada for review).

- Typography (Imprimerie nationale): a narrow no-break space (U+202F) before `;` `?` `!`, a
  no-break space (U+00A0) before `:` and inside « », and before `%`. The merge script
  (`translations merge fr-FR`) applies it, so a translator types plain spaces.
- The apostrophe is **’** (U+2019), as in fr-CA.
- Plurals: French puts 0 and 1 in `one`. Keep every `=0` branch of the source.

### Terms that differ from fr-CA

| pt-BR                   | fr-CA                            | fr-FR                                        |
| :---------------------- | :------------------------------- | :------------------------------------------- |
| Ordem de serviço (OS)   | Bon de travail (BT)              | Ordre de travail (OT)                        |
| Orçamento               | Soumission                       | Devis                                        |
| Acordo comercial        | Entente commerciale              | Accord commercial                            |
| Tabela de preços        | Liste de prix                    | Grille tarifaire                             |
| Unidade (organization)  | Succursale                       | Site                                         |
| E-mail                  | Courriel                         | E-mail                                       |
| Enviar arquivo          | Téléverser un fichier            | Importer un fichier                          |
| Verificação metrológica | Vérification (métrologie légale) | Vérification (primitive / périodique)        |
| Aprovação de modelo     | Approbation de modèle            | Examen de type (certificat d'examen de type) |
| Nota de crédito         | Note de crédit                   | Avoir                                        |

Also France's usage, everywhere in the catalog: **cloud** (not "nuage" or "infonuagique"),
**réclamation** for a customer complaint (the French text of ISO/IEC 17025; fr-CA says
"plainte"), **responsable technique**, **informer** (not "aviser"), **contactez** (not
"communiquez avec"), **n°** in French labels (a Brazilian statute keeps its "nº"), **non réglé**
for an open instalment, **QR code**, **remise** (not "rabais"), **espèces** (cash).

## Italiano (pt-BR → it)

Italian as written in Italy (Ticino reads the same catalog), for a calibration laboratory accredited by
ACCREDIA (the LAT calibration centres): the vocabulary of the Italian VIM (_Vocabolario internazionale di
metrologia_, UNI CEI 70099), the Italian GUM (_Guida all'espressione dell'incertezza di misura_, UNI CEI ENV 13005) and UNI CEI EN ISO/IEC 17025. **Taratura is never "calibrazione"** (colloquial, and often used for an
adjustment) **and never "verificazione"**, which is the legal-metrology act (verificazione periodica).
Traceability is **riferibilità**, the word ACCREDIA uses, not "tracciabilità".

### Style

- Address the person as **tu**, as current Italian software does; buttons and menu items are imperatives
  in the same form: **Salva**, **Annulla**, **Elimina**, **Modifica**, **Aggiungi**, **Cerca**, **Filtra**,
  **Chiudi**, **Avanti**, **Indietro**; **Accedi** / **Esci**; **Password**; **Impostazioni**.
- Sentence case; the apostrophe is **’** (U+2019), never a straight `'` (it starts an ICU quote).
- Quotation marks « » or “ ”; no space before `: ; ? !`; decimal comma ("0,5 %"); dates gg/mm/aaaa.
- Plurals: `one` is 1 only; keep every `=0` branch of the source, translated ("0 strumenti", "Nessuno
  strumento").
- Keep as written: Calibra Fácil, ISO/IEC 17025, ABNT NBR, NIT-DICLA-021, Cgcre, RBC, Inmetro, CNPJ, CPF,
  CEP, NF-e, NFS-e, ICP-Brasil, Conta Azul, Omie, units and symbols, placeholders, markup tags.

### Terms

| pt-BR                                  | it                                               |
| :------------------------------------- | :----------------------------------------------- |
| Laboratório                            | Laboratorio (di taratura)                        |
| Calibração / Calibrações               | Taratura / Tarature                              |
| Calibração avulsa                      | Taratura singola                                 |
| Instrumento                            | Strumento (di misura)                            |
| Padrão (de referência) / Padrões       | Campione (di riferimento) / Campioni             |
| Material de referência                 | Materiale di riferimento                         |
| Cliente / Grupo de clientes            | Cliente / Gruppo di clienti                      |
| Solicitação / Pedido (portal)          | Richiesta                                        |
| Ordem de serviço (OS)                  | Ordine di lavoro (OdL)                           |
| Recebimento (do instrumento)           | Ricevimento                                      |
| Coleta / Devolução                     | Ritiro / Riconsegna                              |
| Visita (em campo)                      | Intervento in sede                               |
| Bancada                                | Banco di misura                                  |
| Execução / Em execução                 | Esecuzione / In corso                            |
| Revisão técnica / Em revisão           | Riesame tecnico / In riesame                     |
| Aprovação / Aprovar                    | Approvazione / Approva                           |
| Signatário                             | Firmatario                                       |
| Responsável técnico                    | Responsabile tecnico                             |
| Rascunho                               | Bozza                                            |
| Cadastros                              | Anagrafiche                                      |
| Configurações                          | Impostazioni                                     |
| Portal do cliente                      | Portale clienti                                  |
| Enviar arquivo / Baixar                | Carica file / Scarica                            |
| Certificado de calibração              | Certificato di taratura                          |
| Emitir / Emissão / Emitido             | Emetti / Emissione / Emesso                      |
| Revisão (de certificado) / Retificação | Revisione / Rettifica                            |
| Retirar / Retirado                     | Ritira / Ritirato                                |
| Assinatura digital                     | Firma digitale                                   |
| Selo de acreditação                    | Marchio di accreditamento                        |
| Escopo acreditado                      | Scopo di accreditamento                          |
| Verificação metrológica (legal)        | Verificazione (prima / periodica)                |
| Aprovação de modelo                    | Approvazione del modello                         |
| Grandeza / Mensurando                  | Grandezza / Misurando                            |
| Leitura / Indicação                    | Lettura / Indicazione                            |
| Valor de referência / nominal          | Valore di riferimento / nominale                 |
| Ponto (de calibração) / Faixa          | Punto di taratura / Campo di misura              |
| Resolução                              | Risoluzione                                      |
| Erro / Tendência                       | Errore di misura / Scostamento sistematico       |
| Correção / Repetibilidade              | Correzione / Ripetibilità                        |
| Incerteza de medição                   | Incertezza di misura                             |
| Incerteza expandida (U)                | Incertezza estesa (U)                            |
| Incerteza padrão / combinada           | Incertezza tipo / Incertezza tipo composta       |
| Fator de abrangência (k)               | Fattore di copertura (k)                         |
| Probabilidade de abrangência           | Probabilità di copertura                         |
| Graus de liberdade efetivos            | Gradi di libertà effettivi                       |
| Avaliação tipo A / tipo B              | Valutazione di categoria A / B                   |
| Orçamento de incerteza                 | Bilancio di incertezza                           |
| Coeficiente de sensibilidade           | Coefficiente di sensibilità                      |
| Rastreabilidade (metrológica)          | Riferibilità (metrologica)                       |
| Condições ambientais                   | Condizioni ambientali                            |
| Tolerância / Fora de tolerância        | Tolleranza / Fuori tolleranza                    |
| Regra de decisão / Declaração de conf. | Regola decisionale / Dichiarazione di conformità |
| Zona de guarda                         | Banda di guardia                                 |
| Ajuste                                 | Regolazione (never "taratura")                   |
| Intervalo de calibração / Vencimento   | Intervallo di taratura / Scadenza                |
| Vencido / A vencer                     | Scaduto / In scadenza                            |
| Verificação intermediária              | Verifica intermedia                              |
| Carta de controle / Método / Proced.   | Carta di controllo / Metodo / Procedura          |
| Não conformidade (NC)                  | Non conformità (NC)                              |
| Ação corretiva (CAPA)                  | Azione correttiva (CAPA)                         |
| Análise de causa / Eficácia            | Analisi delle cause / Verifica dell’efficacia    |
| Ensaio de proficiência (EP)            | Prova valutativa (PT)                            |
| Comparação interlaboratorial           | Confronto interlaboratorio                       |
| Treinamento / Reclamação / Auditoria   | Formazione / Reclamo / Audit                     |
| Orçamento (comercial)                  | Preventivo                                       |
| Tabela de preços / Serviço             | Listino prezzi / Servizio                        |
| Faturamento / Fatura (nota fiscal)     | Fatturazione / Fattura                           |
| Nota de crédito / Documento de crédito | Nota di credito / Documento di accredito         |
| Acordo comercial / Sob consulta        | Accordo commerciale / Su richiesta               |
| Unidade (organization unit)            | Sede                                             |
| Unidade (unit of measure)              | Unità (di misura)                                |
| Valor (measured) / Valor (money)       | Valore / Importo                                 |
| Padrão (default item)                  | Predefinito                                      |

## Nederlands (pt-BR → nl)

Dutch as written in the Netherlands (Flanders reads the same catalog), for a calibration laboratory
accredited by the Raad voor Accreditatie (RvA): the vocabulary of the Dutch VIM and GUM and NEN-EN-ISO/IEC 17025. **Kalibratie is never "ijking"**: ijking, keuring and herkeuring are legal-metrology acts
(Metrologiewet), a different document.

### Style

- Address the person as **u** (uw), as Dutch business software for regulated work does; buttons are
  infinitives or short imperatives: **Opslaan**, **Annuleren**, **Verwijderen**, **Bewerken**,
  **Toevoegen**, **Zoeken**, **Filteren**, **Sluiten**, **Volgende**, **Vorige**; **Inloggen** /
  **Uitloggen**; **Wachtwoord**; **Instellingen**.
- Sentence case; compounds written as one word or hyphenated ("kalibratiecertificaat", "e-mailadres").
- Quotation marks ‘…’ or “…”; never a straight `'` (an ICU quote): write the apostrophe ’ ("pdf’s").
  No space before `: ; ? !`; decimal comma; dates dd-mm-jjjj.
- Plurals: `one` is 1 only; keep every `=0` branch of the source, translated.
- Keep as written: Calibra Fácil, ISO/IEC 17025, ABNT NBR, NIT-DICLA-021, Cgcre, RBC, Inmetro, CNPJ, CPF,
  CEP, NF-e, NFS-e, ICP-Brasil, Conta Azul, Omie, units and symbols, placeholders, markup tags.

### Terms

| pt-BR                                  | nl                                                        |
| :------------------------------------- | :-------------------------------------------------------- |
| Laboratório                            | Laboratorium (kalibratielaboratorium)                     |
| Calibração / Calibrações               | Kalibratie / Kalibraties                                  |
| Calibração avulsa                      | Losse kalibratie                                          |
| Instrumento                            | Meetinstrument                                            |
| Padrão (de referência) / Padrões       | Referentienormaal / Normalen                              |
| Material de referência                 | Referentiemateriaal                                       |
| Cliente / Grupo de clientes            | Klant / Klantgroep                                        |
| Solicitação / Pedido (portal)          | Aanvraag                                                  |
| Ordem de serviço (OS)                  | Werkorder (WO)                                            |
| Recebimento (do instrumento)           | Ontvangst                                                 |
| Coleta / Devolução                     | Ophalen / Retour                                          |
| Visita (em campo)                      | Bezoek op locatie                                         |
| Bancada                                | Meetplaats                                                |
| Execução / Em execução                 | Uitvoering / In uitvoering                                |
| Revisão técnica / Em revisão           | Technische beoordeling / In beoordeling                   |
| Aprovação / Aprovar                    | Vrijgave / Vrijgeven                                      |
| Signatário                             | Ondertekenaar                                             |
| Responsável técnico                    | Technisch verantwoordelijke                               |
| Rascunho                               | Concept                                                   |
| Cadastros                              | Stamgegevens                                              |
| Configurações                          | Instellingen                                              |
| Portal do cliente                      | Klantportaal                                              |
| Enviar arquivo / Baixar                | Bestand uploaden / Downloaden                             |
| Certificado de calibração              | Kalibratiecertificaat                                     |
| Emitir / Emissão / Emitido             | Uitgeven / Uitgifte / Uitgegeven                          |
| Revisão (de certificado) / Retificação | Revisie / Correctie                                       |
| Retirar / Retirado                     | Intrekken / Ingetrokken                                   |
| Assinatura digital                     | Elektronische handtekening                                |
| Selo de acreditação                    | Accreditatiemerk                                          |
| Escopo acreditado                      | Accreditatiescope                                         |
| Verificação metrológica (legal)        | Keuring (eerste keuring / herkeuring)                     |
| Aprovação de modelo                    | Typegoedkeuring                                           |
| Grandeza / Mensurando                  | Grootheid / Meetgrootheid                                 |
| Leitura / Indicação                    | Aflezing / Aanwijzing                                     |
| Valor de referência / nominal          | Referentiewaarde / Nominale waarde                        |
| Ponto (de calibração) / Faixa          | Kalibratiepunt / Meetbereik                               |
| Resolução                              | Resolutie                                                 |
| Erro / Tendência                       | Meetfout / Systematische afwijking                        |
| Correção / Repetibilidade              | Correctie / Herhaalbaarheid                               |
| Incerteza de medição                   | Meetonzekerheid                                           |
| Incerteza expandida (U)                | Uitgebreide meetonzekerheid (U)                           |
| Incerteza padrão / combinada           | Standaardonzekerheid / Gecombineerde standaardonzekerheid |
| Fator de abrangência (k)               | Dekkingsfactor (k)                                        |
| Probabilidade de abrangência           | Dekkingswaarschijnlijkheid                                |
| Graus de liberdade efetivos            | Effectief aantal vrijheidsgraden                          |
| Avaliação tipo A / tipo B              | Type A-evaluatie / Type B-evaluatie                       |
| Orçamento de incerteza                 | Onzekerheidsbudget                                        |
| Coeficiente de sensibilidade           | Gevoeligheidscoëfficiënt                                  |
| Rastreabilidade (metrológica)          | (Metrologische) herleidbaarheid                           |
| Condições ambientais                   | Omgevingscondities                                        |
| Tolerância / Fora de tolerância        | Tolerantie / Buiten tolerantie                            |
| Regra de decisão / Declaração de conf. | Beslisregel / Conformiteitsverklaring                     |
| Zona de guarda                         | Beschermingsband (guard band)                             |
| Ajuste                                 | Justering (never "kalibratie")                            |
| Intervalo de calibração / Vencimento   | Kalibratie-interval / Vervaldatum                         |
| Vencido / A vencer                     | Verlopen / Verloopt binnenkort                            |
| Verificação intermediária              | Tussentijdse controle                                     |
| Carta de controle / Método / Proced.   | Regelkaart / Methode / Procedure                          |
| Não conformidade (NC)                  | Afwijking (AW)                                            |
| Ação corretiva (CAPA)                  | Corrigerende maatregel (CAPA)                             |
| Análise de causa / Eficácia            | Oorzaakanalyse / Effectiviteitscontrole                   |
| Ensaio de proficiência (EP)            | Vaardigheidstoets (PT)                                    |
| Comparação interlaboratorial           | Ringonderzoek                                             |
| Treinamento / Reclamação / Auditoria   | Training / Klacht / Audit                                 |
| Orçamento (comercial)                  | Offerte                                                   |
| Tabela de preços / Serviço             | Prijslijst / Dienst                                       |
| Faturamento / Fatura (nota fiscal)     | Facturatie / Factuur                                      |
| Nota de crédito / Documento de crédito | Creditnota / Creditoverzicht                              |
| Acordo comercial / Sob consulta        | Raamovereenkomst / Op aanvraag                            |
| Unidade (organization unit)            | Vestiging                                                 |
| Unidade (unit of measure)              | Eenheid                                                   |
| Valor (measured) / Valor (money)       | Waarde / Bedrag                                           |
| Padrão (default item)                  | Standaard                                                 |

## Polski (pt-BR → pl)

Polish for a calibration laboratory accredited by the Polskie Centrum Akredytacji (PCA): the vocabulary of
the Polish VIM (_Międzynarodowy słownik metrologii_, GUM edition), the Polish GUM (_Wyrażanie niepewności
pomiaru. Przewodnik_) and PN-EN ISO/IEC 17025. **Wzorcowanie, never "kalibracja"** (colloquial) **and never
"legalizacja"**, which is the legal-metrology act (Prawo o miarach). Traceability is **spójność pomiarowa**.

### Style

- Buttons and instructions use the imperative (2nd person singular), as Polish software does: **Zapisz**,
  **Anuluj**, **Usuń**, **Edytuj**, **Dodaj**, **Szukaj**, **Filtruj**, **Zamknij**, **Dalej**, **Wstecz**;
  **Zaloguj się** / **Wyloguj się**; **Hasło**; **Ustawienia**. Avoid pronouns ("Twój", "Pan/Pani")
  where an impersonal phrase works.
- Sentence case; quotation marks „…”; never a straight `'` (an ICU quote). No space before `: ; ? !`;
  decimal comma; dates dd.mm.rrrr.
- **Plurals have four categories**: every `plural` needs `one`, `few`, `many` and `other`
  (`{count, plural, =0 {0 przyrządów} one {# przyrząd} few {# przyrządy} many {# przyrządów} other {# przyrządu}}`).
  Keep every `=0` branch of the source.
- Keep as written: Calibra Fácil, ISO/IEC 17025, ABNT NBR, NIT-DICLA-021, Cgcre, RBC, Inmetro, CNPJ, CPF,
  CEP, NF-e, NFS-e, ICP-Brasil, Conta Azul, Omie, units and symbols, placeholders, markup tags.

### Terms

| pt-BR                                  | pl                                                      |
| :------------------------------------- | :------------------------------------------------------ |
| Laboratório                            | Laboratorium (wzorcujące)                               |
| Calibração / Calibrações               | Wzorcowanie / Wzorcowania                               |
| Calibração avulsa                      | Pojedyncze wzorcowanie                                  |
| Instrumento                            | Przyrząd pomiarowy (przyrząd)                           |
| Padrão (de referência) / Padrões       | Wzorzec (odniesienia) / Wzorce                          |
| Material de referência                 | Materiał odniesienia                                    |
| Cliente / Grupo de clientes            | Klient / Grupa klientów                                 |
| Solicitação / Pedido (portal)          | Zapytanie                                               |
| Ordem de serviço (OS)                  | Zlecenie (ZL)                                           |
| Recebimento (do instrumento)           | Przyjęcie                                               |
| Coleta / Devolução                     | Odbiór / Zwrot                                          |
| Visita (em campo)                      | Wizyta u klienta                                        |
| Bancada                                | Stanowisko pomiarowe                                    |
| Execução / Em execução                 | Wykonanie / W realizacji                                |
| Revisão técnica / Em revisão           | Przegląd techniczny / W przeglądzie                     |
| Aprovação / Aprovar                    | Zatwierdzenie / Zatwierdź                               |
| Signatário                             | Osoba podpisująca                                       |
| Responsável técnico                    | Kierownik techniczny                                    |
| Rascunho                               | Wersja robocza                                          |
| Cadastros                              | Dane podstawowe                                         |
| Configurações                          | Ustawienia                                              |
| Portal do cliente                      | Portal klienta                                          |
| Enviar arquivo / Baixar                | Prześlij plik / Pobierz                                 |
| Certificado de calibração              | Świadectwo wzorcowania                                  |
| Emitir / Emissão / Emitido             | Wystaw / Wystawienie / Wystawione                       |
| Revisão (de certificado) / Retificação | Rewizja / Korekta                                       |
| Retirar / Retirado                     | Wycofaj / Wycofane                                      |
| Assinatura digital                     | Podpis elektroniczny                                    |
| Selo de acreditação                    | Symbol akredytacji                                      |
| Escopo acreditado                      | Zakres akredytacji                                      |
| Verificação metrológica (legal)        | Legalizacja (pierwotna / ponowna)                       |
| Aprovação de modelo                    | Zatwierdzenie typu                                      |
| Grandeza / Mensurando                  | Wielkość / Wielkość mierzona                            |
| Leitura / Indicação                    | Odczyt / Wskazanie                                      |
| Valor de referência / nominal          | Wartość odniesienia / nominalna                         |
| Ponto (de calibração) / Faixa          | Punkt wzorcowania / Zakres pomiarowy                    |
| Resolução                              | Rozdzielczość                                           |
| Erro / Tendência                       | Błąd pomiaru / Obciążenie (błąd systematyczny)          |
| Correção / Repetibilidade              | Poprawka / Powtarzalność                                |
| Incerteza de medição                   | Niepewność pomiaru                                      |
| Incerteza expandida (U)                | Niepewność rozszerzona (U)                              |
| Incerteza padrão / combinada           | Niepewność standardowa / niepewność standardowa złożona |
| Fator de abrangência (k)               | Współczynnik rozszerzenia (k)                           |
| Probabilidade de abrangência           | Prawdopodobieństwo rozszerzenia                         |
| Graus de liberdade efetivos            | Efektywna liczba stopni swobody                         |
| Avaliação tipo A / tipo B              | Ocena typu A / typu B                                   |
| Orçamento de incerteza                 | Budżet niepewności                                      |
| Coeficiente de sensibilidade           | Współczynnik wrażliwości                                |
| Rastreabilidade (metrológica)          | Spójność pomiarowa                                      |
| Condições ambientais                   | Warunki środowiskowe                                    |
| Tolerância / Fora de tolerância        | Tolerancja / Poza tolerancją                            |
| Regra de decisão / Declaração de conf. | Zasada podejmowania decyzji / Stwierdzenie zgodności    |
| Zona de guarda                         | Pasmo ochronne                                          |
| Ajuste                                 | Adiustacja (never "wzorcowanie")                        |
| Intervalo de calibração / Vencimento   | Odstęp między wzorcowaniami / Termin                    |
| Vencido / A vencer                     | Po terminie / Zbliża się termin                         |
| Verificação intermediária              | Sprawdzenie okresowe                                    |
| Carta de controle / Método / Proced.   | Karta kontrolna / Metoda / Procedura                    |
| Não conformidade (NC)                  | Niezgodność (NZ)                                        |
| Ação corretiva (CAPA)                  | Działanie korygujące (CAPA)                             |
| Análise de causa / Eficácia            | Analiza przyczyn / Ocena skuteczności                   |
| Ensaio de proficiência (EP)            | Badanie biegłości (PT)                                  |
| Comparação interlaboratorial           | Porównanie międzylaboratoryjne                          |
| Treinamento / Reclamação / Auditoria   | Szkolenie / Skarga / Audyt                              |
| Orçamento (comercial)                  | Oferta                                                  |
| Tabela de preços / Serviço             | Cennik / Usługa                                         |
| Faturamento / Fatura (nota fiscal)     | Fakturowanie / Faktura                                  |
| Nota de crédito / Documento de crédito | Faktura korygująca / Nota uznaniowa                     |
| Acordo comercial / Sob consulta        | Umowa ramowa / Na zapytanie                             |
| Unidade (organization unit)            | Oddział                                                 |
| Unidade (unit of measure)              | Jednostka (miary)                                       |
| Valor (measured) / Valor (money)       | Wartość / Kwota                                         |
| Padrão (default item)                  | Domyślny                                                |

## Português europeu (pt-BR → pt-PT)

European Portuguese for a calibration laboratory accredited by the Instituto Português de Acreditação
(IPAC), with the vocabulary of the Portuguese VIM published by the Instituto Português da Qualidade (IPQ),
NP EN ISO/IEC 17025 and the 1990 orthographic agreement as Portugal applies it. pt-PT is a **full catalog,
not an override**: every message has its own pt-PT text, and where Portugal writes exactly what Brazil
writes, the msgstr repeats the pt-BR text on purpose (see [i18n.md](architecture/i18n.md#fallback-chains)).

### Style

- No "você" and no "tu": the third person, as Portuguese software writes ("Introduza o nome", "o seu
  laboratório", "Pode alterar…"). Buttons are infinitives: **Guardar**, **Cancelar**, **Eliminar**,
  **Editar**, **Adicionar**, **Pesquisar**, **Filtrar**, **Fechar**, **Seguinte**, **Anterior**;
  **Iniciar sessão** / **Terminar sessão**; **Palavra-passe**; **Definições**.
- Portugal's words, not Brazil's:

  | pt-BR                         | pt-PT                            |
  | :---------------------------- | :------------------------------- |
  | usuário                       | utilizador                       |
  | arquivo                       | ficheiro                         |
  | tela                          | ecrã                             |
  | salvar                        | guardar                          |
  | baixar / download             | transferir                       |
  | enviar arquivo / upload       | carregar ficheiro                |
  | cadastro / cadastrar          | registo / registar               |
  | registro                      | registo                          |
  | equipe                        | equipa                           |
  | celular                       | telemóvel                        |
  | contato                       | contacto                         |
  | senha                         | palavra-passe                    |
  | planilha                      | folha de cálculo                 |
  | treinamento                   | formação                         |
  | gerenciar / gerente           | gerir / gestor                   |
  | faturamento                   | faturação                        |
  | nota fiscal                   | fatura                           |
  | ônibus, econômico, eletrônico | autocarro, económico, eletrónico |
  | recepção, fato                | receção, facto                   |

- Brazilian things keep their Brazilian names: CNPJ, CPF, CEP, bairro, NF-e, NFS-e, Simples Nacional,
  Inmetro, Ipem, Cgcre, RBC, Portaria (a Brazilian statute).
- No space before `: ; ? !`; decimal comma; dates dd/mm/aaaa; the apostrophe ’ (U+2019).
- Plurals: `one` is 1 only (Portugal, unlike Brazil, puts 0 in `other`); keep every `=0` branch.

### Terms

| pt-BR                                  | pt-PT                                          |
| :------------------------------------- | :--------------------------------------------- |
| Calibração                             | Calibração                                     |
| Certificado de calibração              | Certificado de calibração                      |
| Instrumento / Padrão                   | Instrumento / Padrão                           |
| Ordem de serviço (OS)                  | Ordem de serviço (OS)                          |
| Orçamento                              | Orçamento                                      |
| Recebimento (do instrumento)           | Receção                                        |
| Coleta (do instrumento)                | Recolha                                        |
| Cadastros                              | Registos                                       |
| Configurações                          | Definições                                     |
| Aprovação / Aprovar                    | Aprovação / Aprovar                            |
| Responsável técnico                    | Responsável técnico                            |
| Rascunho                               | Rascunho                                       |
| Mensurando                             | Mensuranda                                     |
| Incerteza expandida (U)                | Incerteza expandida (U)                        |
| Fator de abrangência (k)               | Fator de expansão (k)                          |
| Probabilidade de abrangência           | Probabilidade de expansão                      |
| Rastreabilidade metrológica            | Rastreabilidade metrológica                    |
| Selo de acreditação                    | Símbolo de acreditação                         |
| Escopo acreditado                      | Âmbito da acreditação                          |
| Verificação metrológica (legal)        | Verificação metrológica (primeira / periódica) |
| Aprovação de modelo                    | Aprovação de modelo                            |
| Não conformidade (NC)                  | Não conformidade (NC)                          |
| Ensaio de proficiência (EP)            | Ensaio de aptidão (EA)                         |
| Treinamento                            | Formação                                       |
| Faturamento / Nota fiscal              | Faturação / Fatura                             |
| Nota de crédito / Documento de crédito | Nota de crédito / Documento de crédito         |
| Unidade (organization unit)            | Unidade                                        |
| Unidade (unit of measure)              | Unidade                                        |
| Acordo comercial                       | Acordo comercial                               |

## Certificate terms

The words of the issued certificate in its text languages (pt-BR, en, fr-CA, es, de, fr-FR; es-MX and
the bilingual certificates reuse them). The PDF is
not translated by Lingui: its text lives in typed catalogs
(`packages/documents/src/certificate/messages/`), and these are the terms they use. Sources:
the VIM (JCGM 200:2012) and the GUM (JCGM 100:2008) in English, their official French versions,
and the Spanish VIM of the Centro Español de Metrología (3.ª edición), except where Latin America's
usage differs: the combined standard uncertainty is _incertidumbre estándar combinada_, as in CENAM's
GUM guide (_Guía para estimar la incertidumbre de la medición_, Schmid and Lazos) and the EMA, and the
weighing instrument's Max is _alcance máximo_ (OIML R 76 in Spanish). The UI's English above
stays as it is; this table governs the certificate. Decisions:
[certificate-languages.md](architecture/certificate-languages.md).

| pt-BR                               | en                                   | fr-CA                                  | es                                   | de                                 | fr-FR                                  |
| :---------------------------------- | :----------------------------------- | :------------------------------------- | :----------------------------------- | :--------------------------------- | :------------------------------------- |
| Certificado de calibração           | Calibration certificate              | Certificat d'étalonnage                | Certificado de calibración           | Kalibrierschein                    | Certificat d’étalonnage                |
| Calibração                          | Calibration                          | Étalonnage                             | Calibración                          | Kalibrierung                       | Étalonnage                             |
| Item calibrado                      | Calibrated item                      | Objet étalonné                         | Ítem calibrado                       | Kalibriergegenstand                | Objet étalonné                         |
| Padrão (de medição)                 | Measurement standard                 | Étalon                                 | Patrón                               | Normal                             | Étalon                                 |
| Rastreabilidade metrológica         | Metrological traceability            | Traçabilité métrologique               | Trazabilidad metrológica             | Metrologische Rückführung          | Traçabilité métrologique               |
| Mensurando                          | Measurand                            | Mesurande                              | Mensurando                           | Messgröße                          | Mesurande                              |
| Indicação                           | Indication                           | Indication                             | Indicación                           | Anzeige                            | Indication                             |
| Erro (de medição)                   | (Measurement) error                  | Erreur (de mesure)                     | Error (de medida)                    | Messabweichung                     | Erreur (de mesure)                     |
| Valor verdadeiro convencional (VVC) | Conventional value                   | Valeur conventionnelle                 | Valor convencional                   | Konventioneller Wert               | Valeur conventionnelle                 |
| Ajuste (antes / após o)             | (Before / after) adjustment          | (Avant / après) ajustage               | (Antes / después del) ajuste         | (Vor / nach der) Justierung        | (Avant / après) ajustage               |
| Incerteza de medição                | Measurement uncertainty              | Incertitude de mesure                  | Incertidumbre de medida              | Messunsicherheit                   | Incertitude de mesure                  |
| Incerteza expandida (U)             | Expanded uncertainty                 | Incertitude élargie                    | Incertidumbre expandida              | Erweiterte Messunsicherheit        | Incertitude élargie                    |
| Incerteza padrão combinada          | Combined standard uncertainty        | Incertitude-type composée              | Incertidumbre estándar combinada     | Kombinierte Standardunsicherheit   | Incertitude-type composée              |
| Fator de abrangência (k)            | Coverage factor                      | Facteur d'élargissement                | Factor de cobertura                  | Erweiterungsfaktor                 | Facteur d’élargissement                |
| Probabilidade de abrangência        | Coverage probability                 | Probabilité de couverture              | Probabilidad de cobertura            | Überdeckungswahrscheinlichkeit     | Probabilité de couverture              |
| Graus de liberdade efetivos ν(eff)  | Effective degrees of freedom         | Degrés de liberté effectifs            | Grados de libertad efectivos         | Effektive Freiheitsgrade           | Degrés de liberté effectifs            |
| Distribuição normal / t             | Normal distribution / t-distribution | Loi normale / loi de Student           | Distribución normal / distribución t | Normalverteilung / t-Verteilung    | Loi normale / loi de Student           |
| Repetibilidade                      | Repeatability                        | Répétabilité                           | Repetibilidad                        | Wiederholpräzision                 | Répétabilité                           |
| Excentricidade (OIML R 76)          | Eccentricity                         | Excentration                           | Excentricidad                        | Außermittige Belastung             | Excentration                           |
| Capacidade (Max, OIML R 76)         | Capacity                             | Portée maximale                        | Alcance máximo                       | Höchstlast                         | Portée maximale                        |
| Divisão (d, OIML R 76)              | Scale interval                       | Échelon                                | División de escala                   | Teilungswert                       | Échelon                                |
| Condições ambientais                | Environmental conditions             | Conditions ambiantes                   | Condiciones ambientales              | Umgebungsbedingungen               | Conditions ambiantes                   |
| Declaração de conformidade          | Statement of conformity              | Déclaration de conformité              | Declaración de conformidad           | Konformitätsaussage                | Déclaration de conformité              |
| Regra de decisão                    | Decision rule                        | Règle de décision                      | Regla de decisión                    | Entscheidungsregel                 | Règle de décision                      |
| Desvios em relação ao método        | Deviations from the method           | Écarts par rapport à la méthode        | Desviaciones respecto al método      | Abweichungen vom Verfahren         | Écarts par rapport à la méthode        |
| Retificação / substitui             | Amendment / replaces                 | Rectification / remplace               | Rectificación / reemplaza            | Berichtigung / ersetzt             | Rectification / annule et remplace     |
| Acordo de Reconhecimento Mútuo      | Mutual Recognition Arrangement       | Arrangement de reconnaissance mutuelle | Acuerdo de Reconocimiento Mutuo      | Gegenseitiges Anerkennungsabkommen | Arrangement de reconnaissance mutuelle |
| Verificação de autenticidade        | Authenticity verification            | Vérification d'authenticité            | Verificación de autenticidad         | Echtheitsprüfung                   | Vérification d’authenticité            |
| Página X de Y                       | Page X of Y                          | Page X de Y                            | Página X de Y                        | Seite X von Y                      | Page X sur Y                           |

| Tradução: (sentença prescrita) | Translation: | Traduction : | Traducción: | Übersetzung: | Traduction : |
| Número de série | Serial number | Numéro de série | N.º de serie | Seriennummer | Numéro de série |

Kept as written in every language: U, k, ν(eff), ∞, SI and unit symbols; Cgcre, Inmetro, RBC,
CNPJ, ILAC; ABNT NBR ISO/IEC 17025 and every standard or document name; the Cgcre seal. Cgcre's
two prescribed sentences (NIE-Cgcre-009 §11.5.2 and §11.5.8.1) print in pt-BR on every
certificate, followed by the "Translation:" line. es-MX uses the es column (only the numbers
differ); the bilingual certificate (fr-CA+en) prints the fr-CA and the en column, French first.
French spells "Numéro de série": "N°" would print the degree sign as a superscript o.

The certificate terms of layout 1.6.0 (it from ACCREDIA and the Italian VIM and GUM, nl from the RvA and
the Dutch VIM, pl from the PCA and the Polish VIM and GUM of the Główny Urząd Miar, pt-PT from IPAC and
the Portuguese VIM of the IPQ). The bilingual certificates it+en, nl+en, pl+en and pt-PT+en print
these with the en column.

| pt-BR                               | it                            | nl                                               | pl                                    | pt-PT                                |
| :---------------------------------- | :---------------------------- | :----------------------------------------------- | :------------------------------------ | :----------------------------------- |
| Certificado de calibração           | Certificato di taratura       | Kalibratiecertificaat                            | Świadectwo wzorcowania                | Certificado de calibração            |
| Item calibrado                      | Oggetto della taratura        | Kalibratieobject                                 | Przedmiot wzorcowania                 | Item calibrado                       |
| Cliente                             | Cliente                       | Opdrachtgever                                    | Zleceniodawca                         | Cliente                              |
| Padrão (de medição)                 | Campione                      | Normaal                                          | Wzorzec                               | Padrão                               |
| Rastreabilidade metrológica         | Riferibilità metrologica      | Metrologische herleidbaarheid                    | Spójność pomiarowa                    | Rastreabilidade metrológica          |
| Indicação                           | Indicazione                   | Aanwijzing                                       | Wskazanie                             | Indicação                            |
| Erro (de medição)                   | Errore                        | Meetfout                                         | Błąd pomiaru                          | Erro                                 |
| Valor verdadeiro convencional (VVC) | Valore convenzionale          | Conventionele waarde                             | Wartość umowna                        | Valor convencional                   |
| Ajuste (antes / após o)             | (Prima / dopo la) regolazione | (Vóór / na) justering                            | (Przed / po) adiustacji               | (Antes / após o) ajuste              |
| Incerteza expandida (U)             | Incertezza estesa             | Uitgebreide meetonzekerheid                      | Niepewność rozszerzona                | Incerteza expandida                  |
| Incerteza padrão combinada          | Incertezza tipo composta      | Gecombineerde standaardonzekerheid               | Niepewność standardowa złożona        | Incerteza-padrão combinada           |
| Fator de abrangência (k)            | Fattore di copertura          | Dekkingsfactor                                   | Współczynnik rozszerzenia             | Fator de expansão                    |
| Probabilidade de abrangência        | Probabilità di copertura      | Dekkingswaarschijnlijkheid                       | Prawdopodobieństwo rozszerzenia       | Probabilidade de expansão            |
| Graus de liberdade efetivos ν(eff)  | Gradi di libertà effettivi    | Effectieve vrijheidsgraden                       | Efektywna liczba stopni swobody       | Graus de liberdade efetivos          |
| Repetibilidade                      | Ripetibilità                  | Herhaalbaarheid                                  | Powtarzalność                         | Repetibilidade                       |
| Excentricidade (OIML R 76)          | Eccentricità                  | Excentriciteit                                   | Obciążenie mimośrodowe                | Excentricidade                       |
| Capacidade / Divisão (OIML R 76)    | Portata / Divisione           | Maximaal weegvermogen / Werkelijke afleeseenheid | Obciążenie maksymalne / Działka elem. | Capacidade máxima / Divisão          |
| Escopo da acreditação               | Scopo di accreditamento       | Accreditatiescope                                | Zakres akredytacji                    | Âmbito da acreditação                |
| Retificação / substitui             | Sostituisce                   | Vervangt                                         | Zastępuje                             | Anula e substitui                    |
| Página X de Y                       | Pagina X di Y                 | Pagina X van Y                                   | Strona X z Y                          | Página X de Y                        |
| Tradução: (sentença prescrita)      | Traduzione:                   | Vertaling:                                       | Tłumaczenie:                          | Tradução para português europeu:     |
| Never, for a calibration            | verificazione, calibrazione   | ijking, keuring                                  | legalizacja, sprawdzenie, kalibracja  | (pt-BR words: abrangência, registro) |

Typography: fr-CA puts a non-breaking space before `:` and `%` (OQLF); numbers and dates are
formatted by the code (decimal comma in pt-BR, fr-CA and es; point in en).
