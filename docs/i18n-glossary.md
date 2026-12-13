# Translation glossary (pt-BR → en, fr-CA, es)

The terms the translated catalogs use, so a word reads the same on every screen. The domain
terms follow the international vocabulary of metrology (VIM, JCGM 200), the GUM
(JCGM 100) and ISO/IEC 17025:2017, in their official translations for French and Spanish.
How the catalogs work: [i18n.md](architecture/i18n.md).

- [English](#english-glossary-pt-br--en)
- [Français canadien](#français-canadien-pt-br--fr-ca)
- [Español](#español-pt-br--es)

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

| pt-BR                      | en                   |
| :------------------------- | :------------------- |
| Orçamento                  | Quote                |
| Serviço / Tabela de preços | Service / Price list |
| Faturamento / Faturar      | Billing / Bill       |
| Fatura / Nota fiscal       | Invoice              |
| Pronto para faturar        | Ready to bill        |
| Acordo comercial           | Commercial agreement |
| Sob consulta               | On request           |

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

| pt-BR                      | fr-CA                   |
| :------------------------- | :---------------------- |
| Orçamento                  | Soumission              |
| Serviço / Tabela de preços | Service / Liste de prix |
| Faturamento / Faturar      | Facturation / Facturer  |
| Fatura / Nota fiscal       | Facture                 |
| Pronto para faturar        | Prêt à facturer         |
| Acordo comercial           | Entente commerciale     |
| Sob consulta               | Sur demande             |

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

| pt-BR                      | es                          |
| :------------------------- | :-------------------------- |
| Orçamento                  | Cotización                  |
| Serviço / Tabela de preços | Servicio / Lista de precios |
| Faturamento / Faturar      | Facturación / Facturar      |
| Fatura / Nota fiscal       | Factura                     |
| Pronto para faturar        | Listo para facturar         |
| Acordo comercial           | Acuerdo comercial           |
| Sob consulta               | A consultar                 |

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

## Certificate terms

The words of the issued certificate in its text languages (pt-BR, en, fr-CA, es; es-MX and the
bilingual fr-CA+en certificate reuse them). The PDF is
not translated by Lingui: its text lives in typed catalogs
(`packages/documents/src/certificate/messages/`), and these are the terms they use. Sources:
the VIM (JCGM 200:2012) and the GUM (JCGM 100:2008) in English, their official French versions,
and the Spanish VIM of the Centro Español de Metrología (3.ª edición). The UI's English above
stays as it is; this table governs the certificate. Decisions:
[certificate-languages.md](architecture/certificate-languages.md).

| pt-BR                               | en                                   | fr-CA                                  | es                                   |
| :---------------------------------- | :----------------------------------- | :------------------------------------- | :----------------------------------- |
| Certificado de calibração           | Calibration certificate              | Certificat d'étalonnage                | Certificado de calibración           |
| Calibração                          | Calibration                          | Étalonnage                             | Calibración                          |
| Item calibrado                      | Calibrated item                      | Objet étalonné                         | Ítem calibrado                       |
| Padrão (de medição)                 | Measurement standard                 | Étalon                                 | Patrón                               |
| Rastreabilidade metrológica         | Metrological traceability            | Traçabilité métrologique               | Trazabilidad metrológica             |
| Mensurando                          | Measurand                            | Mesurande                              | Mensurando                           |
| Indicação                           | Indication                           | Indication                             | Indicación                           |
| Erro (de medição)                   | (Measurement) error                  | Erreur (de mesure)                     | Error (de medida)                    |
| Valor verdadeiro convencional (VVC) | Conventional value                   | Valeur conventionnelle                 | Valor convencional                   |
| Ajuste (antes / após o)             | (Before / after) adjustment          | (Avant / après) ajustage               | (Antes / después del) ajuste         |
| Incerteza de medição                | Measurement uncertainty              | Incertitude de mesure                  | Incertidumbre de medida              |
| Incerteza expandida (U)             | Expanded uncertainty                 | Incertitude élargie                    | Incertidumbre expandida              |
| Incerteza padrão combinada          | Combined standard uncertainty        | Incertitude-type composée              | Incertidumbre típica combinada       |
| Fator de abrangência (k)            | Coverage factor                      | Facteur d'élargissement                | Factor de cobertura                  |
| Probabilidade de abrangência        | Coverage probability                 | Probabilité de couverture              | Probabilidad de cobertura            |
| Graus de liberdade efetivos ν(eff)  | Effective degrees of freedom         | Degrés de liberté effectifs            | Grados de libertad efectivos         |
| Distribuição normal / t             | Normal distribution / t-distribution | Loi normale / loi de Student           | Distribución normal / distribución t |
| Repetibilidade                      | Repeatability                        | Répétabilité                           | Repetibilidad                        |
| Excentricidade (OIML R 76)          | Eccentricity                         | Excentration                           | Excentricidad                        |
| Divisão (d, OIML R 76)              | Scale interval                       | Échelon                                | División de escala                   |
| Condições ambientais                | Environmental conditions             | Conditions ambiantes                   | Condiciones ambientales              |
| Declaração de conformidade          | Statement of conformity              | Déclaration de conformité              | Declaración de conformidad           |
| Regra de decisão                    | Decision rule                        | Règle de décision                      | Regla de decisión                    |
| Desvios em relação ao método        | Deviations from the method           | Écarts par rapport à la méthode        | Desviaciones respecto al método      |
| Retificação / substitui             | Amendment / replaces                 | Rectification / remplace               | Rectificación / reemplaza            |
| Acordo de Reconhecimento Mútuo      | Mutual Recognition Arrangement       | Arrangement de reconnaissance mutuelle | Acuerdo de Reconocimiento Mutuo      |
| Verificação de autenticidade        | Authenticity verification            | Vérification d'authenticité            | Verificación de autenticidad         |
| Página X de Y                       | Page X of Y                          | Page X de Y                            | Página X de Y                        |

| Tradução: (sentença prescrita) | Translation: | Traduction : | Traducción: |
| Número de série | Serial number | Numéro de série | N.º de serie |

Kept as written in every language: U, k, ν(eff), ∞, SI and unit symbols; Cgcre, Inmetro, RBC,
CNPJ, ILAC; ABNT NBR ISO/IEC 17025 and every standard or document name; the Cgcre seal. Cgcre's
two prescribed sentences (NIE-Cgcre-009 §11.5.2 and §11.5.8.1) print in pt-BR on every
certificate, followed by the "Translation:" line. es-MX uses the es column (only the numbers
differ); the bilingual certificate (fr-CA+en) prints the fr-CA and the en column, French first.
French spells "Numéro de série": "N°" would print the degree sign as a superscript o.
Typography: fr-CA puts a non-breaking space before `:` and `%` (OQLF); numbers and dates are
formatted by the code (decimal comma in pt-BR, fr-CA and es; point in en).
