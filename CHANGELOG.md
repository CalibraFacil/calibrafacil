# Changelog

Every release of Calibra Fácil, newest first. Entries are written by
[release-please](https://github.com/googleapis/release-please) from the
[Conventional Commits](https://www.conventionalcommits.org/) merged to `main`; see
[`DEPLOYMENT.md`](./DEPLOYMENT.md#updating) before updating an instance.

## [2.1.0](https://github.com/CalibraFacil/calibrafacil/compare/v2.0.1...v2.1.0) (2026-12-23)


### Features

* **desktop:** a Mac disk image for Apple silicon with every release ([#541](https://github.com/CalibraFacil/calibrafacil/issues/541)) ([b533494](https://github.com/CalibraFacil/calibrafacil/commit/b533494002579b1e82987f0ed2226b44f9db7801))


### Bug fixes

* **desktop:** the installed app shows its sign-in screen again ([81af018](https://github.com/CalibraFacil/calibrafacil/commit/81af018c695b6792d15cadaaabfd0a7af72624ad))

## [2.0.1](https://github.com/CalibraFacil/calibrafacil/compare/v2.0.0...v2.0.1) (2026-12-23)


### Bug fixes

* **config:** the policy line is found in a headers file with Windows line endings ([2e236f6](https://github.com/CalibraFacil/calibrafacil/commit/2e236f6e4949fb62982ab4777324f9895c03ef1d))

## [2.0.0](https://github.com/CalibraFacil/calibrafacil/compare/v1.0.0...v2.0.0) (2026-12-23)


### ⚠ BREAKING CHANGES

* **methods:** a Monte Carlo validation never holds up a certificate, and is priced before it runs
* **method-definition:** linked models are evaluated together, each at its own coverage
* **method-templates:** the weighing approximation counts what the reference masses share
* **method-definition:** a fitted curve is fitted with what its points share, and its scatter counts at its degrees of freedom
* **method-templates:** the templates say the dominant factor counts the other contributions
* **method-definition:** beside a dominant contribution k is the factor that covers the declared probability, the other contributions included
* **math-engine:** model.estimate's maximumWork is every trial at its bound
* **math-engine:** engine 1.4.0, contract 1.4, the module rebuilt and pinned
* **math-engine:** the client follows contract 1.4
* **math-engine:** a joint evaluation with each measurand's coverage, fingerprints and a joint Monte Carlo run
* **math-engine:** a Monte Carlo run under the caller's work limit, and its price before it runs
* **math-engine:** a Monte Carlo input's stream is keyed by its quantity's symbol
* **math-engine:** a fit whose observations share influences, and its fitted values
* **math-engine:** the coverage factor of a dominant contribution with the rest of the budget
* **method-templates:** the force method's example takes the readings the three series errors of cg-4 Annex B give
* **method-definition:** a fitted curve whose points scatter more than their stated uncertainties explain is fitted again, not refused
* **methods:** a Monte Carlo validation is background work with bounds, one laboratory at a time
* **methods:** the Monte Carlo gate is decided on the reviewed scenarios and the engine build, and an optimistic finding is confirmed
* **method-templates:** the volume template's inputs are a one-row table of the nominal volume, a table of fills (I_L, I_E, t_w) and the calibration's scalars.
* **method-templates:** the weighing template's u_deriva and the tachometer's u_deriva_padrao columns are now deriva and deriva_padrao, limits.
* **math-engine:** engine 1.3.0, contract 1.3, the module rebuilt and pinned
* **math-engine:** the second-order assessment covers correlated inputs and its bounds are proved
* **math-engine:** the Monte Carlo validation gives what the product's approval needs
* **methods:** whether a method version is inside the accredited scope is stated from the scope lines when the validation record is generated; the per-method column is gone
* **method-templates:** the humidity method is the DKD-R 5-8 calibration in a climatic chamber, in four linked models
* **method-templates:** the force method is the calibration of an instrument in industrial use, EURAMET cg-4 Annex B
* **methods:** a method version is used inside the accredited scope only with the laboratory's recorded validation
* **method-templates:** the weighing instrument's and the balance's repeatability is a Type A source stated by the test's largest variance
* **math-engine:** contract 1.2: repeatability as data, trapezoids, stated results and several measurands
* **methods:** a Monte Carlo validation refuses approval only where it shows the GUM interval shorter
* **method-templates:** the weighing-instrument certificate states the standard deviation of one indication and the eccentricity test
* a decision rule declares its guard band and its risk, and each point states its conformance probability
* a weight composition never adds its weights' uncertainties in quadrature
* the certificate prints the degrees of freedom k was taken at, as the engine states them, and says when k comes from a dominant distribution
* a worksheet that takes k from a probability declares the rule, and the rule it can express
* **method-templates:** the balance's budget is two phase models, its repeatability from the repeatability test
* **method-templates:** the weighing instrument's budget is the EURAMET cg-18 model the engine propagates
* **method-templates:** the tachometer and force budgets are measurement models the engine propagates
* **method-templates:** the multimeter's budget is a measurement model the engine propagates
* a measurement model declares the rule for the degrees of freedom of k and what it takes when a non-normal contribution dominates
* **math-engine:** the client follows contract 1.1
* **math-engine:** Monte Carlo's verdict says when the run cannot tell, and its stopping tolerance does not jump
* **math-engine:** the coverage factor is taken at the degrees of freedom a stated rule gives
* **jobs-core:** a Cgcre-accredited certificate says the standard uncertainty was evaluated by EA-4/02, as NIT-DICLA-021 A.6.2 requires
* **shared:** a fixed coverage factor is accepted where EA-4/02 admits it, from the degrees of freedom of ten readings
* a table's point column is declared once, and the weighing-range resolver reads it
* **web:** the bench reads a point's verdict from its margin and the decision rule, never from words
* **method-templates:** the balance method's budget is the one EURAMET cg-18 and DOQ-CGCRE-097 prescribe
* **shared:** the stated U is compared with the CMC as both are stated, exactly
* a fixed coverage factor states the probability it gives, and the certificate checks it
* **method-templates:** the multimeter template takes k from Student's t at its effective degrees of freedom
* **shared:** a certificate rounds by one declared rule, ties to even
* a method that cannot fill a certificate is not published, and its job is refused at submission
* a refusal and a calculation message name the table and the point as a person reads them
* a method's tables and columns declare what they record, and nothing finds them by name
* **db:** the stored method JSON is typed by the schemas that validate it
* **worker:** an issued certificate re-renders under the current rules, with no legacy wording kept
* a certificate checks each relation it states, and refuses when the numbers do not satisfy it
* a certificate reads a method's outputs by declared role, never by guess
* **math-engine:** 1.0.0: the Rust engine is the engine
* one exact decimal module, coverage stated as data, and no float between a measurement and a certificate
* **api:** the server side runs on the 1.0 engine, and a certificate states only what was recorded
* **web:** the lab application, the site and the desktop shell run on the 1.0 engine
* **method-definition:** the method compiler runs on the 1.0 engine
* **math-engine:** engine 0.7.0, the review of 2026-12-17

### Features

* a decision rule declares its guard band and its risk, and each point states its conformance probability ([45f0543](https://github.com/CalibraFacil/calibrafacil/commit/45f054333507ce441405a7771011c2e298d1cadf))
* a measurement model declares the rule for the degrees of freedom of k and what it takes when a non-normal contribution dominates ([c6066b7](https://github.com/CalibraFacil/calibrafacil/commit/c6066b79e40e9f42dedd873efc12764c0d41b5b3))
* a method version is validated by Monte Carlo before approval where its first-order interval is in doubt ([e9f75ef](https://github.com/CalibraFacil/calibrafacil/commit/e9f75ef97d259e96c606856bde853cea7b2fe336))
* a method's tables and columns declare what they record, and nothing finds them by name ([be4a5fb](https://github.com/CalibraFacil/calibrafacil/commit/be4a5fb60b8c94d3d25df15ab71e77dab4e0a533))
* a worksheet that takes k from a probability declares the rule, and the rule it can express ([22324a7](https://github.com/CalibraFacil/calibrafacil/commit/22324a78767c8636123b469133c532fbafa1d586))
* **api:** seed-demo --method-language creates the demo methods in a UI language ([43fed13](https://github.com/CalibraFacil/calibrafacil/commit/43fed13ef43ebc332e9859773da6f1d2de951230))
* **api:** the server side runs on the 1.0 engine, and a certificate states only what was recorded ([ecc2acc](https://github.com/CalibraFacil/calibrafacil/commit/ecc2accae3f81cb1da121fdd94e5e431c1016a30))
* **asset-types:** the multimeter offers 3¾ and 4¾ display digits ([e0ef124](https://github.com/CalibraFacil/calibrafacil/commit/e0ef12423f557f91c2305ddadd080c10ff70bb1b))
* **certificates:** Italian, Dutch, Polish and European Portuguese certificates, alone or with English (layout 1.6.0) ([b02c6e9](https://github.com/CalibraFacil/calibrafacil/commit/b02c6e9f004c6bd5c62e33ed9abda969482e17e9))
* **certificates:** one term per language on the certificate (layout 1.7.0) ([953b2ed](https://github.com/CalibraFacil/calibrafacil/commit/953b2ed8724f8727975d5fea7aa71b2503433a48))
* **certificates:** the engine's coverage sentences in Italian, Dutch, Polish and European Portuguese ([55da4b1](https://github.com/CalibraFacil/calibrafacil/commit/55da4b1899237fd03c4233be57d2ae6d29ec9cbc))
* **certificate:** the certificate states a method's fitted curve, as EURAMET cg-18 8.3 allows ([c8efbd2](https://github.com/CalibraFacil/calibrafacil/commit/c8efbd2f2f46833efc7ab9271ab1c73c9279ffa5))
* **documents:** the validation record includes each scenario's fitted curves ([9c7a3f1](https://github.com/CalibraFacil/calibrafacil/commit/9c7a3f1577f5e9ab453d58d4af700b2b80f9681d))
* **email:** every e-mail is written in its recipient's language ([f13dcd9](https://github.com/CalibraFacil/calibrafacil/commit/f13dcd98dfd83c251ea72014dfacc13709d22821))
* **i18n:** the system instrument types read in every UI language ([739e5a8](https://github.com/CalibraFacil/calibrafacil/commit/739e5a83aec2eff9dc6ff3a37cc422f4595825ee))
* **jobs:** a calibration whose result carries a doubt its method's validation never examined is approved only with a recorded confirmation ([30d8c23](https://github.com/CalibraFacil/calibrafacil/commit/30d8c23e8488138b35d9f72a73966cfb9a546efd))
* **math-engine:** 1.0.0: the Rust engine is the engine ([3f6aed0](https://github.com/CalibraFacil/calibrafacil/commit/3f6aed06df677cc81b7f2016fd5f82f86e6d6077))
* **math-engine:** a dominant rectangular, triangular or U-shaped contribution is reported ([614b81f](https://github.com/CalibraFacil/calibrafacil/commit/614b81fef91bc9c6319346406c42cf37ea4dbb57))
* **math-engine:** a fit whose observations share influences, and its fitted values ([25bc6f6](https://github.com/CalibraFacil/calibrafacil/commit/25bc6f6520d0eb92c4f0d5330cfd0b463d432f98))
* **math-engine:** a joint evaluation with each measurand's coverage, fingerprints and a joint Monte Carlo run ([0a3abd2](https://github.com/CalibraFacil/calibrafacil/commit/0a3abd2326ed5c2565012a14edc406d5074e573a))
* **math-engine:** a Monte Carlo input's stream is keyed by its quantity's symbol ([aca96ed](https://github.com/CalibraFacil/calibrafacil/commit/aca96ed3679bad29525c567fde01abf612567b30))
* **math-engine:** a Monte Carlo run under the caller's work limit, and its price before it runs ([a120a44](https://github.com/CalibraFacil/calibrafacil/commit/a120a4404ff033b036582d925e635bc4932630c9))
* **math-engine:** a typed client for the 1.0 module, and the oracle's cases ([044c330](https://github.com/CalibraFacil/calibrafacil/commit/044c330d0fcf23b09a1791c554e541da8f01c9b9))
* **math-engine:** contract 1.2: repeatability as data, trapezoids, stated results and several measurands ([c7ff200](https://github.com/CalibraFacil/calibrafacil/commit/c7ff200b7b1eca595963f00620e5a267610746a8))
* **math-engine:** curve.fit, least squares of a calibration curve in exact arithmetic ([81704a2](https://github.com/CalibraFacil/calibrafacil/commit/81704a2db5b0340ddc09bb205c2e482eeafde120))
* **math-engine:** exact arithmetic, statistics and the formula parser in Rust ([0fd8970](https://github.com/CalibraFacil/calibrafacil/commit/0fd8970125325fb8aa8dc6d9cede74863a65eafd))
* **math-engine:** formulas, the uncertainty combination and the second-order assessment of the 1.0 engine ([e000a7d](https://github.com/CalibraFacil/calibrafacil/commit/e000a7d5377c62d51f2c79e75b1691bd12ab571f))
* **math-engine:** formulas, Type A and B, and the WebAssembly module in Rust ([771f45b](https://github.com/CalibraFacil/calibrafacil/commit/771f45b2a135a8aca7392c5d4b119a5c0866923c))
* **math-engine:** Monte Carlo's verdict says when the run cannot tell, and its stopping tolerance does not jump ([39e9523](https://github.com/CalibraFacil/calibrafacil/commit/39e952307dd2d832b7f98fd2a0c5d02fa65b8ae5))
* **math-engine:** the 1.0 engine answers requests end to end ([efd6c00](https://github.com/CalibraFacil/calibrafacil/commit/efd6c0076a071bd6058baf0ef16698d104c2f899))
* **math-engine:** the client and the oracle follow the protocol of the security round ([94c2a69](https://github.com/CalibraFacil/calibrafacil/commit/94c2a69c622fa7be50843ae8566165a83a837d90))
* **math-engine:** the client follows contract 1.1 ([2bcb855](https://github.com/CalibraFacil/calibrafacil/commit/2bcb855856c48d21e62685e566b6e4059f95d5b6))
* **math-engine:** the client follows contract 1.2 ([a0b9abd](https://github.com/CalibraFacil/calibrafacil/commit/a0b9abd5c8b40583abc4bf1fef6503f174571b0d))
* **math-engine:** the client follows contract 1.3 ([2a597a4](https://github.com/CalibraFacil/calibrafacil/commit/2a597a454758958ba5f129c3f4756eab77325e5e))
* **math-engine:** the client follows contract 1.4 ([e21a62a](https://github.com/CalibraFacil/calibrafacil/commit/e21a62aa631dbe6793db0c595b00609413d8ef88))
* **math-engine:** the coverage factor is taken at the degrees of freedom a stated rule gives ([0eda653](https://github.com/CalibraFacil/calibrafacil/commit/0eda653f4cfabba3f5c634996edff2722ac053f7))
* **math-engine:** the coverage factor of a dominant contribution with the rest of the budget ([a8d8c19](https://github.com/CalibraFacil/calibrafacil/commit/a8d8c1966f699c08eabf2611d8c7e2f206704b9d))
* **math-engine:** the foundation of a Rust engine and its conformance corpus ([4cc9838](https://github.com/CalibraFacil/calibrafacil/commit/4cc9838af38fec5ac746f580506c9a12c08b7423))
* **math-engine:** the measurement model in Rust; the port reproduces 0.7.0 ([f1e0321](https://github.com/CalibraFacil/calibrafacil/commit/f1e032145f01dd31b28f2af9de9b3a4e3b0d26be))
* **math-engine:** the Monte Carlo validation gives what the product's approval needs ([99dd3c3](https://github.com/CalibraFacil/calibrafacil/commit/99dd3c3af9d9812d48897beeaca3f249d47af578))
* **math-engine:** the numbers, Monte Carlo and requests of the 1.0 engine ([d2e2d8c](https://github.com/CalibraFacil/calibrafacil/commit/d2e2d8cc6c94c35ca159960de637d056d902cb5a))
* **math-engine:** the Rust engine has no unsafe code and no dependency ([2488802](https://github.com/CalibraFacil/calibrafacil/commit/2488802c99a585298e332cfe9c351bf0bcfd4cb6))
* **math-engine:** the second-order assessment covers correlated inputs and its bounds are proved ([50bec7d](https://github.com/CalibraFacil/calibrafacil/commit/50bec7df3982517e2b50de27512f805368822576))
* **math-engine:** the wire carries what the reference can observe of a value ([3b4bdbf](https://github.com/CalibraFacil/calibrafacil/commit/3b4bdbf31c2632292f68f148c8bb06a9c22e6649))
* **method-definition:** a fitted curve is fitted with what its points share, and its scatter counts at its degrees of freedom ([15313a8](https://github.com/CalibraFacil/calibrafacil/commit/15313a8a49d0013cc23a5b449234bc19a6b8e539))
* **method-definition:** a method fits a calibration curve over the rows of its points table ([0753176](https://github.com/CalibraFacil/calibrafacil/commit/07531767de2d364c90b9ee84d9e833e194041a8e))
* **method-definition:** count(x), the number of rows a result averages ([c44a196](https://github.com/CalibraFacil/calibrafacil/commit/c44a19655037201fd1fc45f715657a73b0eaf460))
* **method-definition:** first(x), the value in a table's first row ([9444479](https://github.com/CalibraFacil/calibrafacil/commit/9444479a79068f2d52f2e6e25778d23fde30195d))
* **method-definition:** repeatability stated as data, a pooled repeatability as method data, and the trapezoids ([4fdc653](https://github.com/CalibraFacil/calibrafacil/commit/4fdc653b9a0f499beca0909315fd0da4b3f22467))
* **method-definition:** the method compiler runs on the 1.0 engine ([a42be3f](https://github.com/CalibraFacil/calibrafacil/commit/a42be3fcf5591bc76aca5396407cc2a4d71ce007))
* **method-templates:** a template declares validations, localized like its other texts ([f8c008b](https://github.com/CalibraFacil/calibrafacil/commit/f8c008bdb41808dbb4e5c52f0503a774d756ac3c))
* **method-templates:** a template yields its text in any UI language ([f93ff32](https://github.com/CalibraFacil/calibrafacil/commit/f93ff32581bc186f97204748b604b602433a49c0))
* **method-templates:** the 1.0 engine's variance steps and worked-example sources in every language ([8903b2e](https://github.com/CalibraFacil/calibrafacil/commit/8903b2eecf43d6e364c88608a72562b15cdbfb91))
* **method-templates:** the balance's budget is two phase models, its repeatability from the repeatability test ([174463c](https://github.com/CalibraFacil/calibrafacil/commit/174463c7b6f91f232018cabb260f65f1cf9e70d5))
* **method-templates:** the force method is the calibration of an instrument in industrial use, EURAMET cg-4 Annex B ([c2b9516](https://github.com/CalibraFacil/calibrafacil/commit/c2b9516530fede81ddb20cd7b7ab55c07c3e48a8))
* **method-templates:** the humidity method is the DKD-R 5-8 calibration in a climatic chamber, in four linked models ([b797cf5](https://github.com/CalibraFacil/calibrafacil/commit/b797cf5684e356015634a2f4eeb89b4cc22d9642))
* **method-templates:** the method templates in Canadian French (official French VIM/GUM, OIML R 76-1 and Measurement Canada terms) ([c412d5e](https://github.com/CalibraFacil/calibrafacil/commit/c412d5ec41419f7e3460a990d742b0a3c90b0b23))
* **method-templates:** the method templates in Dutch (RvA, VITO, MASSLAB and the Dutch NAWI directive) ([6a6f15b](https://github.com/CalibraFacil/calibrafacil/commit/6a6f15b785ac1270c734319f7a82366eceb57636))
* **method-templates:** the method templates in English (VIM/GUM and the EURAMET guides' own terms) ([5d14290](https://github.com/CalibraFacil/calibrafacil/commit/5d1429036c15d1cb50bc214dc931aff961e3c80b))
* **method-templates:** the method templates in European Portuguese (IPQ–Inmetro VIM 2012 Portugal notes, IPAC OGC010 and RELACRE guides) ([01f8d02](https://github.com/CalibraFacil/calibrafacil/commit/01f8d02c1205a6d0eea3d0ae64751083cad2edcf))
* **method-templates:** the method templates in French of France (official French VIM/GUM, COFRAC LAB GTA 95, ISO 376 and ISO 4787 in French) ([b0ffdd0](https://github.com/CalibraFacil/calibrafacil/commit/b0ffdd038d1b1ff6834ada1959590c702bfb3550))
* **method-templates:** the method templates in German (German EA-4/02 by DAkkS, DKD-R 7-2, DKD-R 3-3 and DKD-R 5-8) ([4dfd666](https://github.com/CalibraFacil/calibrafacil/commit/4dfd66605e053819dfbab79b64818ac6747b6382))
* **method-templates:** the method templates in Italian (Italian VIM, ACCREDIA DT-0002 and DT-04-DC, INRiM) ([dd8ff0c](https://github.com/CalibraFacil/calibrafacil/commit/dd8ff0cbebd9cb9c39ffbf48ddcb9b9b3ad76ffc))
* **method-templates:** the method templates in Polish (the PCA/GUM Polish EA-4/02, Polish VIM terms and GUM bulletins) ([3dacbc4](https://github.com/CalibraFacil/calibrafacil/commit/3dacbc415cf39fbda28bb288f1a09248adfffc34))
* **method-templates:** the method templates in Spanish (CENAM, SIM MWG7/cg-01, the Spanish EA-4/02 and EURAMET cg-4) ([3082d59](https://github.com/CalibraFacil/calibrafacil/commit/3082d5980214fd586852b8dc55348f5687289aec))
* **method-templates:** the multimeter's budget is a measurement model the engine propagates ([a0ea814](https://github.com/CalibraFacil/calibrafacil/commit/a0ea814395782f588f4eb3c8a06dff39ef92f5db))
* **method-templates:** the nominal point columns and the independent reference in every language ([4d9276c](https://github.com/CalibraFacil/calibrafacil/commit/4d9276c3c85d0144425f999ecce8fd3cec0dd7e5))
* **method-templates:** the tachometer and force budgets are measurement models the engine propagates ([0545923](https://github.com/CalibraFacil/calibrafacil/commit/0545923da200bba4ff08f8910afc855b11f97923))
* **method-templates:** the templates say the dominant factor counts the other contributions ([8da4e6b](https://github.com/CalibraFacil/calibrafacil/commit/8da4e6b071ff6c9c1b577b0d9b68c12f0d6851ed))
* **method-templates:** the verification marker is language-neutral and reads in each language ([e72191c](https://github.com/CalibraFacil/calibrafacil/commit/e72191cdc517e107b72f660dfab9514cc602b34d))
* **method-templates:** the volume method carries every term of cg-19 equation (5) and reproduces Example 1 ([8a821a7](https://github.com/CalibraFacil/calibrafacil/commit/8a821a7fb83359441c580e5a244567a1aa72ad76))
* **method-templates:** the weighing approximation counts what the reference masses share ([8a8b485](https://github.com/CalibraFacil/calibrafacil/commit/8a8b48564272eacdb076a3ae5846e28475a7968c))
* **method-templates:** the weighing instrument's and the balance's repeatability is a Type A source stated by the test's largest variance ([45cb3d4](https://github.com/CalibraFacil/calibrafacil/commit/45cb3d41f497320140696b798b310bad0ec3d1f8))
* **method-templates:** the weighing instrument's budget is the EURAMET cg-18 model the engine propagates ([e0dbcab](https://github.com/CalibraFacil/calibrafacil/commit/e0dbcab340cff585af8aa9a7125912c15f8b3ede))
* **method-templates:** the weighing template approximates the error of indication by a straight line through zero ([4eb4a36](https://github.com/CalibraFacil/calibrafacil/commit/4eb4a36aa6173f90804a00c805658f4b5c548900))
* **method-templates:** the weighing-instrument certificate states the standard deviation of one indication and the eccentricity test ([341d802](https://github.com/CalibraFacil/calibrafacil/commit/341d802d9b1ece5d28833a4a93cc95c93112b116))
* **methods:** a measurement model reads an earlier model's result, and linked models are evaluated jointly with their covariance ([f3f7bec](https://github.com/CalibraFacil/calibrafacil/commit/f3f7bec16c4831ea02ab09811cae851efcd7ef7c))
* **methods:** a method version is used inside the accredited scope only with the laboratory's recorded validation ([cd24cd1](https://github.com/CalibraFacil/calibrafacil/commit/cd24cd11542f3896452368ca3f19359fd7a7243a))
* **methods:** a method version keeps its fitted curves ([ff44040](https://github.com/CalibraFacil/calibrafacil/commit/ff44040248e63d348def8c8beffda456e30aa4e7))
* **methods:** a Monte Carlo validation is background work with bounds, one laboratory at a time ([59f017a](https://github.com/CalibraFacil/calibrafacil/commit/59f017ab861b770e87cef1db080cf20b5d4ea22d))
* **methods:** a Monte Carlo validation never holds up a certificate, and is priced before it runs ([2a81409](https://github.com/CalibraFacil/calibrafacil/commit/2a8140930f47a65d310f77cff60f8e110de5a990))
* **methods:** a Monte Carlo validation refuses approval only where it shows the GUM interval shorter ([9ee523e](https://github.com/CalibraFacil/calibrafacil/commit/9ee523ee619217b7adbbb5a2a9a40311c32d7e4c))
* **methods:** every recorded model result keeps its statement by influences, fingerprinted, and the budget view shows it ([5062dcc](https://github.com/CalibraFacil/calibrafacil/commit/5062dcc7d2cd960a85fe366241a13f0137cfe400))
* **methods:** the builder creates and edits phase blocks, and the compiler refuses an incoherent one ([537ae87](https://github.com/CalibraFacil/calibrafacil/commit/537ae87b709917d87a320e8e62ae7ce4a9c96951))
* **methods:** the model editor shows linked models that declare different coverage where the conflict is made, and aligns them in one action ([577e324](https://github.com/CalibraFacil/calibrafacil/commit/577e32419c4baad9dab025809f02862e07d39f32))
* **methods:** the model editor states repeatability as data, declares a pooled repeatability, and offers the trapezoids ([5df12a9](https://github.com/CalibraFacil/calibrafacil/commit/5df12a97b6aec8cc48bc8909231f8a2714ea7301))
* **methods:** the Monte Carlo validation reads the engine's sides and states, and a shortfall from few readings asks the approver to confirm it ([4d01713](https://github.com/CalibraFacil/calibrafacil/commit/4d01713108c6eb17d0926f594eedfe97dbbfdd0c))
* **methods:** the template picker creates the method in a chosen language ([b352496](https://github.com/CalibraFacil/calibrafacil/commit/b352496eb75a8e4ce42d29492578a843ec4bbebd))
* **methods:** the validation record of a method version, and the laboratory's own validation as data ([7267315](https://github.com/CalibraFacil/calibrafacil/commit/7267315ade7a651ffeaa1cb13ee789b648ec5a81))
* one exact decimal module, coverage stated as data, and no float between a measurement and a certificate ([5f07241](https://github.com/CalibraFacil/calibrafacil/commit/5f07241d7cbe0cce59601e1cd84fc16a3868fa61))
* **site:** sections open with one two-tone heading and show the product in joined cells ([1977558](https://github.com/CalibraFacil/calibrafacil/commit/1977558643de3f7c23304c349520434839144bfd))
* **site:** the hero is the whole lab app, and everyday work shows its screens ([5c1bb26](https://github.com/CalibraFacil/calibrafacil/commit/5c1bb26f1162ce13589e89454e2ab24ae22248ca))
* **site:** the landing opens on the app in a working lab and recalculates the uncertainty live ([aa38b1c](https://github.com/CalibraFacil/calibrafacil/commit/aa38b1c0fd7594ad38389c0226b16862da21767f))
* **site:** the live calculation follows the weighing method of engine 1.3, with every picture from one new seed run ([f3dbce5](https://github.com/CalibraFacil/calibrafacil/commit/f3dbce50485911ea16f2d73a24cf673436a9383e))
* **standards:** a standard weight is checked against OIML R 111 for the use made of it, and the reference basis of a weight composition is declared method data ([d0be75e](https://github.com/CalibraFacil/calibrafacil/commit/d0be75edbe6c1afc12048ce66fa74f8206c13036))
* the certificate prints the degrees of freedom k was taken at, as the engine states them, and says when k comes from a dominant distribution ([d7702b5](https://github.com/CalibraFacil/calibrafacil/commit/d7702b5c2b4045a52ea3feb2d216775b5d662812))
* **web:** method formulas read in labels and symbols, never in variable keys ([55f9593](https://github.com/CalibraFacil/calibrafacil/commit/55f95931b178a40b035becb639d3aa63ed0ef7a8))
* **web:** template texts and the worksheet's reference standards read in labels too ([c81426d](https://github.com/CalibraFacil/calibrafacil/commit/c81426de7817691a9b03c16040679a9627bbac2e))
* **web:** the engine's new refusal and diagnostics have their messages in every locale ([668f9fc](https://github.com/CalibraFacil/calibrafacil/commit/668f9fcd7e3aef2a88cd965a82a4a91eb40fa2b7))
* **web:** the execution and review screens show a dominant contribution as what it is, and the budget view reads the engine's budget ([9e5e70e](https://github.com/CalibraFacil/calibrafacil/commit/9e5e70eeeaec344b62014745c22bcd1b7ca1a651))
* **web:** the instrument-type lists sort by the name the reader sees ([e524986](https://github.com/CalibraFacil/calibrafacil/commit/e524986f13fe4acfba8449512d9f9520f8c46b86))
* **web:** the lab application, the site and the desktop shell run on the 1.0 engine ([5d2cb8c](https://github.com/CalibraFacil/calibrafacil/commit/5d2cb8c7c020625c9e73cce5f9dddc247a8b1b79))
* **web:** the method editor declares a fitted curve, and the review shows it with its points and residuals ([803bcaf](https://github.com/CalibraFacil/calibrafacil/commit/803bcaf6daf16d8acf861a1964fdae2b20a40b62))
* **web:** the method page downloads the validation record and records the laboratory's own validation ([de469cd](https://github.com/CalibraFacil/calibrafacil/commit/de469cd12c62b911d63b2bec6b09947d64d08f59))
* **web:** the methods screens read engine 1.3's new codes in every language ([54a5d0b](https://github.com/CalibraFacil/calibrafacil/commit/54a5d0ba67f3ed73a006fd4bc54952a79f624de2))
* **web:** the model editor names each related quantity by its label ([3afb08e](https://github.com/CalibraFacil/calibrafacil/commit/3afb08e9c257901873afe20b83377b218388a10a))


### Bug fixes

* a certificate checks each relation it states, and refuses when the numbers do not satisfy it ([a443149](https://github.com/CalibraFacil/calibrafacil/commit/a443149dfb48b527698e8d42e1c037fdceae8745))
* a certificate reads a method's outputs by declared role, never by guess ([833521a](https://github.com/CalibraFacil/calibrafacil/commit/833521aab42de06be5d91fba7ed48e21be6c89fe))
* a fixed coverage factor states the probability it gives, and the certificate checks it ([9ce9aee](https://github.com/CalibraFacil/calibrafacil/commit/9ce9aeebc3477f501ad9906920b039ff3773f59f))
* a method that cannot fill a certificate is not published, and its job is refused at submission ([5579d09](https://github.com/CalibraFacil/calibrafacil/commit/5579d096a1cddbbd5a9503e3898d5e4b470b3d46))
* a refusal and a calculation message name the table and the point as a person reads them ([1fc3db4](https://github.com/CalibraFacil/calibrafacil/commit/1fc3db47bbbd9ba3b8246dc65fce858121b1325f))
* a table's point column is declared once, and the weighing-range resolver reads it ([9d57b7a](https://github.com/CalibraFacil/calibrafacil/commit/9d57b7aa6722369523a43de1faac96fd4340a772))
* a weight composition never adds its weights' uncertainties in quadrature ([bf71ccb](https://github.com/CalibraFacil/calibrafacil/commit/bf71ccbcc1cdd209778033c7bbdba0a2a4b073f0))
* **api:** a refusal that no correction of the readings cures comes before the certificate's ([4207922](https://github.com/CalibraFacil/calibrafacil/commit/42079226827533759d850857605e5d4ae38f9feb))
* **api:** the demo seed keeps the weighing template's repeatability and eccentricity on a calibration left in progress ([148738f](https://github.com/CalibraFacil/calibrafacil/commit/148738fbcb87d7db8c1da6b2b8a64314750b8801))
* **api:** the validation record is computed after its rows are read, outside the laboratory's transaction ([9d1e06f](https://github.com/CalibraFacil/calibrafacil/commit/9d1e06fd965b30e9834c61ac0fc2e4a9ab348989))
* **client-runtime:** the policy registry has a named type, which the grown endpoint contracts need ([c2e4724](https://github.com/CalibraFacil/calibrafacil/commit/c2e4724fecdae1c30cc3248ac14c447062887cfe))
* **config:** the policy line is matched without two wildcards that overlap ([5fa186e](https://github.com/CalibraFacil/calibrafacil/commit/5fa186efa316739646c284c62e15b020a6ef0402))
* **deploy:** the built policy lets the app reach an API on another origin ([9a4b582](https://github.com/CalibraFacil/calibrafacil/commit/9a4b582369490f1e7a2533f40ba48186a5d7f3bd))
* **deps:** better-auth 1.7.16, es-toolkit 1.54 and domutils 4.1, for the advisories published on 2026-12-22 ([92511ff](https://github.com/CalibraFacil/calibrafacil/commit/92511ffa6e83d2247c5941d9453ffcd17dd47d18))
* **deps:** hono 4.13.27, for the low-severity advisory GHSA-fchq-xxfc-3c5m ([ff7f4cb](https://github.com/CalibraFacil/calibrafacil/commit/ff7f4cbb2464cc94c5a59dfcc0ef4a95b2c3c040))
* **deps:** parse5 8.1.1 (GHSA-wp8c-jm64-5g84) ([d14fe18](https://github.com/CalibraFacil/calibrafacil/commit/d14fe1842aea8a4767b7c6abab5978d2d5be2806))
* **deps:** plist 5.2.2, for the high-severity advisory GHSA-rwwr-mcmf-whxp ([7f1ea7e](https://github.com/CalibraFacil/calibrafacil/commit/7f1ea7e57c035a33948d3c28e7783fae5aeda39d))
* **desktop:** the offline calibration record is the cloud's, conformity record included, and the offline method keeps its new fields ([b962b22](https://github.com/CalibraFacil/calibrafacil/commit/b962b221cc2bd0b9ced74a18baaafec938c86b92))
* **docs:** the documentation builds without the other packages' test runners ([9689d7c](https://github.com/CalibraFacil/calibrafacil/commit/9689d7cb566a28caf848e0c21d4f0295b3ec7323))
* **docs:** the scope capture mocks the finding's figures as the contract types them ([9b60a0f](https://github.com/CalibraFacil/calibrafacil/commit/9b60a0f18f1ffa2b35ea86322354c645d83051cb))
* **docs:** the test-count script runs each package's own vitest by path ([e4e1f2b](https://github.com/CalibraFacil/calibrafacil/commit/e4e1f2b2e78746ee6b1cad49a2778c2752dee7f9))
* **documents:** the German coverage sentence takes the probability in the dative ([a10d5fe](https://github.com/CalibraFacil/calibrafacil/commit/a10d5fe6ff652c37520f076caf06bda0d5251282))
* **documents:** the validation record names engine 1.3's new diagnostics in every language ([34409c0](https://github.com/CalibraFacil/calibrafacil/commit/34409c0d111174545e4c21e004cc81441c96b2d9))
* **i18n:** one term per concept in each language ([14b9e54](https://github.com/CalibraFacil/calibrafacil/commit/14b9e542b44c69fc4d79bc9a66df7ddb53c2438d))
* **i18n:** the server sends codes, not Portuguese, for what the screens show ([27e77b7](https://github.com/CalibraFacil/calibrafacil/commit/27e77b701f654cd3533c306ecad29936ad5c3c58))
* **i18n:** the weighing plate labels use the legal-metrology terms ([31b15ce](https://github.com/CalibraFacil/calibrafacil/commit/31b15ced234c0c8500555dee1865c62c5e466147))
* **jobs-core:** a calibration with no point is refused at submission, as the certificate refuses it at approval ([2a55ebe](https://github.com/CalibraFacil/calibrafacil/commit/2a55ebea85fe1172d91b0457a3def99667138b67))
* **jobs-core:** a Cgcre-accredited certificate says the standard uncertainty was evaluated by EA-4/02, as NIT-DICLA-021 A.6.2 requires ([c8003ef](https://github.com/CalibraFacil/calibrafacil/commit/c8003ef8bb993b822e28db0fdc528d61bf90107c))
* **jobs:** a weight whose U exceeds a third of its class MPE is refused where the method bounds it by that MPE, on every path ([6b1b0e7](https://github.com/CalibraFacil/calibrafacil/commit/6b1b0e71749f30b48439503e986f780d96bce3e3))
* **labels:** the thermal label prints its certificate's language ([23d69cd](https://github.com/CalibraFacil/calibrafacil/commit/23d69cd1fb8f566fbd0bc68e77ebf124d1af9640))
* **math-engine:** a fit's prediction takes the least common multiple of its terms' denominators ([27a2829](https://github.com/CalibraFacil/calibrafacil/commit/27a28292d69061b87306e92de391e255385ba052))
* **math-engine:** engine 0.7.0, the review of 2026-12-17 ([270c514](https://github.com/CalibraFacil/calibrafacil/commit/270c51479520b87853578d943a5f921922afdf34))
* **math-engine:** logarithms of arguments far from 1 above 640 bits ([2599e6b](https://github.com/CalibraFacil/calibrafacil/commit/2599e6b8ede2e762311db8f252c9187c6657cf9b))
* **math-engine:** model.estimate's maximumWork is every trial at its bound ([7261416](https://github.com/CalibraFacil/calibrafacil/commit/7261416bbd2a4ed9c577e6d91bd337898a951e62))
* **math-engine:** the Arb reference takes the distribution's central side below t = 1 ([9bfcbca](https://github.com/CalibraFacil/calibrafacil/commit/9bfcbca370b022cb806587a477c8ddfe73559d88))
* **math-engine:** the client claims no digest it did not check, and reads own members only ([d5d23dc](https://github.com/CalibraFacil/calibrafacil/commit/d5d23dc8e122116c06bde040f878d67a28c879ef))
* **math-engine:** the client decodes a fit's quantities and its parameters' sensitivities ([5237145](https://github.com/CalibraFacil/calibrafacil/commit/523714593050284b013f7d16d89efefe270bbb66))
* **math-engine:** the findings of the security review of the request path ([85b7c2e](https://github.com/CalibraFacil/calibrafacil/commit/85b7c2e2c241d8385530cd92e0089ba794e4d993))
* **math-engine:** the measurands of a joint evaluation share one second-order work limit ([fdc3a74](https://github.com/CalibraFacil/calibrafacil/commit/fdc3a74986e5d5580165bcd3f52368ad1bbf64cc))
* **math-engine:** the verdict is 8.1.3 itself at zero error, and the stopping δ is never coarser than u(y)'s ([d31a68c](https://github.com/CalibraFacil/calibrafacil/commit/d31a68cf022a78b34b56a327ccaa8f1b21f2dc1f))
* **method-definition:** a dominant distribution's factor is taken only where it covers the declared probability ([7ea16cd](https://github.com/CalibraFacil/calibrafacil/commit/7ea16cd3c1c36125e6351ba7c5a5618cb1826cb2))
* **method-definition:** a fitted curve over any table the method accepts ([a13a2ec](https://github.com/CalibraFacil/calibrafacil/commit/a13a2ec1adf3c93c217f71764637017a0b094f30))
* **method-definition:** a fitted curve whose points scatter more than their stated uncertainties explain is fitted again, not refused ([5d60ec6](https://github.com/CalibraFacil/calibrafacil/commit/5d60ec66b74d9097a6f45d623f6ebcb223811a1e))
* **method-definition:** a fitted curve's uncertainties add back the variance its points share ([284a0f7](https://github.com/CalibraFacil/calibrafacil/commit/284a0f76f036ab5af3ec3fd4d5c14f5ec7051b7b))
* **method-definition:** a Monte Carlo slot takes the evaluation's formula limits ([b616c75](https://github.com/CalibraFacil/calibrafacil/commit/b616c7594aa4de2e79f85dac3af224d215700095))
* **method-definition:** beside a dominant contribution k is the factor that covers the declared probability, the other contributions included ([c968caa](https://github.com/CalibraFacil/calibrafacil/commit/c968caa74a1da97af35ec2f77a7903f83e440f80))
* **method-definition:** the conformity risk claim counts both tolerance limits at every accepted point ([bbc44d0](https://github.com/CalibraFacil/calibrafacil/commit/bbc44d096783045480a3b332d87949243ad237d2))
* **method-definition:** the engine's requests state the fractional rule, as contract 1.1 asks ([a5c3438](https://github.com/CalibraFacil/calibrafacil/commit/a5c34385f8767ba81cd350c6052a740444037d2d))
* **method-templates:** a humidity point below 0 °C takes the dew or frost the operator states ([a7a4d5b](https://github.com/CalibraFacil/calibrafacil/commit/a7a4d5b4837116c89adb25465598e03c56c629ae))
* **method-templates:** a standard's drift is one quantity, the limit D, everywhere ([ac2781c](https://github.com/CalibraFacil/calibrafacil/commit/ac2781c54de45bb43c1bf7262bbcca427a2dc4e4))
* **method-templates:** a zero-load point has no load rounding ([4c9a5b8](https://github.com/CalibraFacil/calibrafacil/commit/4c9a5b864dddbd8ed0c2f3b74ba2d4a07d537209))
* **method-templates:** the balance example's H1 test uses H1's data as printed ([6a6cab6](https://github.com/CalibraFacil/calibrafacil/commit/6a6cab6f71223b2c84d9b1ea798493fac625587f))
* **method-templates:** the balance method's budget is the one EURAMET cg-18 and DOQ-CGCRE-097 prescribe ([0a708f4](https://github.com/CalibraFacil/calibrafacil/commit/0a708f49185ff5f6820b6133794178af977e10e9))
* **method-templates:** the force method's example takes the readings the three series errors of cg-4 Annex B give ([5d6fa13](https://github.com/CalibraFacil/calibrafacil/commit/5d6fa135de5136fc8c16dfa6ae5379f520bf206f))
* **method-templates:** the multimeter template takes k from Student's t at its effective degrees of freedom ([bacd1bc](https://github.com/CalibraFacil/calibrafacil/commit/bacd1bc1ab39496929605a562ef47cc24427bca9))
* **method-templates:** the volume template takes the mean of the laboratory's own fills ([75ccf35](https://github.com/CalibraFacil/calibrafacil/commit/75ccf3503885a709e8ccb503316aefe96bf9b5fc))
* **methods:** a laboratory validation counts only when its comparisons name results the version computed, and its Eₙ is exact ([ed50c8d](https://github.com/CalibraFacil/calibrafacil/commit/ed50c8da733f35e83775a21e06d8aca4372e6f1c))
* **methods:** a result's statement by influences has one fingerprint in every language of its method ([926a568](https://github.com/CalibraFacil/calibrafacil/commit/926a5683a9540eadc7d542cc61f9859e7e4e2a04))
* **methods:** the Monte Carlo gate is decided on the reviewed scenarios and the engine build, and an optimistic finding is confirmed ([804cfef](https://github.com/CalibraFacil/calibrafacil/commit/804cfef65b5d9759fa2592b50082a19ae25ddf4b))
* **methods:** the validation record names every engine diagnostic and reads expressions with their labels, in every document language ([7eec886](https://github.com/CalibraFacil/calibrafacil/commit/7eec886b4094b8ddd93dcfea15c9c436c0b277ad))
* **portal:** the reliability and instrument tests send the type slug the API now carries; the generated vocabulary list is left to its generator ([cef7202](https://github.com/CalibraFacil/calibrafacil/commit/cef72023e5c51e0ad991b3d42cfc1516249de7bf))
* **schemas:** a method's quantity kind is one the product knows, and the certificate reads the range unit the schema stores ([b68002e](https://github.com/CalibraFacil/calibrafacil/commit/b68002e020cb016ccb59e75c04e6da43f1c58af1))
* **schemas:** a partial update never erases a field it does not name ([dc84169](https://github.com/CalibraFacil/calibrafacil/commit/dc8416948e670d1f1a3be69552f7d9fc5394c18c))
* **shared:** a certificate rounds by one declared rule, ties to even ([8d7bc68](https://github.com/CalibraFacil/calibrafacil/commit/8d7bc68b1fc0e14760d44e36056dddd8bd0b594b))
* **shared:** a fixed coverage factor is accepted where EA-4/02 admits it, from the degrees of freedom of ten readings ([1a56794](https://github.com/CalibraFacil/calibrafacil/commit/1a5679439e0c11de8342e6d63786537c03f14d87))
* **shared:** the certificate checks a fixed factor's degrees of freedom, and leaves its normal factor to the compiler ([2fee948](https://github.com/CalibraFacil/calibrafacil/commit/2fee9482b5179d3b5f26b558a15a35815d55cb56))
* **shared:** the decimal module's imports name their files, so node16 packages can type-check it ([3fa9d87](https://github.com/CalibraFacil/calibrafacil/commit/3fa9d87d5f22f350700fd1d128b93f39bc01ae12))
* **shared:** the stated U is compared with the CMC as both are stated, exactly ([3ea715b](https://github.com/CalibraFacil/calibrafacil/commit/3ea715b0a32812a85874b65e3acfdb3685a42fe3))
* **site:** deliberate crops, a floating verification card and shorter headings ([6566c18](https://github.com/CalibraFacil/calibrafacil/commit/6566c18a03f12dd9eba34698110c03fcfb81b2e9))
* **site:** headings wrap their own way and the portal crop meets the cell edge ([c891052](https://github.com/CalibraFacil/calibrafacil/commit/c891052b3e81736b52e5305b2b6daef7c62fbd2d))
* **site:** one inset for every picture, labelled links and a phone hero that fades out ([98cc1c7](https://github.com/CalibraFacil/calibrafacil/commit/98cc1c7e58f286cae057085c31cadb853ed81649))
* **web:** a point's live result takes U, k and ν_eff from the model that reports its value, not from an auxiliary model of the same table ([3d903d7](https://github.com/CalibraFacil/calibrafacil/commit/3d903d70428146a46ce16a1f4c8342dd19cc2360))
* **web:** a record's next-step buttons keep their width when the card leaves the side column ([d4cf0cd](https://github.com/CalibraFacil/calibrafacil/commit/d4cf0cd36fbfcabf4582ddb07f3a19d6a120fc79))
* **web:** a role the screen does not know is named as unknown, never by its key ([347cf85](https://github.com/CalibraFacil/calibrafacil/commit/347cf85dfa08e4c2a918f60ffe5d461ce60a03f3))
* **web:** linked results write r with the reports' own formatter ([487d51d](https://github.com/CalibraFacil/calibrafacil/commit/487d51d6d9b189cca3651dd52b7a83dbc704524c))
* **web:** the bench reads a point's verdict from its margin and the decision rule, never from words ([baf74e2](https://github.com/CalibraFacil/calibrafacil/commit/baf74e2a3bab7a84395f03ad97cc85c7f88c6ac1))
* **web:** the builder's range-key field says what to type, in the reader's language ([34c79cf](https://github.com/CalibraFacil/calibrafacil/commit/34c79cfeaaf056f63f0c5422b831ccbfd5be9ab0))
* **web:** the dominant-contribution note prints its share as a percentage, and U and k as the certificate rounds them ([977c8fe](https://github.com/CalibraFacil/calibrafacil/commit/977c8fea93e36561e75d15219509f4cb1b8f93ee))
* **web:** the drift field's description belongs to the number field ([6401f24](https://github.com/CalibraFacil/calibrafacil/commit/6401f246b4b7338441cb46823659e9688a58d0d6))
* **web:** the engine's ERR_DERIVED_QUANTITY is a code no method can meet ([4613eb4](https://github.com/CalibraFacil/calibrafacil/commit/4613eb46ab51690fc8db34ced9bfc6360ee6d260))
* **web:** the engine's new messages follow each country's French punctuation ([43d6812](https://github.com/CalibraFacil/calibrafacil/commit/43d6812edbb3a786ff2b32fd7b120e905477f1bb))
* **web:** the guard band's risk and its hint keep the percent sign on the number's line ([41ee2bc](https://github.com/CalibraFacil/calibrafacil/commit/41ee2bc82514d81badb6a18e8ae47bf50f1b06b8))
* **web:** the method page says what engine 1.3 does with correlated quantities ([cc86046](https://github.com/CalibraFacil/calibrafacil/commit/cc860467e1666be963f23414fc3fac22007d65c8))
* **web:** the Monte Carlo table fits the method page in four columns, numbers in the locale's minus sign ([f897e6c](https://github.com/CalibraFacil/calibrafacil/commit/f897e6cb6842423fd177b86042edf0afb93e1190))


### Performance

* **math-engine:** a batch reuses the coverage factors it has computed, at no change to any answer ([2624d55](https://github.com/CalibraFacil/calibrafacil/commit/2624d5552b87e27c1c3468dc5ba4ffb448aa4b52))
* **math-engine:** the normalising constant of Student's t is computed once per coverage factor ([338a492](https://github.com/CalibraFacil/calibrafacil/commit/338a49269e797f46791f58539127e2cf58d2386f))
* **math-engine:** the quantile search starts from the binary64 inverse, and the gamma shift takes the cheaper route ([f1f51e1](https://github.com/CalibraFacil/calibrafacil/commit/f1f51e1bce1889fc4d250f10d395c112ed28b0d1))


### Documentation

* **audits:** the 5 % rounding rule is EA-4/02 M:1999 6.3, not M:2022 ([91e639f](https://github.com/CalibraFacil/calibrafacil/commit/91e639ff73d436f462377ea28ee025fdfb800e39))
* **calibrations:** the bench's verdict under a decision rule and the point's budget, and the certificate provenance on engine 1.1.0 ([ea9c1ad](https://github.com/CalibraFacil/calibrafacil/commit/ea9c1ad5c6396c68e1ed3fa096ac7a6ac4b54d92))
* e-mails in the recipient's language, formulas by their labels, the marker in each language ([1742fed](https://github.com/CalibraFacil/calibrafacil/commit/1742fed9db2912ad713a6e8c85dcb95d60e94296))
* **math-engine:** a module with other bytes is a new version with its dossier ([2b7cd3e](https://github.com/CalibraFacil/calibrafacil/commit/2b7cd3ec6010d18b4aa6f09530dac382184f75c3))
* **math-engine:** gtc_fit.py's usage names the repository's path, not a machine's ([a2ebd55](https://github.com/CalibraFacil/calibrafacil/commit/a2ebd55b24e22317bd0b2349c3da4851c822b87a))
* **math-engine:** model.estimate's section follows model.evaluateJoint's in PROTOCOL.md ([38559c8](https://github.com/CalibraFacil/calibrafacil/commit/38559c8ec167e75321cbbaa6d5559b2e721b8a95))
* **math-engine:** SPEC 12, the READMEs and CLAUDE.md name the evidence of 1.1.0 ([320f2cb](https://github.com/CalibraFacil/calibrafacil/commit/320f2cb0912248dc27f31873a6218ae3e1215233))
* **math-engine:** the contract claims correct rounding or a refusal, and gives its 5 % its current basis ([2a8a922](https://github.com/CalibraFacil/calibrafacil/commit/2a8a922e6fd8e3cdad055765099ee3ba2a5c34c2))
* **math-engine:** the contract of the 1.0 engine ([25985a8](https://github.com/CalibraFacil/calibrafacil/commit/25985a859330df1665f6be0cd3d57bfea97e88e8))
* **math-engine:** the dossier says who wrote and who reviewed the engine ([f23f472](https://github.com/CalibraFacil/calibrafacil/commit/f23f4721cdf5d995da28461df1253129815c2f1f))
* **math-engine:** the oracle's README describes its contract 1.3 code ([ddac867](https://github.com/CalibraFacil/calibrafacil/commit/ddac867a55851274d3f980a90332cb20b2902c68))
* **math-engine:** the READMEs, SPEC 12 and CLAUDE.md name engine 1.2.0 and its new evidence ([adb46a3](https://github.com/CalibraFacil/calibrafacil/commit/adb46a36213017ee44726562200af156e3343383))
* **math-engine:** the U-shaped factor is for the symmetric interval, not the shortest ([4f248eb](https://github.com/CalibraFacil/calibrafacil/commit/4f248eba253f13aab4efa531b5492998b54efca6))
* **math-engine:** the validation dossier of 1.0.0, and the workflow that keeps its proofs running ([06d8e0d](https://github.com/CalibraFacil/calibrafacil/commit/06d8e0d5d001c95c473cfb6c030bc479212201f0))
* **method-templates:** the change record names the commit of each entry this stage added ([c4d3d90](https://github.com/CalibraFacil/calibrafacil/commit/c4d3d90369919c9c212ab0c0e4411d45eca79ae1))
* **method-templates:** the numerical change record names its commits by title ([aaff364](https://github.com/CalibraFacil/calibrafacil/commit/aaff364c65975ea5e27babfa108f5f5d32aacc7c))
* **method-templates:** the two balance methods say they treat buoyancy differently, and what it does to k and U ([6daf080](https://github.com/CalibraFacil/calibrafacil/commit/6daf08098efa156780111339c4ed0714d7696289))
* **methods:** a table declares what it records and its columns their roles ([24c934d](https://github.com/CalibraFacil/calibrafacil/commit/24c934d2023e0fd1dd5a7411ae2afdf39e8a48f4))
* **methods:** a template is created in a chosen method language, in pt-BR and en, with screenshots ([2cd28f9](https://github.com/CalibraFacil/calibrafacil/commit/2cd28f9ca2f8633210cb19aaca8fc9712c193190))
* **methods:** a template's worked example is recomputed independently, as the picker says ([0993ff6](https://github.com/CalibraFacil/calibrafacil/commit/0993ff602aa6206145e2a4125c610acf329f513a))
* **methods:** the dominant contribution and the fitted curve retaken with the new factor and fit ([c3034ec](https://github.com/CalibraFacil/calibrafacil/commit/c3034ec60e91908223c692391bb0aeb035a6f2fc))
* **methods:** the factor beside a dominant contribution, the rule for few readings and its evidence ([69c55eb](https://github.com/CalibraFacil/calibrafacil/commit/69c55ebecfc0baf567ff9a81ea956fb3e2e516f1))
* **methods:** the fitted curve with what its points share, and the degrees of freedom of its scatter ([b05060e](https://github.com/CalibraFacil/calibrafacil/commit/b05060e60c261122ac8b0cc0e61feca66054778c))
* **methods:** the lifecycle page names the pooled repeatability that makes a Monte Carlo validation comparable ([a159d9c](https://github.com/CalibraFacil/calibrafacil/commit/a159d9ce97e6327370b3c4dae7fc1299fd8983bd))
* **methods:** the measurement-model page works the change an adjustment produces through linked models, with its linked results on the review ([9d2e021](https://github.com/CalibraFacil/calibrafacil/commit/9d2e0213d3a9e60caa055cfb5c34dd2a9b7b6f7f))
* **methods:** the Monte Carlo validation's six outcomes, what refuses approval, and the conservative example retaken ([fa7886e](https://github.com/CalibraFacil/calibrafacil/commit/fa7886ea81cc6b927c56bc870d0b5b58269effe9))
* **methods:** the template catalog lists every template's budget as a measurement model the engine propagates ([7e6cb01](https://github.com/CalibraFacil/calibrafacil/commit/7e6cb010254b8ac62c843a2310ada412c68fec25))
* **methods:** the validation record's figures are retaken, and their capture states the scope the record declares ([2ccb93f](https://github.com/CalibraFacil/calibrafacil/commit/2ccb93f420e0d145192086842f5ef2c0c31d0da7))
* **methods:** the validation record's screenshot shows the laboratory's validation form, as a manager sees it ([3058477](https://github.com/CalibraFacil/calibrafacil/commit/30584774f03cebd556ae8c5513e12d96c7a9eb94))
* **methods:** what a Monte Carlo validation is asked, answers and waits for ([2f6a242](https://github.com/CalibraFacil/calibrafacil/commit/2f6a242338cc87580bd821279cc825e33bd47cba))
* **methods:** what an assessor asks about the calculation, and where each answer is ([6b251e4](https://github.com/CalibraFacil/calibrafacil/commit/6b251e40e9003055cc54182de63b4759ab60f1a3))
* **metodos:** the assessor page counts its tests when the docs build ([ccc0482](https://github.com/CalibraFacil/calibrafacil/commit/ccc048205b47007b495703287802c75b90894c65))
* **site:** every screenshot retaken from one seed run on the weighing template's new figures ([708ebba](https://github.com/CalibraFacil/calibrafacil/commit/708ebba3e5415d2a30cfb2ff42bf86f4e49ad599))
* **site:** the README describes the new landing ([2038784](https://github.com/CalibraFacil/calibrafacil/commit/2038784da5a235ba0be66703fd95c5b0fa839406))
* **skills:** the domain guide no longer lists the per-method accredited-scope column ([61789b9](https://github.com/CalibraFacil/calibrafacil/commit/61789b9f10bc04bd4cae1675efe803b701c2b9a1))
* the decision rule, the Monte Carlo validation and the dominant contribution shown, and the engine screenshots retaken ([6d4280a](https://github.com/CalibraFacil/calibrafacil/commit/6d4280a1c8320a435a71de34381ab64db75022a6))
* the degrees-of-freedom rule, the dominant contribution and the certificate's statement of them ([5040b2a](https://github.com/CalibraFacil/calibrafacil/commit/5040b2a23689681b32d99ad88b3df5419a9f789b))
* the engine pages' screenshots retaken on the merged screens ([c841481](https://github.com/CalibraFacil/calibrafacil/commit/c84148136bf0b98db0a4f572d77188cb0fbcbeb0))
* the engine screenshots retaken with the nominal load point and the checked certificate ([baba117](https://github.com/CalibraFacil/calibrafacil/commit/baba117e591b0953c753eaecb220cc616b87f69b))
* the engine's version, contract and case count follow the pinned engine, computed from its dossier ([fa215ea](https://github.com/CalibraFacil/calibrafacil/commit/fa215ea8d56557676e132b9487d8328842612abb))
* the laboratory pages for the 1.0 engine, with screenshots ([2290ae6](https://github.com/CalibraFacil/calibrafacil/commit/2290ae6b469382fbaff18ffffcf2f83f791d2d65))
* the validation pages and the landing page say what the 1.0.0 dossier supports ([f3886ba](https://github.com/CalibraFacil/calibrafacil/commit/f3886baefb4e788079f45c3991b028424fec8e46))
* the worksheet's calculation details and the model editor name variables by their labels ([d16a7bb](https://github.com/CalibraFacil/calibrafacil/commit/d16a7bb73cd3deaecc111b28990ab08ca5fcfc8f))
* **validation:** the 1.4.0 dossier cites the engine's source by the digest of its files, not by a commit's hash ([eefa4b9](https://github.com/CalibraFacil/calibrafacil/commit/eefa4b97f79e813c4f4504ece46c7da5b701b2fa))
* **validation:** the dossier of engine 1.1.0 ([7c32e0d](https://github.com/CalibraFacil/calibrafacil/commit/7c32e0dd006d34eac264b57672c9f750bc036fc6))
* **validation:** the dossier of engine 1.2.0 ([1a63b60](https://github.com/CalibraFacil/calibrafacil/commit/1a63b60721297059b2e5991afa20063ceb8785ea))
* **validation:** the dossier of engine 1.3.0 ([4b8807a](https://github.com/CalibraFacil/calibrafacil/commit/4b8807a27cbee1f89b41528534153cc1ab79a203))
* **validation:** the exact chain's mutation test, its gaps closed and its equivalent mutants, with how to run it again ([81b0fc1](https://github.com/CalibraFacil/calibrafacil/commit/81b0fc18d5bda22928e9c9e505f62c038929c608))
* **validation:** the validation dossier of math engine 1.4.0 ([89e1660](https://github.com/CalibraFacil/calibrafacil/commit/89e1660dbe46feaa54d01bf9fa5b378d6b0983a5))


### Code refactoring

* **db:** the stored method JSON is typed by the schemas that validate it ([56c8bc2](https://github.com/CalibraFacil/calibrafacil/commit/56c8bc21165fe01ff39e3b76c4d5f95c3a2f54e0))
* **method-definition:** linked models are evaluated together, each at its own coverage ([2705bb6](https://github.com/CalibraFacil/calibrafacil/commit/2705bb6422bcbebcc74bbc04caec9d70fb6f5281))
* **methods:** whether a method version is inside the accredited scope is stated from the scope lines when the validation record is generated; the per-method column is gone ([625cd2f](https://github.com/CalibraFacil/calibrafacil/commit/625cd2fe8305fffb53474f5e24421bff3492bcc4))


### Tests

* **worker:** an issued certificate re-renders under the current rules, with no legacy wording kept ([0a6cb7d](https://github.com/CalibraFacil/calibrafacil/commit/0a6cb7d13175b788f659bbeffced75b4064c0413))


### Miscellaneous

* **math-engine:** engine 1.3.0, contract 1.3, the module rebuilt and pinned ([ae06ccc](https://github.com/CalibraFacil/calibrafacil/commit/ae06ccc48b1076aad5a3ae442aa32c573aa20e72))
* **math-engine:** engine 1.4.0, contract 1.4, the module rebuilt and pinned ([01ad495](https://github.com/CalibraFacil/calibrafacil/commit/01ad4955c0e37705ca3dbfaf755b18e36cc5e3b9))

## [1.0.0](https://github.com/CalibraFacil/calibrafacil/compare/v0.5.1...v1.0.0) (2026-12-17)


### ⚠ BREAKING CHANGES

* **db:** a transaction pooler in front of Postgres must keep prepared statements (PgBouncer 1.21 or newer with max_prepared_statements, Neon's pooled endpoint, Supavisor). Behind one that cannot, set DATABASE_PREPARED_STATEMENTS=false.

### Features

* **api:** authorizations per country and model approvals per asset ([8e23880](https://github.com/CalibraFacil/calibrafacil/commit/8e23880cd782e65257a7d85a7e9faeb7e9faa2cc))
* **api:** choose the signing profile, validate uploads per profile, show how a certificate was signed ([50fd628](https://github.com/CalibraFacil/calibrafacil/commit/50fd62819037a5d0cb6a0833042e8594a04f598f))
* **api:** customers carry a country and identifiers ([3ca1948](https://github.com/CalibraFacil/calibrafacil/commit/3ca1948f001867d610ca23d6eab50ca9f62b6f29))
* **api:** init deletes the stored signature images ([e566e6a](https://github.com/CalibraFacil/calibrafacil/commit/e566e6a2bd015e47acf9971cb12631d0dc9f190a))
* **api:** manage the lab's accreditations and their marks ([00c7434](https://github.com/CalibraFacil/calibrafacil/commit/00c74345939ef314747149c41149134cdcb465ad))
* **api:** party identifier service and postal address dual write ([a426d39](https://github.com/CalibraFacil/calibrafacil/commit/a426d39c8b4efd44d174e626689f64683420c975))
* **api:** portal pages read the customer through the session's access ([cbed0dc](https://github.com/CalibraFacil/calibrafacil/commit/cbed0dc20708b52f9de8f0b73c391d75560039ef))
* **api:** portal routes run on the person's customer access; invitations are accepted into one ([6627514](https://github.com/CalibraFacil/calibrafacil/commit/66275147261f631049dee4a1bf8bcfeeab5496af))
* **api:** portal-identity:report shows what the portal identity migration will move ([1dd8488](https://github.com/CalibraFacil/calibrafacil/commit/1dd84889b3dcfde16f0376b37695281d76360f0a))
* **api:** read and write the lab's country, identifiers and postal address ([15c30e6](https://github.com/CalibraFacil/calibrafacil/commit/15c30e66db54e35e6979aabcb23f0ba0159a88f1))
* **api:** retention settings, legal holds, data-subject requests, customer contacts and the DPA documents ([b7496c3](https://github.com/CalibraFacil/calibrafacil/commit/b7496c3a1f595a96fe784a61d2afa2772ef94d77))
* **api:** send the customer's country and identifiers to the desktop mirror ([c98e0f7](https://github.com/CalibraFacil/calibrafacil/commit/c98e0f7d6ef000dec6f26d8065393b517de4af81))
* **api:** staff invite customers onto portal access; customers no longer get an organization ([100b14d](https://github.com/CalibraFacil/calibrafacil/commit/100b14dd1cbbb22ab039b60375a265e17d84d8c6))
* **api:** the lab profile step and the claim flow read the lab's country ([922d8f7](https://github.com/CalibraFacil/calibrafacil/commit/922d8f7bb60a2c47f2a5e7a703115841e51d1f6a))
* **api:** the marks domain — lots, hand-out, the job's marks, the report to the authority and notices ([b048f0f](https://github.com/CalibraFacil/calibrafacil/commit/b048f0f3a1048acfa811b9da774ca7b13782697b))
* **api:** units carry a country, postal keys and their own identifiers ([1461462](https://github.com/CalibraFacil/calibrafacil/commit/14614620ef4a757122c78833bf7c58ce039e0bf0))
* **assets:** the instrument record on the shared frame, with its catalog model, the model approval and comments ([3b47629](https://github.com/CalibraFacil/calibrafacil/commit/3b4762929a431decfaa3f2a5d163e5e27968cc2e))
* **auth:** a mark resource; only owners and admins receive, hand out, export and mark a report as lançada ([4fd3a8c](https://github.com/CalibraFacil/calibrafacil/commit/4fd3a8ca8153e9a4654fc30965265596da628b1d))
* **auth:** expose the lab's country and provision a lab with one ([5c26f2b](https://github.com/CalibraFacil/calibrafacil/commit/5c26f2bf321f43f4cd5656e774c6947b2d8abe44))
* **auth:** organization hooks guard and record every membership change ([8e90f66](https://github.com/CalibraFacil/calibrafacil/commit/8e90f66145caeed707335e54e484fa5b29161fdb))
* **auth:** the portal signs people in on portal_user, with a secret of its own ([5d0b76d](https://github.com/CalibraFacil/calibrafacil/commit/5d0b76deabb83d0659d15988bad2146154146b28))
* **certificate-data:** optional country, postal address and identifiers in the frozen certificate input ([54ed712](https://github.com/CalibraFacil/calibrafacil/commit/54ed712d8028d9a9b6e272330d08ef6af788b20d))
* **certificates:** German and French-of-France certificates, alone or with English (layout 1.5.0) ([42bb9b9](https://github.com/CalibraFacil/calibrafacil/commit/42bb9b9c172aead6036c9395f1fbcb3d196e4b60))
* **certificates:** layout 1.4.0 prints each accreditation's mark and legend on the lab's paper ([b7bab7b](https://github.com/CalibraFacil/calibrafacil/commit/b7bab7b2716a39ce2a48ee1f0d8025bd5fcf09d7))
* **certificates:** the frozen input records the signing profile, and the worker signs with it ([9cb00c1](https://github.com/CalibraFacil/calibrafacil/commit/9cb00c1c520fce66dc27c856d1082a141fb63f6a))
* **config:** PORTAL_AUTH_SECRET is declared; PORTAL_SERVICE_USER_ID is marked legacy ([1505757](https://github.com/CalibraFacil/calibrafacil/commit/1505757a4090e53626951a115c0d20bff32d13e6))
* **contracts:** accreditation list endpoints, mark upload and paper size ([4a2ea1d](https://github.com/CalibraFacil/calibrafacil/commit/4a2ea1d38c1de104c3c170c5296acbdb920bfee0))
* **contracts:** country, identifiers and postal address on the profile, units and customers ([5b0346b](https://github.com/CalibraFacil/calibrafacil/commit/5b0346bba2ae8b57d33f1f0796c994b5e47b977f))
* **contracts:** the marks endpoint group; the job's marks are read and written offline, the rest is online-only ([54da92e](https://github.com/CalibraFacil/calibrafacil/commit/54da92e16073b062f6f35f70765a58747a44a1c5))
* **db:** a session records the laboratory whose identity provider started it ([b20942e](https://github.com/CalibraFacil/calibrafacil/commit/b20942efe0c7b6c61e755804ecaf798d9b8b534b))
* **db:** accounting contact links, the connected company and the provider's tax (0178) ([7a1488b](https://github.com/CalibraFacil/calibrafacil/commit/7a1488b64867544ea6b8116b992d1aebf6c622fb))
* **db:** authorizations record validity, capabilities and seals; asset_model_approval ([85a0adc](https://github.com/CalibraFacil/calibrafacil/commit/85a0adcdf1e2cca0be5500dc609f0f594beaeeae))
* **db:** clearance columns on the e-invoice tables, the sealed CSD per connection and the payment complement subject ([d601592](https://github.com/CalibraFacil/calibrafacil/commit/d6015921caa704ad0bf4ef8d26c5728007225e50))
* **db:** country, postal address and party identifiers on labs, units, customers and suppliers ([ab96708](https://github.com/CalibraFacil/calibrafacil/commit/ab96708dce95ab5ef9681d8329e73dbd2310c886))
* **db:** credit notes against issued billing documents, with lines, tax lines and a guarded status (0175) ([7aa391b](https://github.com/CalibraFacil/calibrafacil/commit/7aa391bdf1d88311556ac3dd3cab2b48295f44dd))
* **db:** data migration that infers the lab's country and backfills identifiers ([a42d585](https://github.com/CalibraFacil/calibrafacil/commit/a42d5854601ec9f2c742cb6bc02e27c37fe5e1b4))
* **db:** laboratory_accreditation, one row per accreditation, and the lab's paper size ([3dfef33](https://github.com/CalibraFacil/calibrafacil/commit/3dfef33839bc9465a7efbcf9da8e4b9f3ab5a95e))
* **db:** marks, lots, entries, reports and notices, with guards, row-level security and the legacy backfill (0176) ([5ac25e5](https://github.com/CalibraFacil/calibrafacil/commit/5ac25e5b2b0ba60f863c5123f2c4c7a499d96851))
* **db:** portal audit packs and requests no longer need a customer organization ([d2cf9f9](https://github.com/CalibraFacil/calibrafacil/commit/d2cf9f9104325a5e1f82dcfd0baf203f4993d34d))
* **db:** retention per record class, legal holds, data-subject requests, customer contacts and marketing consent (0174) ([44ac357](https://github.com/CalibraFacil/calibrafacil/commit/44ac3577bf28205f342b4afa5444b6cebe696f38))
* **db:** seed:scale fills a lab to realistic size for performance work ([e1c953d](https://github.com/CalibraFacil/calibrafacil/commit/e1c953d09ae55c379ce4f0c129501b0b42459ee8))
* **db:** tax lines, tax registrations, exemption certificates and party snapshots on billing documents (0170) ([82f7df9](https://github.com/CalibraFacil/calibrafacil/commit/82f7df9535993b6b90291c75cbe3a29ead4326ff))
* **db:** the lab's signing profile and TSA, and the profile each stored certificate was validated for (0172) ([9d09c84](https://github.com/CalibraFacil/calibrafacil/commit/9d09c84182acf63e361cea6dd22db97029587dde))
* **db:** the legal invoice on each transmission and the three national issuers (0179) ([08d3e45](https://github.com/CalibraFacil/calibrafacil/commit/08d3e4530d794ef21f8b463afe5243c50e5c806c))
* **db:** the portal gets its own identity tables, filled from the customer organizations ([a2c8bff](https://github.com/CalibraFacil/calibrafacil/commit/a2c8bffefe31e362398675f6ae86ca40c72c1848))
* **deploy:** ./demo.sh brings up the whole stack with the demo laboratories ([e291a38](https://github.com/CalibraFacil/calibrafacil/commit/e291a3852217cef0133ae405e05d299904a3a73e))
* **desktop:** record marks offline on an assigned job ([f7e5a54](https://github.com/CalibraFacil/calibrafacil/commit/f7e5a54415b496fab6041de814392663bfdc03aa))
* **documents:** print identifiers under their scheme's label on certificates and service-order documents ([bfa388a](https://github.com/CalibraFacil/calibrafacil/commit/bfa388ada14ef178970e3671d7f0d76c8c7abc80))
* **documents:** the billing and credit-note PDFs print the KSeF number and QR, or the CFDI's fiscal data, seals and QR ([0dbf221](https://github.com/CalibraFacil/calibrafacil/commit/0dbf22149b9080dfad7bd1eef65f11039672e102))
* **documents:** the DPA, sub-processor list, privacy notice template and data export in all ten languages ([d172351](https://github.com/CalibraFacil/calibrafacil/commit/d17235118bac237c6917a8aace4eb0b4fae14d83))
* **documents:** the quote, the receipts, the service-order tag and the calibration label print in eleven languages ([d8d2a2d](https://github.com/CalibraFacil/calibrafacil/commit/d8d2a2d104bdf81737e5063ad63596638d660412))
* **einvoice-delivery:** Fatture in Cloud, Moloni and Holded issue the legal invoice and report it back ([c8660b2](https://github.com/CalibraFacil/calibrafacil/commit/c8660b26a65fd2f068a379a3f17f691f7d1c3d7e))
* **einvoice-delivery:** KSeF 2.0 and CFDI 4.0 through SW Sapien, with the FA(3) and CFDI writers checked against the official schemas ([04f7998](https://github.com/CalibraFacil/calibrafacil/commit/04f7998637e9ab1f71ed69052eab7104cf68f902))
* **einvoice-delivery:** Peppol, French approved-platform, Lexware and DATEV adapters, and their tables ([ab1d7e9](https://github.com/CalibraFacil/calibrafacil/commit/ab1d7e919e7a1b0b37abc40c7c7fd6196e7cfead))
* **einvoice-delivery:** QuickBooks Online and Xero adapters over OAuth 2.0 ([755e8eb](https://github.com/CalibraFacil/calibrafacil/commit/755e8eb4cc22ad29e5d066015e7f765409ea84a8))
* **einvoice:** EN 16931 e-invoices as UBL, CII and Factur-X, validated against the official rules ([f3bd8e7](https://github.com/CalibraFacil/calibrafacil/commit/f3bd8e71086acea7229b5334dee6b52668cd5bdf))
* **finance:** billing documents of German and Austrian labs print in German ([bdefa87](https://github.com/CalibraFacil/calibrafacil/commit/bdefa87e2dd35b10357d0cc3e8f52653e96c5ec0))
* **finance:** connect QuickBooks Online and Xero per unit and post issued documents to them ([de7b82e](https://github.com/CalibraFacil/calibrafacil/commit/de7b82e381819e0e519e99f6333a9ae525542dc9))
* **finance:** credit notes from an issued billing document, with their PDF and EN 16931 file ([26b5f81](https://github.com/CalibraFacil/calibrafacil/commit/26b5f81cccde513de11069f1bcd4c44552296500))
* **finance:** download an issued billing document as an EN 16931 e-invoice ([5e8a9a0](https://github.com/CalibraFacil/calibrafacil/commit/5e8a9a050477fab595523011cb757878df22be2b))
* **finance:** hand issued invoices and credit notes to Fatture in Cloud, Moloni or Holded for the legal invoice ([b3fd6ea](https://github.com/CalibraFacil/calibrafacil/commit/b3fd6ea27d9864fb0dfc3e3a57f04135d1283b2a))
* **finance:** read the CNPJ and CPF for NFS-e and ERPs through identifiers ([753d0f4](https://github.com/CalibraFacil/calibrafacil/commit/753d0f439e368694f0d5a2ef573d0decf9313db8))
* **finance:** send issued invoices and credit notes over Peppol, to a French platform or to Lexware Office, and export DATEV ([163533b](https://github.com/CalibraFacil/calibrafacil/commit/163533b2e4d14a5ef01c527503f698e347fe0022))
* **finance:** send to KSeF and stamp CFDI from a document, cancel a CFDI, and issue the payment complement ([ef103ba](https://github.com/CalibraFacil/calibrafacil/commit/ef103ba9887125bb03c7d91009b199eb315d4528))
* **finance:** tax lines, identifier snapshots and legal mentions on billing documents, with a PDF ([587a8c1](https://github.com/CalibraFacil/calibrafacil/commit/587a8c18c83b70d9fea5c852a57a9d75717c1164))
* **i18n:** credit notes in the ten UI languages ([74942dd](https://github.com/CalibraFacil/calibrafacil/commit/74942ddfe2d8643962d648981bff7bc62aa5c3e3))
* **i18n:** en, fr-CA and es for the country-aware lab, unit, customer and onboarding screens ([736d20a](https://github.com/CalibraFacil/calibrafacil/commit/736d20a6242b28e2c8f90176529a8b4a0caad221))
* **i18n:** en, fr-CA and es for the part B records ([ee797f8](https://github.com/CalibraFacil/calibrafacil/commit/ee797f8ed15939a6ec8c655b18ec4c9ab94de613))
* **i18n:** German and French-of-France for accreditations, legal metrology and taxes ([53de13a](https://github.com/CalibraFacil/calibrafacil/commit/53de13aa01f5096fcaf7eefe83826b8124ee893f))
* **i18n:** German and the French of France in the lab app and the portal ([01e54ce](https://github.com/CalibraFacil/calibrafacil/commit/01e54ce345daecf72e06efc6a58114a6816d6728))
* **i18n:** Italian, Dutch, Polish and European Portuguese in the lab app and the portal ([7c887a4](https://github.com/CalibraFacil/calibrafacil/commit/7c887a4bd5ea10a388facf98d80eab414661872a))
* **i18n:** legal metrology per country in en, fr-CA and es ([8126ec9](https://github.com/CalibraFacil/calibrafacil/commit/8126ec9dfdf37f911b09eef0db70c0677585ab94))
* **i18n:** part B strings re-extracted over the batch catalogs ([c9b1bfb](https://github.com/CalibraFacil/calibrafacil/commit/c9b1bfbc7d3fb43c477e880a551157f65961db7b))
* **i18n:** privacy, retention, data-subject requests and contacts in all ten UI languages ([40463de](https://github.com/CalibraFacil/calibrafacil/commit/40463def75beb0bf0f884d6d8925f7492d4c51fc))
* **i18n:** signing profiles in en, fr-CA, es, de and fr-FR ([9d06939](https://github.com/CalibraFacil/calibrafacil/commit/9d069397b2632f9025d8701dd3bb62d0a1641ad3))
* **i18n:** signing profiles in Italian, Dutch, Polish and European Portuguese ([342363d](https://github.com/CalibraFacil/calibrafacil/commit/342363dd800b817ade90cbd3fe89039ad71f4d64))
* **i18n:** the e-invoice delivery strings in the ten UI languages ([17df8d3](https://github.com/CalibraFacil/calibrafacil/commit/17df8d33fad9d2565e7b1b79861ca1135a989835))
* **i18n:** the EN 16931 e-invoice in Italian, Dutch, Polish and European Portuguese ([5ea3da0](https://github.com/CalibraFacil/calibrafacil/commit/5ea3da074920afbb626d7f80d6e2b03679686b13))
* **i18n:** the KSeF and CFDI strings in the ten UI languages ([f325706](https://github.com/CalibraFacil/calibrafacil/commit/f325706cb11bf63ac56bf6221ec9111ac309a1da))
* **i18n:** the legal invoice strings in the ten UI languages ([6ba33b5](https://github.com/CalibraFacil/calibrafacil/commit/6ba33b50ad74e8652a8324c8a4bf2a0692f3c80c))
* **i18n:** the marks screens in the ten UI languages ([ea76de4](https://github.com/CalibraFacil/calibrafacil/commit/ea76de4d01899c8117f0f4d490313039d7b720a9))
* **i18n:** the QuickBooks Online and Xero strings in all ten languages ([20a7ef4](https://github.com/CalibraFacil/calibrafacil/commit/20a7ef4de1879f5dc2773ba2388e83ccb0f9171c))
* **instrument-catalog:** read the sealing plan from model-approval acts ([74c5146](https://github.com/CalibraFacil/calibrafacil/commit/74c51464392a9a075105d0cca64c028720239a1c))
* **integrations:** the activity log stores event keys and typed failures ([be38643](https://github.com/CalibraFacil/calibrafacil/commit/be3864374c121382611867f653b60114c4943d29))
* **jobs-core:** freeze the parties' identifiers at approval and print them per the lab's country ([75dfea9](https://github.com/CalibraFacil/calibrafacil/commit/75dfea9257c0d025bb4076fe39c250893108f14c))
* **jobs-core:** quotes, receipts, tags and labels print in the customer's or the laboratory's language ([a93861d](https://github.com/CalibraFacil/calibrafacil/commit/a93861df3e66dc7bfb6a11fd47a380169d85c336))
* **jobs-core:** the out-of-tolerance notice names the lab's identifiers outside Brazil ([20b8c7d](https://github.com/CalibraFacil/calibrafacil/commit/20b8c7daa3e73d489200500e6ca2e186cf0665ce))
* **labels:** thermal labels print the accreditation line when the body allows it ([93cbca2](https://github.com/CalibraFacil/calibrafacil/commit/93cbca24f1353735511d7ee1deded66fe9464bc5))
* **local-db:** mirror the customer's country and identifiers and search them offline ([b65b2b4](https://github.com/CalibraFacil/calibrafacil/commit/b65b2b4b16254b644c202b8647b7c8c7b7ac7803))
* **notifications:** deliver notifications from the background queue and tell the lab about quote decisions ([c823746](https://github.com/CalibraFacil/calibrafacil/commit/c823746736347c0a2548adf523a29d2303382fa0))
* **notifications:** portal notifications go to the people with access, under the laboratory ([d18f3f5](https://github.com/CalibraFacil/calibrafacil/commit/d18f3f5b7b7cc4afba9a86aad393c67ea90204c4))
* **portal:** the portal switches between customer accesses; invitations and sign-in on the new endpoints ([6bce71d](https://github.com/CalibraFacil/calibrafacil/commit/6bce71d5f19c02695ce675ac3422fffb313b9281))
* **quality:** an out-of-tolerance NC returns its standard as data ([4a01b72](https://github.com/CalibraFacil/calibrafacil/commit/4a01b7266734b6eac8f2fba8b8ad862ebc2e8f1c))
* **quality:** the CAPA record on the shared frame, with comments ([2090c5d](https://github.com/CalibraFacil/calibrafacil/commit/2090c5d9a7877324b7873b3ed35a80521c76a5bb))
* **quality:** the NC record on the shared frame: a short title from its standard, the chain as relation rows, comments ([f7f688c](https://github.com/CalibraFacil/calibrafacil/commit/f7f688ce4170b797f62c88c98760e33255c7dcaa))
* **records:** part B links by public id: the OS's calibrations, the standard's usage and the NC's standard carry theirs ([57b05ff](https://github.com/CalibraFacil/calibrafacil/commit/57b05ff1a93ac0c7dc8afa9419481900e9b47b6b))
* **requests:** the request record says its channel; requests, visits and proficiency tests build timeline events directly ([a8d3aa6](https://github.com/CalibraFacil/calibrafacil/commit/a8d3aa6c1c7800054e343ef260853f3e8190c110))
* **schemas:** mark, report and notice machines; inputs for lots, hand-out, entries and closing ([be5b9ec](https://github.com/CalibraFacil/calibrafacil/commit/be5b9ec8279a3dba49b142a7be12f6e8c7c7f7bc))
* **seed:** one demo seed that tells the story of two laboratories ([8d26c93](https://github.com/CalibraFacil/calibrafacil/commit/8d26c93eb7ecb4a2fcd79c8b9231278ac53ea52b))
* **service-orders:** the OS record on the shared frame, with its calibrations, its health and the model approval ([56f20e7](https://github.com/CalibraFacil/calibrafacil/commit/56f20e7955a8713e40cd11f3ebd4236105dd9708))
* **service-orders:** the OS returns its calibrations and the instrument's model approval ([5436d68](https://github.com/CalibraFacil/calibrafacil/commit/5436d6854d8962e4df5293f770073a2432aa820d))
* **settings:** accreditations list, mark uploads and paper size ([c0256f9](https://github.com/CalibraFacil/calibrafacil/commit/c0256f9eaf46e4fde05a6526e6e3617f996ae442))
* **settings:** the integrations activity reads in the screen's language ([c3169f5](https://github.com/CalibraFacil/calibrafacil/commit/c3169f5ef3fc321dbf4079e3808f6ebd8e78415e))
* **shared:** accreditation body registry with number formats, mark rules and paper size ([6eb9d7b](https://github.com/CalibraFacil/calibrafacil/commit/6eb9d7bab0a26bf722c47530ae6c43f9373c51ae))
* **shared:** country registry with identifier schemes, address formats and module gates ([5e15fa2](https://github.com/CalibraFacil/calibrafacil/commit/5e15fa275af1421779a0141860f1dc836eb5e9ed))
* **shared:** document languages, their number formats and the rule that picks one for a customer ([99b2ca9](https://github.com/CalibraFacil/calibrafacil/commit/99b2ca947c2c13a6c498e2728b900d0de45ed092))
* **shared:** legal-metrology rules per country: authorization kinds, interval rules with sources, model-approval kinds ([9a200bb](https://github.com/CalibraFacil/calibrafacil/commit/9a200bb2eef640374a3034b8f2eee1d5830ee2e6))
* **shared:** mark types per authorisation, number schemes with check digits, supply per mark kind and report due dates ([4803981](https://github.com/CalibraFacil/calibrafacil/commit/48039819e90f4cef2d8bf32c4ad1a63e46bf4977))
* **shared:** signing profiles per country, with defaults, allowed profiles and sources ([140f4a4](https://github.com/CalibraFacil/calibrafacil/commit/140f4a487fbd867a13295b352b829d6047d79ebd))
* **shared:** tax rules, rates and exact totals for billing documents per country ([529a1be](https://github.com/CalibraFacil/calibrafacil/commit/529a1be778be1fb24c1ff46e2f5d88c44784d3d5))
* **signing:** EU trusted list, PAdES B-T and B-LT, subject identifiers and validation per profile ([fe9d4c6](https://github.com/CalibraFacil/calibrafacil/commit/fe9d4c671d02ccb2cdefa09ca2925a3f15981761))
* **signing:** every EU/EEA trusted list ships, and UK labs are checked against the UK list ([4d48860](https://github.com/CalibraFacil/calibrafacil/commit/4d4886049b57817aafdc2c4ea7ff865339b326aa))
* **standards:** the calibrations using a standard, and how many certificates it signed ([80cf6e8](https://github.com/CalibraFacil/calibrafacil/commit/80cf6e8430c7e8629a009f91857838f2a1f58142))
* **standards:** the standard record on the shared frame, with the calibrations using it and its health ([fe4051e](https://github.com/CalibraFacil/calibrafacil/commit/fe4051eba5f8cbb329124e0a428b70f3f66be4c0))
* **ui:** a table column or cell declares what its empty value means ([b429b4f](https://github.com/CalibraFacil/calibrafacil/commit/b429b4f00acc01ded300b8a8dc938f0299ba190f))
* **web:** a record history with comments and export, and a health line on the next-action card ([088eb81](https://github.com/CalibraFacil/calibrafacil/commit/088eb816b65797db74107eefe9d704ddad438f16))
* **web:** ask an administrator to confirm a country the migration inferred ([b58e979](https://github.com/CalibraFacil/calibrafacil/commit/b58e979b7fa8f6254ce6632bf0fa96f8277a72ba))
* **web:** connect e-invoice channels per unit and send a document from its page ([af74db3](https://github.com/CalibraFacil/calibrafacil/commit/af74db304864e250adcf5c7ab956861ffed163ad))
* **web:** connect KSeF and a CFDI PAC per unit, and stamp, verify, download and cancel from the record page ([b7aa508](https://github.com/CalibraFacil/calibrafacil/commit/b7aa508597fed626de1b240223b1a9e27b511cbf))
* **web:** country select, address fields and identifiers list from the country registry ([4934baa](https://github.com/CalibraFacil/calibrafacil/commit/4934baa616e0b8d7506081cf08233e52bb60b1a9))
* **web:** credit notes — issue from a billing document, a list and a record page ([559a031](https://github.com/CalibraFacil/calibrafacil/commit/559a031114ed18c672ac6a640ed3af1e1cc133e2))
* **web:** hide Brazil-only modules outside Brazil and add Settings → Modules ([76aac9a](https://github.com/CalibraFacil/calibrafacil/commit/76aac9ac5d296fb5f9971ab5633ae06bd2c25250))
* **web:** laboratory identity and address follow the laboratory's country ([9e21823](https://github.com/CalibraFacil/calibrafacil/commit/9e2182369397b0373bd6cb2ca6981dc276ccf24c))
* **web:** legal metrology per country: authorizations, rule suggestions, model approvals, repair reminders ([0987329](https://github.com/CalibraFacil/calibrafacil/commit/098732982821c29001e45ad3e6e49ce16588ae8b))
* **web:** marcas de reparo e de selagem — pendências, cartelas, receber, prestação de contas, and the job section ([3da4bdf](https://github.com/CalibraFacil/calibrafacil/commit/3da4bdff561065dd6b53cbaa2f6d61b218804eb1))
* **web:** notification preferences for quote decisions and issued certificates ([5be037e](https://github.com/CalibraFacil/calibrafacil/commit/5be037e13e9d52889bab4f4e02ae47b77926ec37))
* **web:** onboarding asks where the laboratory is first ([60478cd](https://github.com/CalibraFacil/calibrafacil/commit/60478cdf3e2351c171229dd8321b8e19d6893a62))
* **web:** privacy, retention and data-subject request settings; customer contacts with marketing consent; portal privacy page ([f99a1f5](https://github.com/CalibraFacil/calibrafacil/commit/f99a1f57a3b8ea684ccf33c720cc4abca3323dc2))
* **web:** QuickBooks Online and Xero in Settings → Integrações and on the billing record ([e27969f](https://github.com/CalibraFacil/calibrafacil/commit/e27969f02eb31ad79b12f3aebcee0db347d9db3d))
* **web:** signing profile in settings, the ESIGN intent at approval, and how a certificate was signed on verification ([1ac9d56](https://github.com/CalibraFacil/calibrafacil/commit/1ac9d56e721e4f717616379a68f2948d15fb1236))
* **web:** tax lines on billing documents, customer tax treatment and exemption certificates, tax settings ([2b5de1e](https://github.com/CalibraFacil/calibrafacil/commit/2b5de1e9b5e049567a922e1bb47ea29c07b2f46b))
* **web:** the activation checklist speaks to the laboratory's country ([77d0c5d](https://github.com/CalibraFacil/calibrafacil/commit/77d0c5dd1de32e5417831c2329b1ad6c58d66f1f))
* **web:** the customer form starts from the customer's country ([8a32ccc](https://github.com/CalibraFacil/calibrafacil/commit/8a32ccc8723786ab008b05eb6e6d9e8aeaad4d1e))
* **web:** the customer list shows portal access from the access rows ([f1911b3](https://github.com/CalibraFacil/calibrafacil/commit/f1911b383f3f809dce4f7161618a2602b731ad0b))
* **web:** the Inmetro instrument catalog follows the Inmetro module ([688c085](https://github.com/CalibraFacil/calibrafacil/commit/688c0853f4cc7e61d2a9d7dd49800527198e1657))
* **web:** the Inmetro regulation catalog only shows where the module is on ([a8a067a](https://github.com/CalibraFacil/calibrafacil/commit/a8a067a52f863f3a6ce37be4786137bb8e6636f7))
* **web:** the laboratory's country is read-only once it has issued documents ([c542ecd](https://github.com/CalibraFacil/calibrafacil/commit/c542ecd47ba0e7df9e90b8875a0939c9493da773))
* **web:** the legal invoice on the billing record and the issuer settings per unit ([1dff8d1](https://github.com/CalibraFacil/calibrafacil/commit/1dff8d17a612ae5070ea01204515487f162a06ef))
* **web:** units carry their own identifiers, address and country ([af6318d](https://github.com/CalibraFacil/calibrafacil/commit/af6318daf6a35199e23908cf83d2ef5bd8348285))


### Bug fixes

* **api:** a lab reads only its own accreditation marks ([d4ddbee](https://github.com/CalibraFacil/calibrafacil/commit/d4ddbeee4a0f7fb9722a8fb39eab1a4500b2deee))
* **api:** a suspended or deleted laboratory's portal refuses its customers ([f8fa6cc](https://github.com/CalibraFacil/calibrafacil/commit/f8fa6ccd94044d1d009e86d66c2e2fff29237458))
* **api:** init reads the owner URL through the database config reader ([0a5beea](https://github.com/CalibraFacil/calibrafacil/commit/0a5beea028ec87d2b1a0ac25292bf131171f6cc8))
* **api:** portal operations no longer delete memberships to repair them ([a39d3e5](https://github.com/CalibraFacil/calibrafacil/commit/a39d3e5748efb5d4c8a136068e6f6cac9543c415))
* **api:** server messages in pt-BR with their accents ([c66114b](https://github.com/CalibraFacil/calibrafacil/commit/c66114b0410dadc5755848f464bf4743683de6da))
* **api:** the accreditation mark image needs a lab session before its key is read ([09680bb](https://github.com/CalibraFacil/calibrafacil/commit/09680bbf0f3d9fe406697c87d301504999316d19))
* **api:** the claim flow and role changes go through Better Auth, not SQL ([77f446c](https://github.com/CalibraFacil/calibrafacil/commit/77f446c8d81bbbef00786af03555e2384b8aa434))
* **api:** the portal identity dry run applies the migrations still pending before it ([00d027e](https://github.com/CalibraFacil/calibrafacil/commit/00d027ece7a945d0cb6e949e0a6c4df17ce24824))
* **api:** the portal magic-link preview reads portal_user and its access ([d2bfcf2](https://github.com/CalibraFacil/calibrafacil/commit/d2bfcf23bb6265d9a25ba509e8046c79e7f8a713))
* **api:** the scope verdict reads the lab's primary accreditation again ([2538623](https://github.com/CalibraFacil/calibrafacil/commit/2538623d6d76213a775192e1517cfe0a437385cc))
* **api:** the signing profile state reads the server time-stamp setting even without bindings ([273388c](https://github.com/CalibraFacil/calibrafacil/commit/273388c3007d774eb0543ff50df7f90d418541ef))
* **assets:** prefill the legal regulation and keep model approval apart from it ([617cbca](https://github.com/CalibraFacil/calibrafacil/commit/617cbca61b9aefbe105fb61b1f024bba6313e99a))
* **audit:** server-written audit facts are typed and rendered in the reader's language ([4d4b88f](https://github.com/CalibraFacil/calibrafacil/commit/4d4b88f1476ef52e685ad93039d66f450eab7698))
* **auth:** a laboratory that uses its own sign-in provider keeps its slug ([e9f5e21](https://github.com/CalibraFacil/calibrafacil/commit/e9f5e213a8c14f009147a0fad8238ecd000bf8a5))
* **auth:** a laboratory's creation does not record its owner joining as lab activity ([d6f6b4e](https://github.com/CalibraFacil/calibrafacil/commit/d6f6b4e27af882415e37201fca158a1fdae263bb))
* **auth:** a session started through a laboratory's identity provider stays in that laboratory ([a1fb68b](https://github.com/CalibraFacil/calibrafacil/commit/a1fb68bda28aa0617a7ec9e827d18bb8e9a57d63))
* **auth:** creating a laboratory does not record its founder as a membership change ([317ef22](https://github.com/CalibraFacil/calibrafacil/commit/317ef22be4790c91096ae224d7222a22cb7bedd1))
* **certificates:** a failed render is stored as an error code and read in the reader's language ([9242102](https://github.com/CalibraFacil/calibrafacil/commit/9242102b48eca5019e7e3e789bd5b01d4cc48df5))
* **certificates:** keep each accreditation legend on one line and translate the body's size hint ([ad0016b](https://github.com/CalibraFacil/calibrafacil/commit/ad0016b408ca27369d2ba6e035c48977cd23cebe))
* **certificates:** one precision rule for nominal points and ν(eff) ([1cbddc5](https://github.com/CalibraFacil/calibrafacil/commit/1cbddc521dc58089e84cb9f849912ce1f05f098c))
* **cli:** the demo seed signs portal people in on portal_session ([10a2d30](https://github.com/CalibraFacil/calibrafacil/commit/10a2d300089c6353362506bdd0cdeaaf1dd9ca4b))
* **cli:** the demo seed signs portal people in on portal_user ([1c05ce1](https://github.com/CalibraFacil/calibrafacil/commit/1c05ce1237e474c2eb7de527c1b066d36d83ea14))
* **db:** 0159 keeps the instrument catalog read-only for the application role ([809ccb3](https://github.com/CalibraFacil/calibrafacil/commit/809ccb3da673a3b0289356ec6230f3ff073326d4))
* **db:** 0163 keeps the instrument catalog read-only after its blanket grant ([6c24dc4](https://github.com/CalibraFacil/calibrafacil/commit/6c24dc4b5d8b441185f9ce1100e03f51f412064b))
* **db:** 0164 adds the public ids as unique constraints, as a fresh install has them ([250f914](https://github.com/CalibraFacil/calibrafacil/commit/250f9147706e883330a509c0f794e1290ff10b4a))
* **db:** migration 0167 names its foreign keys as a fresh install does ([72d5495](https://github.com/CalibraFacil/calibrafacil/commit/72d549594055d7e5a59a5c1e228cbf3822f728ef))
* **db:** replaying an old migration drops the tenant isolation of tables dropped since ([b26771d](https://github.com/CalibraFacil/calibrafacil/commit/b26771dc228a5741e786dc407eca034303604953))
* **db:** the new list indexes sort DESC NULLS FIRST in the schema, as the migration and the queries do ([3be560e](https://github.com/CalibraFacil/calibrafacil/commit/3be560ea62ef81c25860e68ca24f26e7b82ca931))
* **db:** the scale seed skips invoices that already have receivables ([f6107db](https://github.com/CalibraFacil/calibrafacil/commit/f6107db997751da6761e18279e2e41ed47729200))
* **db:** the scale seed writes notification content keys ([f5181f8](https://github.com/CalibraFacil/calibrafacil/commit/f5181f8c3971c0e9379a6965d2c421e0bd3f40be))
* **deploy:** a local trial needs only port 80 ([f4cf649](https://github.com/CalibraFacil/calibrafacil/commit/f4cf6490b7d66d6baeae1ce822cb1e388b880d63))
* **deploy:** compose passes PORTAL_AUTH_SECRET through ([bdbb0eb](https://github.com/CalibraFacil/calibrafacil/commit/bdbb0eb3783a0b24dbe4f309f94f8ebb3d9f8797))
* **deploy:** quiet image pulls in demo.sh and say how long the build takes ([5dcbd07](https://github.com/CalibraFacil/calibrafacil/commit/5dcbd07f8d09fa2f5bc7ff0ac18accaab4f334c4))
* **deploy:** start Gotenberg's Chromium at boot and give a slow start time ([ce50ccd](https://github.com/CalibraFacil/calibrafacil/commit/ce50ccd011b6fd6d03e217ee8effe6261511d203))
* **deps:** resolve semver to patched releases for the range-parsing ReDoS ([4b20f6b](https://github.com/CalibraFacil/calibrafacil/commit/4b20f6b4b8c4ad8714c6bc1fd09d92215ffeec71))
* **deps:** vite 7.3.8 and 8.1.7 (GHSA-p4f5-76q4-ffq7) ([b3f1a5d](https://github.com/CalibraFacil/calibrafacil/commit/b3f1a5d661cb1665d24bd72e643427a3acba72d2))
* **dev:** schedule the cron jobs in-process in the development setup ([1f74f1c](https://github.com/CalibraFacil/calibrafacil/commit/1f74f1c86172a87d7523e868947a5971d9f1ca23))
* **einvoice:** the snapshot name is the registration name, a different legal name the trading name ([fad2012](https://github.com/CalibraFacil/calibrafacil/commit/fad2012a4b61b728822e09348d596e3a185bd8ec))
* **email-sender:** find the bare address without a backtracking regex; run its spec ([e10b55a](https://github.com/CalibraFacil/calibrafacil/commit/e10b55a2d8fabc74885a08b001554167c3dc5c51))
* **email-sender:** never send to an .invalid address ([c466dea](https://github.com/CalibraFacil/calibrafacil/commit/c466dea16fbf119d6e706e4560991058bd3dde52))
* **finance:** a billing document's buyer keeps its legal name in legalName and its trade name in tradeName ([f9012dc](https://github.com/CalibraFacil/calibrafacil/commit/f9012dc0c9b7036ef58bf5ad59f6e9b949b78c04))
* **finance:** a billing document's page reads the id the record resolver hands it ([bd404ea](https://github.com/CalibraFacil/calibrafacil/commit/bd404ea192995bbab18356789756e5c9a74feb8a))
* **finance:** a credit note keeps the invoice's tax wording but not its payment terms; the credit dialog offers only what applies ([5966396](https://github.com/CalibraFacil/calibrafacil/commit/5966396780b8a8f9f1ee5efb321891d6db9db5cf))
* **finance:** billing documents print on the lab's paper, A4 or Letter ([af0e52b](https://github.com/CalibraFacil/calibrafacil/commit/af0e52b905818d73df7cf4169c8c988a752c2914))
* **finance:** bind the accounting OAuth callback to a browser nonce, not the session id ([1171e1e](https://github.com/CalibraFacil/calibrafacil/commit/1171e1e7ad563bc6eee0ebd82dc8105e0e944e84))
* **finance:** bind the Conta Azul OAuth callback to a browser nonce, not the session id ([3524429](https://github.com/CalibraFacil/calibrafacil/commit/3524429d0981319937c45a318d729d1cc3e70ad7))
* **finance:** New charge lists calibrations and names an original's amendment (QA-035) ([eb7fa8a](https://github.com/CalibraFacil/calibrafacil/commit/eb7fa8a84cfc6c4272fd439df2a16ca7992fe3bd))
* **finance:** number a billing document once, when it is issued ([2e87b98](https://github.com/CalibraFacil/calibrafacil/commit/2e87b985fdea6e125a208462302880334000b558))
* **finance:** the credit-note dialog scrolls in a DialogPanel ([4c99a64](https://github.com/CalibraFacil/calibrafacil/commit/4c99a645050190ea32e8eb8b16a9171edc45eb29))
* **i18n:** a country name never follows a bare preposition ([dade3ce](https://github.com/CalibraFacil/calibrafacil/commit/dade3ce30e33c4a4df254bfc7e44d50be866828b))
* **i18n:** one message for the laboratory's unit, another for the unit of measure ([d05a02e](https://github.com/CalibraFacil/calibrafacil/commit/d05a02ea53f2d1365cd84d69645c2dfa58bb46ef))
* **i18n:** one word for the cloud, n° and "non réglé" across the fr-FR catalog ([c4d2710](https://github.com/CalibraFacil/calibrafacil/commit/c4d2710f8928c16bc8ac3489ada3d4d36eccdab8))
* **integrations:** metric labels are sentence case, margins are logical ([c730332](https://github.com/CalibraFacil/calibrafacil/commit/c730332e77c07659d9975696b5a81c4fc95b71cd))
* **integrations:** the worker sends ERPs the same customer address keys as the API ([ab88472](https://github.com/CalibraFacil/calibrafacil/commit/ab88472b2c6610196de1787c7d741bb28995bc49))
* **jobs-core:** a re-issued intake receipt is stored under its own version and leaves the first PDF as issued ([6056dda](https://github.com/CalibraFacil/calibrafacil/commit/6056dda33ac41b1d68b1a2694a73cbe6c8e887b3))
* **jobs:** no save state on a read-only bench (QA-058) ([b87bd8a](https://github.com/CalibraFacil/calibrafacil/commit/b87bd8add075186d8d9541d2b7f28a8a703f18ce))
* **jobs:** the timeline keeps the person's words; the server's facts travel typed (QA-042) ([7e8fbbf](https://github.com/CalibraFacil/calibrafacil/commit/7e8fbbf3cc0cccdb61d4ba2802c7207c779a1e87))
* **marks:** keep the authorization scope text apart from the instruments it covers ([b70f947](https://github.com/CalibraFacil/calibrafacil/commit/b70f9470d5f4547cd6da1948c2c7a4b95037ccf3))
* **marks:** marks follow the service order and say why an OS has none ([f7f6a52](https://github.com/CalibraFacil/calibrafacil/commit/f7f6a527d2bc234c4a9a918ed6f88254ef7ac5c8))
* **marks:** one range event per batch, seal check digit, honest forecast, notice and report ([54c8ae5](https://github.com/CalibraFacil/calibrafacil/commit/54c8ae5fd33f9f5c607634dcf37379a438a4f8ac))
* **marks:** the accountability report reads the instrument's Inmetro registration ([e452cce](https://github.com/CalibraFacil/calibrafacil/commit/e452cce16b7cc44b25db53e2205cc70c1320074c))
* **marks:** the marks screens use the shared section, badge and status pieces ([ad0bdc8](https://github.com/CalibraFacil/calibrafacil/commit/ad0bdc89b04c3b357e60d044903e0d7c9b4e3f17))
* **marks:** the photo notice plural has its exact-zero form; French colons take a narrow no-break space ([423483a](https://github.com/CalibraFacil/calibrafacil/commit/423483ac88d51f96c2f92ea61da4ead6f3173e1f))
* **nfse:** the IBGE code starts from the laboratory's city ([2f2cdce](https://github.com/CalibraFacil/calibrafacil/commit/2f2cdcef84554fa45bef06dcbd3495deb59a48e0))
* **nfse:** the issue checklist sends codes and values, the app writes the sentence (QA-042) ([48e6030](https://github.com/CalibraFacil/calibrafacil/commit/48e60305362348141f1fca333980fdddea5b86fd))
* **notifications:** signing-certificate alerts open the ICP certificates page ([00411f0](https://github.com/CalibraFacil/calibrafacil/commit/00411f04998b34dadd92e61872fb35bb5b4ac7f3))
* **notifications:** store a message key and values, render them in the reader's language (QA-042) ([a85b13a](https://github.com/CalibraFacil/calibrafacil/commit/a85b13a4f239d724d28b2a21ea8cc6fc0034bd00))
* **onboarding:** claiming a lab with a code completes it once ([caaa4cf](https://github.com/CalibraFacil/calibrafacil/commit/caaa4cff12dcdf0168f2b370932fd9794e83aa54))
* **onboarding:** the country step fits a phone screen ([e7d4edd](https://github.com/CalibraFacil/calibrafacil/commit/e7d4eddd039b39e5e1fdee0ffad87262424739ee))
* **portal,ui:** no 401 on an anonymous visit, no zero-size chart warning ([525d5ac](https://github.com/CalibraFacil/calibrafacil/commit/525d5acf1c3b67686e7fcb67fd418c889a0b892d))
* **portal:** an invite link names the invited customer ([f5832b3](https://github.com/CalibraFacil/calibrafacil/commit/f5832b364b51b12a344ed9ce7b89d9a5aca87ede))
* **portal:** an unsigned certificate's verification text names the real reason (QA-034) ([af2e5a7](https://github.com/CalibraFacil/calibrafacil/commit/af2e5a7064dc9c77f247a3cf13c4f9cf78141d5d))
* **portal:** certificates follow the selected customer, not every customer the person can reach ([2256990](https://github.com/CalibraFacil/calibrafacil/commit/2256990cd27b826e4fd30d0689e7147d05edf359))
* **portal:** empty table cells say what is missing in their column's words ([704c16b](https://github.com/CalibraFacil/calibrafacil/commit/704c16b3c7638fc63529c70897d06fc8c4fdc7eb))
* **portal:** name the model-approval field as the lab app does ([72e3232](https://github.com/CalibraFacil/calibrafacil/commit/72e3232f2ab8a0a39bca944f63a534bbd2f9c595))
* **portal:** one initials rule for people and companies ([397dadd](https://github.com/CalibraFacil/calibrafacil/commit/397dadd7c17d90451b7cff15b77f9fd9d2cbfcf2))
* **portal:** style record-timeline now that the portal renders it ([3fa5fdd](https://github.com/CalibraFacil/calibrafacil/commit/3fa5fdd8ff4ba8477afb735b3c6f2d801958beff))
* **portal:** the customer switcher shows no shortcut it does not handle ([66fdd25](https://github.com/CalibraFacil/calibrafacil/commit/66fdd25b6aa304eaca6399fd1626f209581e7658))
* **portal:** the invitation preview joins the customer inside the invitation's laboratory; the SO spec follows the quote-send status move ([99199e3](https://github.com/CalibraFacil/calibrafacil/commit/99199e305eb02286d408cfc7a41e5020e649b4a7))
* **portal:** the verification section is headed Signature when the certificate was released or signed without a PDF signature ([c2401c8](https://github.com/CalibraFacil/calibrafacil/commit/c2401c8a47564a9bb06345f8fb5d53e026aea3e8))
* **privacy:** choose the subject from a real list, lift a hold from its request ([fad6893](https://github.com/CalibraFacil/calibrafacil/commit/fad6893392aa4b6aff81efd9badde2170433a953))
* **privacy:** privacy, retention and consent follow the settings and dialog grammar ([929334a](https://github.com/CalibraFacil/calibrafacil/commit/929334aeaea8036d52f43359afb7ce512f2af69e))
* **review:** a link to an item not in the queue opens nothing in its place (QA-033) ([7f90f26](https://github.com/CalibraFacil/calibrafacil/commit/7f90f267809a5bd076bba1f9ee39657b62e7c569))
* **review:** show captured readings with their own digits (QA-005) ([e08226d](https://github.com/CalibraFacil/calibrafacil/commit/e08226d30cf50aef6fcf8c84e8be6d89e63faed6))
* **review:** the receipt says whether the certificate was signed (QA-006) ([5ee1344](https://github.com/CalibraFacil/calibrafacil/commit/5ee1344cc280684879ff65efb0e8bb4248ca0972))
* **search:** candidate scans read only the caller's laboratory ([03ec341](https://github.com/CalibraFacil/calibrafacil/commit/03ec341e7337c4e0e0e98c30781e0b231d36ba67))
* **search:** queries under three real characters skip the candidate function; each branch must filter its own table by organization ([0c9050c](https://github.com/CalibraFacil/calibrafacil/commit/0c9050ce50441ab32b228b8fe041f3d1c3765349))
* **search:** the candidate limit is one constant, 20,000 ([2755db3](https://github.com/CalibraFacil/calibrafacil/commit/2755db3ea08fa2831d360115c4087e9f40fc9e3e))
* **security:** base64url padding and the Factur-X title are read in linear time ([24920d7](https://github.com/CalibraFacil/calibrafacil/commit/24920d77514f78ca2c1f0cd664246403f0d210dc))
* **seed-demo:** an issued demo certificate is dated the day the story approved it ([a41a41f](https://github.com/CalibraFacil/calibrafacil/commit/a41a41fd82f87207ed5ba68591d08b734d58ced2))
* **seed-demo:** the demo users' inbox holds the open work ([a6695f5](https://github.com/CalibraFacil/calibrafacil/commit/a6695f56a84a20b7a1eb567dc29394fd1f9006ab))
* **seed:** portal requests come from the portal's own address ([d722f12](https://github.com/CalibraFacil/calibrafacil/commit/d722f129435dfd5da9be90a3d81a46d723ecc562))
* **seed:** the German invoices come from closed service orders, and history stays quiet ([97efa25](https://github.com/CalibraFacil/calibrafacil/commit/97efa2591708ba19f1735f61f56fc76a45fdbbae))
* **service-orders:** an instrument is in one open order at a time ([82f5dd6](https://github.com/CalibraFacil/calibrafacil/commit/82f5dd60008cabdab90c8ef9de3b421d16c51ec6))
* **service-orders:** an order waits on the customer only once a quote is sent ([a79fec2](https://github.com/CalibraFacil/calibrafacil/commit/a79fec2265d5f3cb3afd9f6d2b64806cc349305b))
* **service-orders:** the quote's description column takes the free width ([f890b10](https://github.com/CalibraFacil/calibrafacil/commit/f890b100d1281d9f414cc2e685ec7ca64e11a3b6))
* **settings:** legal metrology and scope dialogs use DialogPanel, validity is a StatusBadge ([594633d](https://github.com/CalibraFacil/calibrafacil/commit/594633d4e165b957cd67d2fc7060ffb203df3ea1))
* **shared:** keep the mark and legal-metrology registries out of the lab app's first load ([3cda94a](https://github.com/CalibraFacil/calibrafacil/commit/3cda94a446a435eb9fa42dd932415079cb6c7718))
* **shared:** trim trailing zeros of tax decimals in linear time ([d753014](https://github.com/CalibraFacil/calibrafacil/commit/d753014742b88cb8c15f38b8a50acba727726d4d))
* **signing:** pin the UK trust list signers by SHA-256 only ([550be5a](https://github.com/CalibraFacil/calibrafacil/commit/550be5a53f4d33f15e1dff8d3027c7ff493c3b43))
* **signing:** the EU profile is an advanced seal with a qualified certificate, not a qualified seal ([be23891](https://github.com/CalibraFacil/calibrafacil/commit/be23891580bee6c567fcc0d4176e6bf0cb7c0cf3))
* **site:** European French colon takes a narrow no-break space ([cc63e3a](https://github.com/CalibraFacil/calibrafacil/commit/cc63e3ab1b42bfba57aab8ee6acd424020eedacd))
* **standards:** the certificate row opens the file picker without reading a ref in render ([c23ad17](https://github.com/CalibraFacil/calibrafacil/commit/c23ad1702edc1be0cc403833148cd6184d055fa8))
* **ui:** a Button rendered through a native button stays a native button ([295f861](https://github.com/CalibraFacil/calibrafacil/commit/295f861021e0cec155cb5d94f34990bb14d252b7))
* **ui:** closing the command palette returns focus to where it was ([431efdf](https://github.com/CalibraFacil/calibrafacil/commit/431efdf08a6b83c4b3a091ff4f478a77efb811a8))
* **ui:** separators a screen reader can hear between a record's name, tag, count and event parts ([3c80bfd](https://github.com/CalibraFacil/calibrafacil/commit/3c80bfdfb6119cc4485ad266b05f9bb51720ed70))
* **ui:** the combobox replaces its text, keeps Enter in the list and hides its empty status next to results ([2f75506](https://github.com/CalibraFacil/calibrafacil/commit/2f75506a1eac024e1c9e5a7bb9b546f08d3d8154))
* **ui:** toasts announce as a status or an alert, not as dialogs ([800e174](https://github.com/CalibraFacil/calibrafacil/commit/800e174d4301fd991f830f3b60ba064fa424a37b))
* **web:** "Papel" as paper size, and signing certificates without ICP-Brasil outside Brazil ([86d3e79](https://github.com/CalibraFacil/calibrafacil/commit/86d3e79f0bc46dcc1e36daa7061b4e0bd184784b))
* **web:** a date input is named by its field label, not "Data" ([3246fc1](https://github.com/CalibraFacil/calibrafacil/commit/3246fc10147e78495b8dc762bb664099b5893608))
* **web:** a draft billing document reads as a draft, not as a number ([7162882](https://github.com/CalibraFacil/calibrafacil/commit/71628825838ab4d5962ed8006003898a85ab9913))
* **web:** a form's validation errors stay on its fields instead of a toast over the footer ([d5659aa](https://github.com/CalibraFacil/calibrafacil/commit/d5659aa2efdc243c34099bd61c1ecb1468816b26))
* **web:** a mutation's own success handler no longer waits for the sidebar counts ([d015790](https://github.com/CalibraFacil/calibrafacil/commit/d015790e4264c48e4c51a0b5d0e6c8b8c3198b09))
* **web:** an empty cell says what is missing in its column's words ([dda00cd](https://github.com/CalibraFacil/calibrafacil/commit/dda00cd749b70a38beb9e34ab27870f445ffb3bd))
* **web:** an instrument's page answers only to its public id ([c7970d4](https://github.com/CalibraFacil/calibrafacil/commit/c7970d46605de133f783e82406c6a8a4b9db35e5))
* **web:** empty table cells say what is missing in their column's words ([3e7aeef](https://github.com/CalibraFacil/calibrafacil/commit/3e7aeef7369124ac699802309f7244e737c41865))
* **web:** keep the e-invoice delivery client, endpoints and vocabulary out of the lab app's first load ([c142e9b](https://github.com/CalibraFacil/calibrafacil/commit/c142e9b75d18b10e80055fd5667b79d565558730))
* **web:** keep the identifier state badge for warnings, drop it only where the row shows its error ([a8f6de5](https://github.com/CalibraFacil/calibrafacil/commit/a8f6de5d3895f8ead6d1d1a456a87663186fdc2b))
* **web:** losing the API keeps the shell and says there is no connection ([32c7c02](https://github.com/CalibraFacil/calibrafacil/commit/32c7c02e7c13b0bdae78c0a2d493e6e67919f767))
* **web:** name each reading input by its column, phase and point ([46d6993](https://github.com/CalibraFacil/calibrafacil/commit/46d6993971d3cbe619e4f2f44d0fa16f9513e60c))
* **web:** read the browser's time zone for onboarding past the locale-formatting rule ([d2aada1](https://github.com/CalibraFacil/calibrafacil/commit/d2aada1d0f64b8306e31edd72feecf96a81b3705))
* **web:** record polish from the captures: plain accessories sentence, NC age in whole days, no empty recall notice, a worded CAPA deadline, wrapping section headers ([698918a](https://github.com/CalibraFacil/calibrafacil/commit/698918a1391793f56aded5d4f44287bb194d8499))
* **web:** refetch the page's data when the server refuses a command ([f5e7c69](https://github.com/CalibraFacil/calibrafacil/commit/f5e7c69c6c81cb07da8fdb4ccbefddf079c3f1c0))
* **web:** render route heads so every page sets its document title ([75ee4c3](https://github.com/CalibraFacil/calibrafacil/commit/75ee4c3e32638b8e8acbf59b2396128ebec25467))
* **web:** show each missing-input and identifier error in one place ([824c64b](https://github.com/CalibraFacil/calibrafacil/commit/824c64b4042eeae1319d038bab0c6dc4eca85564))
* **web:** switches sit beside their label and a channel's send button keeps its size ([a6dd6d3](https://github.com/CalibraFacil/calibrafacil/commit/a6dd6d3ad48b3ee2279607c349cc998878b17b63))
* **web:** the execution date field is named by its own label ([85b0c1c](https://github.com/CalibraFacil/calibrafacil/commit/85b0c1cec52f71613d1444e21a0dd9a2ca84d111))
* **web:** the marks job section wraps its number fields; the report formats the service date; per-technician counts read type: count ([20ed3cd](https://github.com/CalibraFacil/calibrafacil/commit/20ed3cda55b71cc3826afc1772c68b3dfeb7a6b4))
* **web:** the privacy notice's template picker is a template, not an instrument model ([4225a43](https://github.com/CalibraFacil/calibrafacil/commit/4225a4312e06682bf3cc333b2431a1bba766c598))
* **web:** the privacy registry stays out of the lab app's first load ([3e04360](https://github.com/CalibraFacil/calibrafacil/commit/3e043601cf313f02abae9507087a0d042e9662be))


### Performance

* **api:** the organization middleware resolves the member in one transaction ([4d7a877](https://github.com/CalibraFacil/calibrafacil/commit/4d7a877d3a6d5af5a263275289ec8ba37a7835be))
* **audit:** the daily audit-chain run verifies from the last checkpoint ([9a8d431](https://github.com/CalibraFacil/calibrafacil/commit/9a8d431c626c4cdc526db8a2ce78db9fc452811a))
* **auth:** one Better Auth instance per surface and configuration ([6ea2e5e](https://github.com/CalibraFacil/calibrafacil/commit/6ea2e5e2dcc71ad938be0374d3c55ab57e501a4d))
* **contracts:** the main barrel no longer carries the portal's contracts ([7a51d0c](https://github.com/CalibraFacil/calibrafacil/commit/7a51d0c03d403839102d3defaa79529d63786058))
* **contracts:** the portal's contracts import no barrel and the shell group stands alone ([200f6a6](https://github.com/CalibraFacil/calibrafacil/commit/200f6a62dfb47143ef6877316dde25fa6c6dedad))
* **db:** indexes for the calibration lists, open work and the inbox ([c002663](https://github.com/CalibraFacil/calibrafacil/commit/c002663c203bb1badb8939573fd025d38491a3aa))
* **db:** parameterised statements are prepared, one round trip each ([979cf1e](https://github.com/CalibraFacil/calibrafacil/commit/979cf1e415921d25debe47c18129834158a7fc7a))
* **finance:** receivables answer the 500 most urgent rows with totals ([dd88253](https://github.com/CalibraFacil/calibrafacil/commit/dd8825379be0f7ad61d714f4d970dca79ff62f82))
* **jobs:** the jobs list reads the method name from columns and counts lab days once ([4fd8154](https://github.com/CalibraFacil/calibrafacil/commit/4fd815483c1cf88c40eb15bfd5270a8e2d941799))
* **jobs:** the list reads the method name, not the snapshot; activity reads the previous link by index ([cc94e94](https://github.com/CalibraFacil/calibrafacil/commit/cc94e948d7214a47b4335537e0b7113b862ec433))
* **notifications:** record each compliance-reminder page in one transaction ([2fc9ef0](https://github.com/CalibraFacil/calibrafacil/commit/2fc9ef06712fd7ecbcb9a9c37b4fdfbaac46b980))
* **portal:** one API client per endpoint group, so the first screen loads only the shell's ([7607a6f](https://github.com/CalibraFacil/calibrafacil/commit/7607a6fde96df550c7e6fb92d99a92d573950988))
* **portal:** read lifecycle and notification vocabularies from their own modules; budget +5 KB ([8bf9375](https://github.com/CalibraFacil/calibrafacil/commit/8bf93755e8c5d5378b77e4c3f715e7fa687f59fe))
* **portal:** Tailwind scans only the ui code the portal can render ([f830f36](https://github.com/CalibraFacil/calibrafacil/commit/f830f362253a1be3e3d149f18e04adb487df5e3c))
* **portal:** the initial bundle fits its original budget after the batch ([9d888d9](https://github.com/CalibraFacil/calibrafacil/commit/9d888d9f49def2b58798f8f159d2a7778cec85ee))
* **public-api:** list searches match like the lab app's, through the candidate function ([5ca13a8](https://github.com/CalibraFacil/calibrafacil/commit/5ca13a83dc52e4d680f284e92735034c895a48e9))
* **schemas:** the identifier checks run in the API, not in the shared schema ([c65577f](https://github.com/CalibraFacil/calibrafacil/commit/c65577f655c9a8da530691c032febcb419d0377d))
* **search:** list and palette searches narrow by trigram candidates under RLS ([ae9fe47](https://github.com/CalibraFacil/calibrafacil/commit/ae9fe476a7962c399c6e890f6b20690e22e8c0e1))
* **web:** give the table libraries their own lazy chunk ([be562a0](https://github.com/CalibraFacil/calibrafacil/commit/be562a092aabbc86737dcc1daf7f86833c1cb70a))
* **web:** keep react-dom/server out of the vendor-react chunk ([1e1af0f](https://github.com/CalibraFacil/calibrafacil/commit/1e1af0f6f861ceca267340e6947c2c405a5b2557))
* **web:** load a record's legacy-ref resolver only when an old URL needs it ([c627691](https://github.com/CalibraFacil/calibrafacil/commit/c62769176ada01234537876256dee9599d86686a))
* **web:** one request for the sidebar counts ([f9d5627](https://github.com/CalibraFacil/calibrafacil/commit/f9d5627621b26c7281a798e33b05c3f1a912fc1c))
* **web:** route search parsing no longer loads the sync conflict notice ([2ebf415](https://github.com/CalibraFacil/calibrafacil/commit/2ebf415ca629bd258cfa5d9dd41e0a8afc4e9186))
* **web:** route titles no longer carry the sidebar's navigation ([ecaaa16](https://github.com/CalibraFacil/calibrafacil/commit/ecaaa16217f33daa59fc20b55473cec63dd4d077))
* **web:** split motion by use instead of one vendor chunk ([37ce183](https://github.com/CalibraFacil/calibrafacil/commit/37ce1832754015666c13008a74239122338f4809))
* **web:** the first load no longer builds calibraApi, the contracts or zod ([675b358](https://github.com/CalibraFacil/calibrafacil/commit/675b35845f5daa0fd68443fa680a434ae3f82e68))
* **web:** the root's sync status no longer carries the shell's sync controls ([58772d9](https://github.com/CalibraFacil/calibrafacil/commit/58772d979985f03d71364cb4cb7038b61dfa6d26))


### Documentation

* a README, contributor path and architecture tour for newcomers ([68a9d63](https://github.com/CalibraFacil/calibrafacil/commit/68a9d63a4b168dcd4fc66c48b9ba3f3a15e48bec))
* accreditations and marks, per-body certificate headers and paper size ([a0c26b0](https://github.com/CalibraFacil/calibrafacil/commit/a0c26b019213fcb50fadef8a6c55f34a0ecc665e))
* **api:** the API lives at /api/v1, and what each list's query searches ([a06bb6e](https://github.com/CalibraFacil/calibrafacil/commit/a06bb6e59193f82e1abfff39dd6147fd3c7e59d3))
* **architecture:** credit notes — rules per country, arithmetic, lifecycle and what is deferred ([a0bfdc2](https://github.com/CalibraFacil/calibrafacil/commit/a0bfdc274fe6948b755e456d37e082491c9e3f0e))
* **architecture:** e-invoice delivery — the adapters, the tables, the send and poll flow, and what was checked only against the providers' documentation ([f4cacb9](https://github.com/CalibraFacil/calibrafacil/commit/f4cacb994c614a7e280659d170e9b6665d1a25c0))
* **architecture:** the country registry, and the country and identifiers in the frozen certificate input ([8ec026c](https://github.com/CalibraFacil/calibrafacil/commit/8ec026ccf7b48df9485eb51baaac66d5151994d2))
* certificates carry no signature image ([8afa677](https://github.com/CalibraFacil/calibrafacil/commit/8afa6773e265a8b8447354b9bd7e265f1c0ccdbd))
* country and identity in the organization, units and getting-started pages, and What's new ([65c24ac](https://github.com/CalibraFacil/calibrafacil/commit/65c24acacf99783aa3d9bb27bede42e0376cbefa))
* **finance:** credit notes, in pt-BR and English, with screenshots ([389851b](https://github.com/CalibraFacil/calibrafacil/commit/389851bb1a689caf005053d3f02797436841bb7f))
* **finance:** how billing documents are numbered ([a287364](https://github.com/CalibraFacil/calibrafacil/commit/a28736494e3681610de9cadde721d664e53375d8))
* **finance:** taxes on billing documents, pt-BR and English, with screenshots ([4b148fa](https://github.com/CalibraFacil/calibrafacil/commit/4b148facdcda97d02f74f0eacd5dfe9519cba567))
* **finance:** the e-invoice page in pt-BR and English, with screenshots ([9d0ec7a](https://github.com/CalibraFacil/calibrafacil/commit/9d0ec7a4ba33dd271b754dc6d9e8b2766def85ad))
* **i18n:** German and French-of-France glossaries, the new UI languages and what certificates in them need ([dd068b7](https://github.com/CalibraFacil/calibrafacil/commit/dd068b7e88ea05857e3b36dcd077345f00fbadf1))
* **i18n:** notifications, timeline facts and NFS-e blockers follow the screen language ([974f940](https://github.com/CalibraFacil/calibrafacil/commit/974f940422e1a738bba2305f428baa5b3380ee02))
* **i18n:** render failures and audit facts travel as a key and values ([528b628](https://github.com/CalibraFacil/calibrafacil/commit/528b628127d7a9cd077d1f46421b52d73a8e8e10))
* **i18n:** the fr-FR glossary names the words the catalog settled on ([b16beb4](https://github.com/CalibraFacil/calibrafacil/commit/b16beb4192810530e2873f6f4e0173fa700be54b))
* **integrations:** e-invoice delivery and accounting, in pt-BR and English, with screenshots ([cc5e3b8](https://github.com/CalibraFacil/calibrafacil/commit/cc5e3b82f9dd0583ff9917d01dbcddbc571b1271))
* **integrations:** KSeF and CFDI, in pt-BR and English, with screenshots ([8edb493](https://github.com/CalibraFacil/calibrafacil/commit/8edb493408282d04060987df5a9b90e01432e1da))
* **integrations:** QuickBooks Online and Xero, in pt-BR and English, with screenshots ([e85bffa](https://github.com/CalibraFacil/calibrafacil/commit/e85bffa2178445cf02ac25f823b6ff9a9a846714))
* **integrations:** the activity tab reads in the screen's language ([a123aa2](https://github.com/CalibraFacil/calibrafacil/commit/a123aa264601bc06fe96b1a8a64fef1d3acaf015))
* **integrations:** the legal invoice in Italy, Portugal and Spain, in pt-BR and English, with screenshots ([79177f8](https://github.com/CalibraFacil/calibrafacil/commit/79177f81e5d035284a69059634d2122b40cb400c))
* issuance failures and audit facts read in the screen's language; re-shoot the inbox and time-zone shots ([48657be](https://github.com/CalibraFacil/calibrafacil/commit/48657be45f5a4d5d96b48f00a52d92847db1f108))
* **laboratorio:** marcas de reparo e de selagem, in pt-BR and English, with screenshots ([c876dd3](https://github.com/CalibraFacil/calibrafacil/commit/c876dd3134c859b75403390c158ae9475d490262))
* legal metrology per country, in pt-BR and en, with screenshots ([a115c41](https://github.com/CalibraFacil/calibrafacil/commit/a115c412fbd164ee220fd0d573c9af8096f3b9a3))
* membership changes are guarded and recorded ([7bd8401](https://github.com/CalibraFacil/calibrafacil/commit/7bd84018a857a264c6b5f8da3b7971900b10005b))
* no upgrade notes for older releases ([1b85f45](https://github.com/CalibraFacil/calibrafacil/commit/1b85f45ad8f1e0672a70485e44c7f77814050a52))
* page titles, search fields, form errors and screen-reader fixes ([f136462](https://github.com/CalibraFacil/calibrafacil/commit/f136462cba53d8c364965944eec427dda7ec1c8f))
* **platform:** identifiers, their check states, what prints where and each country's address ([a0301d7](https://github.com/CalibraFacil/calibrafacil/commit/a0301d77b648245a2a54df822cb89e6ee3a1d336))
* **platform:** screenshots after the paper-size and signing-certificate wording fixes ([8d46a72](https://github.com/CalibraFacil/calibrafacil/commit/8d46a720cb32396def22cdc90edaf931fade5904))
* **platform:** the laboratory's country, its lock, the confirmation after the upgrade and Settings → Modules ([bac06c6](https://github.com/CalibraFacil/calibrafacil/commit/bac06c68da96fb44b6cc9573ce0b2e12916b45d1))
* privacy, record retention, data-subject requests and customer contacts, in pt-BR and en, with screenshots ([62a4c49](https://github.com/CalibraFacil/calibrafacil/commit/62a4c496305042fa74011a7ff17a9ca806a1ecfb))
* **privacy:** pick the data subject from the list; lift a hold from its request ([8a8bda8](https://github.com/CalibraFacil/calibrafacil/commit/8a8bda86becf3aaf8e278b3029c1a2c713e7c00a))
* re-render the sample certificates with the point-label precision rule ([8d8276e](https://github.com/CalibraFacil/calibrafacil/commit/8d8276eac6205447fd50d5c8acbb7653fb498994))
* re-shoot the billing draft, legal-metrology authorization and marks screens ([4caa689](https://github.com/CalibraFacil/calibrafacil/commit/4caa689c45a5677409371e1a6fc721fab96b8077))
* re-shoot the calibration review, issued record, activity and bench ([b0db4d3](https://github.com/CalibraFacil/calibrafacil/commit/b0db4d30c560cd682e96a7baa449f2f28e5f2efc))
* re-shoot the identifier rows, the blocking one without a state badge ([a131f13](https://github.com/CalibraFacil/calibrafacil/commit/a131f13bd5220ccb440c622159cbb18b36bc830e))
* re-shoot the inbox with the story demo seed's notices ([9355bb6](https://github.com/CalibraFacil/calibrafacil/commit/9355bb69b08e1b875773f31156da4df549725d12))
* **readme:** screenshots of the demo laboratories ([cd78ea9](https://github.com/CalibraFacil/calibrafacil/commit/cd78ea9fdbca313de3839f20570971c0276d7d27))
* recapture the signing profile screenshots with the advanced seal wording ([64628c3](https://github.com/CalibraFacil/calibrafacil/commit/64628c304c0e4f064565b6672bdee7bae8e83031))
* **records:** customers from other countries and the country-needed badge ([882bebf](https://github.com/CalibraFacil/calibrafacil/commit/882bebfccce611241228fd6db6b2d4d1f55867d8))
* **records:** screenshots of the five records, pt-BR and en, and their GET-only capture script ([b1747ef](https://github.com/CalibraFacil/calibrafacil/commit/b1747ef5d5caeecc9ba457c609ef3265e8ed1100))
* **records:** the OS, instrument, standard, NC and CAPA records on the new frame, and the request channel ([31b54d1](https://github.com/CalibraFacil/calibrafacil/commit/31b54d179b053ec23a70b40513cdb72fb6be5c3d))
* releases follow semver from 1.0.0; breaking changes are marked with ! ([b6324f4](https://github.com/CalibraFacil/calibrafacil/commit/b6324f45977913fc1b63f6c825f38a55b7090eab))
* **self-host:** corporate sign-in sessions stay in the provider's laboratory ([1728bec](https://github.com/CalibraFacil/calibrafacil/commit/1728bec2ef8bc0cff6d0fc9a236e39c506ae1822))
* **self-hosting:** migration 0159, the country data migration and create-lab --country ([4473af9](https://github.com/CalibraFacil/calibrafacil/commit/4473af9e8cea99fb189a823d40037012db919889))
* show the notification preferences with the quote-decision events ([cb9800c](https://github.com/CalibraFacil/calibrafacil/commit/cb9800c21da46eec8d354f67a53715f8b0042adb))
* signing profiles, in pt-BR and en, with screenshots ([24614b4](https://github.com/CalibraFacil/calibrafacil/commit/24614b46758e1b48cda66d019e968c87839b01a2))
* **signing:** the UK trusted list, and how the trust list commands retry and report ([24b598e](https://github.com/CalibraFacil/calibrafacil/commit/24b598ef7df9e83a55d29b26678e74457f7b49db))
* **site:** count the demo's calibrations as the seed now makes them ([97a804d](https://github.com/CalibraFacil/calibrafacil/commit/97a804d1a8b13fbeedd109a77c8d60ba56f81062))
* **site:** the landing follows CAL-2026-0054 of the story demo seed ([e2a318c](https://github.com/CalibraFacil/calibrafacil/commit/e2a318c1a103fa7667c4aed5d0845ed1fc65d43f))
* ten UI languages, German and French-of-France certificates, with screenshots ([b76a1f0](https://github.com/CalibraFacil/calibrafacil/commit/b76a1f0441292eac6848efeea6cfbf89432416ff))
* the client portal has its own accounts; the upgrade, the dry run and the one re-login ([282bd96](https://github.com/CalibraFacil/calibrafacil/commit/282bd960616c825cbecbca316358af991ca02e7b))
* the languages of quotes, receipts, tags and labels, and how each is chosen ([a70641a](https://github.com/CalibraFacil/calibrafacil/commit/a70641a500bc410a78f2ddaf73510848d013c43c))
* the portal access model, without client organizations ([851ee5a](https://github.com/CalibraFacil/calibrafacil/commit/851ee5a1fb070751a5a67a878514e788b4ed750f))
* the upgrade applies migrations 0143 to 0166; catalogs re-extracted after the auth phases ([885acb6](https://github.com/CalibraFacil/calibrafacil/commit/885acb65259500e00609398f291d9426d398a36b))

## [0.5.1](https://github.com/CalibraFacil/calibrafacil/compare/v0.5.0...v0.5.1) (2026-12-09)


### Bug fixes

* **deps:** clear the open non-tar Dependabot and audit advisories ([#419](https://github.com/CalibraFacil/calibrafacil/issues/419)) ([573f461](https://github.com/CalibraFacil/calibrafacil/commit/573f461f5230b51c11b20c1be67a0e0635be3f5d))


### Documentation

* **contributing:** accept multi-language UI with pt-BR as source ([#417](https://github.com/CalibraFacil/calibrafacil/issues/417)) ([bc768a9](https://github.com/CalibraFacil/calibrafacil/commit/bc768a9ce1717c19c7c0792065447b8693f396cf))

## [0.5.0](https://github.com/CalibraFacil/calibrafacil/compare/v0.4.3...v0.5.0) (2026-11-18)


### Features

* **api:** an endpoint definition may carry its permission, and mount applies it ([#383](https://github.com/CalibraFacil/calibrafacil/issues/383)) ([12ee41c](https://github.com/CalibraFacil/calibrafacil/commit/12ee41cc4805c45399b58d1888724dbe73e925f1))
* **contracts:** endpoint definitions validate path params ([#241](https://github.com/CalibraFacil/calibrafacil/issues/241)) ([1c08cba](https://github.com/CalibraFacil/calibrafacil/commit/1c08cba79085a082ad3b4c128c25bc201790f193))
* every lifecycle is an explicit state machine, enforced in Postgres ([#189](https://github.com/CalibraFacil/calibrafacil/issues/189)) ([430d2f1](https://github.com/CalibraFacil/calibrafacil/commit/430d2f1efc7515de41c63d5ce46fb32fd81267cb))
* **lint:** calibra/no-literal-query-keys; settings and integrations on key factories (F9) ([#264](https://github.com/CalibraFacil/calibrafacil/issues/264)) ([b6024ff](https://github.com/CalibraFacil/calibrafacil/commit/b6024ffc1441fd1a14de3261684ff4ae82f24a78))


### Bug fixes

* **api:** a customer route identifier longer than an integer is a tax id, not an id ([#347](https://github.com/CalibraFacil/calibrafacil/issues/347)) ([ab7df76](https://github.com/CalibraFacil/calibrafacil/commit/ab7df767871d802b0d39bcbfb3e6f8452998e5de))
* **api:** a failed query's text no longer reaches a response body ([#391](https://github.com/CalibraFacil/calibrafacil/issues/391)) ([4bdbeab](https://github.com/CalibraFacil/calibrafacil/commit/4bdbeab48465d94a2a7ae0f51e2c91289cd35d7a))
* **api:** caught errors go through the redacting reporter, not console.error ([#344](https://github.com/CalibraFacil/calibrafacil/issues/344)) ([c1ec0f9](https://github.com/CalibraFacil/calibrafacil/commit/c1ec0f9fe9dc30bc09c1fb93c24f533ce88bea9a))
* **api:** failed-query text never reaches the device, the API-key holder or a stored row ([#374](https://github.com/CalibraFacil/calibrafacil/issues/374)) ([52d6ad4](https://github.com/CalibraFacil/calibrafacil/commit/52d6ad49834a1822fe4f83254faee528871adeb6))
* **api:** frozen method and calibration snapshots are parsed with their schema, not guessed from a few fields ([#345](https://github.com/CalibraFacil/calibrafacil/issues/345)) ([33d2d98](https://github.com/CalibraFacil/calibrafacil/commit/33d2d984589e0b2334dc40331c8ddef5cbb67928))
* **api:** raw SQL rows are parsed with a schema, and an unknown result shape throws ([#342](https://github.com/CalibraFacil/calibrafacil/issues/342)) ([a6a5e4c](https://github.com/CalibraFacil/calibrafacil/commit/a6a5e4cf4e770adbdf5d80f61778a0400be3d4e6))
* **api:** the post-approval automatic ERP send is awaited and reported, not a floating promise ([#334](https://github.com/CalibraFacil/calibrafacil/issues/334)) ([a4f8d20](https://github.com/CalibraFacil/calibrafacil/commit/a4f8d202ecf8f1c5044ae178793b7c30bc72ae2d))
* **api:** the rate limiter counts a credential on its own only once the API accepted it ([#367](https://github.com/CalibraFacil/calibrafacil/issues/367)) ([0303386](https://github.com/CalibraFacil/calibrafacil/commit/03033862a4800007822cac96a061b66fd5d3e367))
* **auth:** one lab web URL resolver; invitation links no longer fall back to localhost ([#370](https://github.com/CalibraFacil/calibrafacil/issues/370)) ([d0b926c](https://github.com/CalibraFacil/calibrafacil/commit/d0b926c65c4a565977e3274c482091c097c375a2))
* **client-runtime:** parse the local server's JSON with the contract schemas ([#373](https://github.com/CalibraFacil/calibrafacil/issues/373)) ([eddafe4](https://github.com/CalibraFacil/calibrafacil/commit/eddafe4d7c073643a16ac1e4e5a76dda65a5b78b))
* **contracts:** list service_order_not_found once in API_ERROR_CODES ([#217](https://github.com/CalibraFacil/calibrafacil/issues/217)) ([7a899e5](https://github.com/CalibraFacil/calibrafacil/commit/7a899e5611ba5b8595d6c42b8bdb5bd7acc62d3b))
* **contracts:** main does not compile: the push-operation table still named LEGACY_SYNC_PROTOCOL_VERSION ([#276](https://github.com/CalibraFacil/calibrafacil/issues/276)) ([5c94646](https://github.com/CalibraFacil/calibrafacil/commit/5c9464673fd6803796ada4a1c9294384a72262c8))
* **contracts:** restore signatures, visits and calibration-requests endpoint definitions ([#234](https://github.com/CalibraFacil/calibrafacil/issues/234)) ([9ec2e2b](https://github.com/CalibraFacil/calibrafacil/commit/9ec2e2ba14ae9cd3905904061b42b0be757cd6ce))
* **deploy:** the portal CSP pins the current hash of its inline theme script ([#300](https://github.com/CalibraFacil/calibrafacil/issues/300)) ([d7f7e11](https://github.com/CalibraFacil/calibrafacil/commit/d7f7e11de43ba14d7f1b0338b68f953925d05b1a))
* **deps:** hono 4.13.18, @hono/node-server 2.1.8, next 16.4.6; Playwright 1.65.1 for Ubuntu 26.04 ([#407](https://github.com/CalibraFacil/calibrafacil/issues/407)) ([87495e8](https://github.com/CalibraFacil/calibrafacil/commit/87495e81b3a134978b9409aee9b2bc901253c353))
* **deps:** node-forge 1.4.3 and fast-xml-parser 5.12.0; the inline-script check reads any script tag ([#402](https://github.com/CalibraFacil/calibrafacil/issues/402)) ([12b5c52](https://github.com/CalibraFacil/calibrafacil/commit/12b5c5286b0379173d49d614a88adf24f026cdaf))
* **deps:** pnpm audit ignores GHSA-fc5q-39xc-vjpf until picomatch ships a fix ([#409](https://github.com/CalibraFacil/calibrafacil/issues/409)) ([c261da7](https://github.com/CalibraFacil/calibrafacil/commit/c261da7bbfb8b6405ecf6674f068c4a32d5913b8))
* **jobs-core:** the worker reads and writes dates as UTC whatever the host time zone ([#362](https://github.com/CalibraFacil/calibrafacil/issues/362)) ([9ea8351](https://github.com/CalibraFacil/calibrafacil/commit/9ea8351f959c9118616ae244f13e01062508a128))
* **jobs:** job creation refusals are mapped by DomainError, not by their Portuguese sentence ([#364](https://github.com/CalibraFacil/calibrafacil/issues/364)) ([2acb9de](https://github.com/CalibraFacil/calibrafacil/commit/2acb9ded4df78ad9ad33404e45f5d840e12b0791))
* **local-server:** job execute/submit answer refusals with their 4xx and our bugs with 500 ([#294](https://github.com/CalibraFacil/calibrafacil/issues/294)) ([fb90ed1](https://github.com/CalibraFacil/calibrafacil/commit/fb90ed1d5b65d6345bae08e91bfe1f6d683d2e82))
* **math-engine:** engine 0.5.0, ten defects found by a review of 0.4.0 ([#400](https://github.com/CalibraFacil/calibrafacil/issues/400)) ([0ab0804](https://github.com/CalibraFacil/calibrafacil/commit/0ab08040760aa793d236727a4fdb06f64dc08d0a))
* **math-engine:** engine 0.6.0, the open items of the 0.4.0 review ([#401](https://github.com/CalibraFacil/calibrafacil/issues/401)) ([e451727](https://github.com/CalibraFacil/calibrafacil/commit/e451727b87efb024a5dfe217ec782d2f843a2e98))
* **nc:** the manual 7.10 acknowledgement no longer returns the public ack token ([#242](https://github.com/CalibraFacil/calibrafacil/issues/242)) ([8a4603f](https://github.com/CalibraFacil/calibrafacil/commit/8a4603f9438577fd65de1a3e7b58f7ba4d3ee33e))
* **notifications:** the Resend webhook records its ledger row and the suppression in one transaction ([#365](https://github.com/CalibraFacil/calibrafacil/issues/365)) ([8351b81](https://github.com/CalibraFacil/calibrafacil/commit/8351b813fca8f14063128d18fdfb411db32c237c))
* **portal:** a failed organization switch keeps the old org's cache and stored choice; the tenant-scope docs of web and portal agree; one theme storage key ([#289](https://github.com/CalibraFacil/calibrafacil/issues/289)) ([53f6d1e](https://github.com/CalibraFacil/calibrafacil/commit/53f6d1e6a3eef7f2e1dd66d3dc9aaecdb3d0109d))
* **portal:** one portal-host scope; an unknown host no longer sees every laboratory ([#200](https://github.com/CalibraFacil/calibrafacil/issues/200)) ([8688fb7](https://github.com/CalibraFacil/calibrafacil/commit/8688fb714c7c5b1bfdf19734a1c5e510a8b3d882))
* **schemas,contracts,auth:** drop the priority leaked into the notification types; one canonical spelling for twin error codes; calibration role matrix derived from the job machine ([#267](https://github.com/CalibraFacil/calibrafacil/issues/267)) ([b5e100b](https://github.com/CalibraFacil/calibrafacil/commit/b5e100b95ca2b44b5563dec1eda72dbb58fbb332))
* **schemas:** one NC and one CAPA create schema for contract, server and form ([#366](https://github.com/CalibraFacil/calibrafacil/issues/366)) ([31e907d](https://github.com/CalibraFacil/calibrafacil/commit/31e907dc626461c702cb0169f4fcf8763f3404ab))
* **schemas:** one query flag that reads "false" as false ([#238](https://github.com/CalibraFacil/calibrafacil/issues/238)) ([11dd6a8](https://github.com/CalibraFacil/calibrafacil/commit/11dd6a86ed8fb29fcc9c350452c553f4bd7799d8))
* **telemetry:** redact errors in the worker, jobs-core, db queue and notifications ([#368](https://github.com/CalibraFacil/calibrafacil/issues/368)) ([a5b74b2](https://github.com/CalibraFacil/calibrafacil/commit/a5b74b29243dc006445c656a6cecfdd00e0c90fa))
* **web,portal,shared:** redirect allow-list, lab handoff, one decimal parser, label errors, unknown statuses ([#268](https://github.com/CalibraFacil/calibrafacil/issues/268)) ([0d62941](https://github.com/CalibraFacil/calibrafacil/commit/0d62941774a1b33afd10fe3a1bc321af1852cb2a))
* **web,portal:** a tab follows an organization or unit switch made in another tab ([#290](https://github.com/CalibraFacil/calibrafacil/issues/290)) ([662b724](https://github.com/CalibraFacil/calibrafacil/commit/662b724a0d61368d991b890a759d1df1fa2647f9))
* **web,portal:** refresh the lists after creating an NC/CAPA and after a portal quote decision ([#266](https://github.com/CalibraFacil/calibrafacil/issues/266)) ([07f50d6](https://github.com/CalibraFacil/calibrafacil/commit/07f50d610651a89355962dab6d19ec92ce635d3c))
* **web:** an expired desktop session shows the notice and a way back in, not a silent no-op ([#292](https://github.com/CalibraFacil/calibrafacil/issues/292)) ([e185897](https://github.com/CalibraFacil/calibrafacil/commit/e1858979e8f8eb612da299160d1c47fd76cf4357))
* **web:** read the signed-in user's own role, not the first member's ([#203](https://github.com/CalibraFacil/calibrafacil/issues/203)) ([7fa0d80](https://github.com/CalibraFacil/calibrafacil/commit/7fa0d80e479720d53923ee561c0ed7b9f962b89e))


### Performance

* **portal:** leave the lab's schemas out of the portal bundle; run the bundle budgets in CI ([#296](https://github.com/CalibraFacil/calibrafacil/issues/296)) ([fb6c1b1](https://github.com/CalibraFacil/calibrafacil/commit/fb6c1b1939ebc3c96ee922f7edd0a0e8134970f5))


### Documentation

* **jobs:** say why five raw job routes have no endpoint definition ([#378](https://github.com/CalibraFacil/calibrafacil/issues/378)) ([34e3d9d](https://github.com/CalibraFacil/calibrafacil/commit/34e3d9d1eef4aeac9b44d80bb8b5be05656af598))
* **schemas:** state machine comments cite current paths, no line numbers ([#350](https://github.com/CalibraFacil/calibrafacil/issues/350)) ([955cbd9](https://github.com/CalibraFacil/calibrafacil/commit/955cbd9b21920e212e1e8a3a18974b4b597f946b))

## [0.4.3](https://github.com/CalibraFacil/calibrafacil/compare/v0.4.2...v0.4.3) (2026-11-04)


### Bug fixes

* **deps:** glob 14 and minimatch 11 for the build tooling (two moderate advisories) ([#185](https://github.com/CalibraFacil/calibrafacil/issues/185)) ([7354672](https://github.com/CalibraFacil/calibrafacil/commit/73546722ebcde297ea949763e209f03eda781f1b))
* **security:** CodeQL first pass, linear-time regexes for input the server parses ([#187](https://github.com/CalibraFacil/calibrafacil/issues/187)) ([36886e2](https://github.com/CalibraFacil/calibrafacil/commit/36886e2d2d219defc3017cbdc68af1478cb9b0a2))

## [0.4.2](https://github.com/CalibraFacil/calibrafacil/compare/v0.4.1...v0.4.2) (2026-11-04)


### Bug fixes

* **deps:** node-forge 1.4.2 clears five high advisories that fail the audit gate ([#183](https://github.com/CalibraFacil/calibrafacil/issues/183)) ([c81c18f](https://github.com/CalibraFacil/calibrafacil/commit/c81c18f3babdea702a10f0a6092b543765c090e7))
* **deps:** seroval 1.6.12 and @hono/node-server 2.1.5 for four moderate advisories ([#177](https://github.com/CalibraFacil/calibrafacil/issues/177)) ([0629462](https://github.com/CalibraFacil/calibrafacil/commit/06294620353a43a874d00743674a68c339795394))
* **lint:** drop the stale palette baseline for jobs columns; hash app features into the plugin test ([#180](https://github.com/CalibraFacil/calibrafacil/issues/180)) ([7660384](https://github.com/CalibraFacil/calibrafacil/commit/76603842d4158f55190aab5d0b9edc568c7bc91d))
* **ui:** UX sweep of every lab-app and portal screen (Design with Intent /evaluate) ([#179](https://github.com/CalibraFacil/calibrafacil/issues/179)) ([e5974ca](https://github.com/CalibraFacil/calibrafacil/commit/e5974cade36a72f8634aaf011fdf222a334698da))

## [0.4.1](https://github.com/CalibraFacil/calibrafacil/compare/v0.4.0...v0.4.1) (2026-10-28)


### Bug fixes

* **ci:** cosign-installer has no floating v4 tag; pin v4.1.2 ([#174](https://github.com/CalibraFacil/calibrafacil/issues/174)) ([fa4813f](https://github.com/CalibraFacil/calibrafacil/commit/fa4813fb460b280da5068c5e8d6cda82111caf2b))
* **deps:** esbuild 0.28.2 (Go 1.26) clears CVE-2025-68121 from the api and worker images ([#175](https://github.com/CalibraFacil/calibrafacil/issues/175)) ([cbdab0e](https://github.com/CalibraFacil/calibrafacil/commit/cbdab0e70387435d022347f4035761ffc12d82a7))
* **desktop:** the fuse check finds the Windows binary under its executableName (calibrafacil.exe) ([#172](https://github.com/CalibraFacil/calibrafacil/issues/172)) ([9ee42a6](https://github.com/CalibraFacil/calibrafacil/commit/9ee42a6158659674523e6f5f2568e6e24b7f29fb))

## [0.4.0](https://github.com/CalibraFacil/calibrafacil/compare/v0.3.0...v0.4.0) (2026-10-28)


### Features

* **api:** health alerts (stale/failing crons, dead letters), /api/metrics, request id + access log (roadmap 2 G2) ([#149](https://github.com/CalibraFacil/calibrafacil/issues/149)) ([4af00c4](https://github.com/CalibraFacil/calibrafacil/commit/4af00c4ebe0ff22619e3db20e8841d0be44348f5))
* **jobs:** a failed certificate render is RENDER_FAILED, retried by a manager (roadmap 2 C5) ([#163](https://github.com/CalibraFacil/calibrafacil/issues/163)) ([3756f8c](https://github.com/CalibraFacil/calibrafacil/commit/3756f8c7b5b16a098e7593fa4f35643ab7ccf11a))
* **jobs:** the server says which actions the member may take (allowedActions), with separation of duties; the web follows it (roadmap 2 F1) ([#158](https://github.com/CalibraFacil/calibrafacil/issues/158)) ([2bf61ff](https://github.com/CalibraFacil/calibrafacil/commit/2bf61ff14ca60b07d87eb7aaeb27918b8c416370))
* **methods:** a declared decision rule (ILAC-G8) decides the as-found verdict and the out-of-tolerance alert (roadmap 2 C4) ([#152](https://github.com/CalibraFacil/calibrafacil/issues/152)) ([c842d53](https://github.com/CalibraFacil/calibrafacil/commit/c842d531fe03e83f1b9629aefe29de7f6c22bb90))
* **standards:** calibration history; judgement by the certificate valid on the day of the work; renewals bring values; double precision (roadmap 2 C3) ([#160](https://github.com/CalibraFacil/calibrafacil/issues/160)) ([b0c3190](https://github.com/CalibraFacil/calibrafacil/commit/b0c319034aab295ec203acd52f2606f2772b777b))
* **sync:** record the desktop clock skew with the changes it pushes (roadmap 2 E2) ([#166](https://github.com/CalibraFacil/calibrafacil/issues/166)) ([da69af5](https://github.com/CalibraFacil/calibrafacil/commit/da69af5469194bd8c8248c2e24fb38943e5db35c))
* **web,portal:** measurement values in pt-BR with the decimal comma; one shared parser for typed readings (roadmap 2 F3, Q47) ([#159](https://github.com/CalibraFacil/calibrafacil/issues/159)) ([527e432](https://github.com/CalibraFacil/calibrafacil/commit/527e432ad1f42d28831dc67962b10144640056d0))
* **web:** an expired session is one notice with a way back in, not a retried error (roadmap 2 F4) ([#168](https://github.com/CalibraFacil/calibrafacil/issues/168)) ([7e1f85d](https://github.com/CalibraFacil/calibrafacil/commit/7e1f85d597e7b66b79e29ee0d55d4d2bcc6551fe))


### Bug fixes

* **api:** API key expiry/IP binding/live creator role, fresh session for sensitive actions, sniffed raster uploads, masked signer CPF (roadmap 2 D3) ([#148](https://github.com/CalibraFacil/calibrafacil/issues/148)) ([b2930ea](https://github.com/CalibraFacil/calibrafacil/commit/b2930eabd67eadf9cc7045eac5659c00035b715b))
* **api:** CORS only for configured origins, Origin check on cookie writes, trusted-proxy client IP, rate limits, body limit (roadmap 2 D1) ([#147](https://github.com/CalibraFacil/calibrafacil/issues/147)) ([81a52f0](https://github.com/CalibraFacil/calibrafacil/commit/81a52f054dfa1dddfc3cd7171736f45c9ce9d1a2))
* **api:** no error response returned from inside a transaction; lint rule (roadmap 2 D4) ([#164](https://github.com/CalibraFacil/calibrafacil/issues/164)) ([82ea0c7](https://github.com/CalibraFacil/calibrafacil/commit/82ea0c719133c7d4ce6da69846f06a69cd56da66))
* **api:** one error shape: validation failures and bare HTTPExceptions answer { error, code }; api-app.ts route list checked against the server (roadmap 2 D2) ([#157](https://github.com/CalibraFacil/calibrafacil/issues/157)) ([da46fd9](https://github.com/CalibraFacil/calibrafacil/commit/da46fd9394165156787b1f27031f41ad23160054))
* **approval:** separation of duties on the submitter, mandatory gates for accredited labs, standards re-judged at approval, recall covers in-flight jobs (roadmap 2 B5) ([#143](https://github.com/CalibraFacil/calibrafacil/issues/143)) ([c83311a](https://github.com/CalibraFacil/calibrafacil/commit/c83311a9b46a06936f4f8f83e41b6ed3a2093607))
* **auth:** close Better Auth org creation + route allowlist; unit_admin elevation; separation of duties (roadmap 2 A1) ([#131](https://github.com/CalibraFacil/calibrafacil/issues/131)) ([be57014](https://github.com/CalibraFacil/calibrafacil/commit/be57014f70ffa1685d965144cbe933a0e3c435c7))
* **certificates:** amendment supersedes atomically on issue, full technical record, withdraw via append-only status events (roadmap 2 B3) ([#137](https://github.com/CalibraFacil/calibrafacil/issues/137)) ([81a9eeb](https://github.com/CalibraFacil/calibrafacil/commit/81a9eeb544b68fbe599c4fc239c98780c56d3bd3))
* **certificates:** coverage sentence from the frozen result, signatory title from the signatory record, calibrating body, verified-only traceability (roadmap 2 C1+C2) ([#140](https://github.com/CalibraFacil/calibrafacil/issues/140)) ([84b1d9e](https://github.com/CalibraFacil/calibrafacil/commit/84b1d9e05009fe084b1d65e3dc2bf32f635a5e1f))
* **certificates:** seal from the frozen scope verdict; enforce by default for accredited labs; lapsed signing certificate fails closed (roadmap 2 A6) ([#134](https://github.com/CalibraFacil/calibrafacil/issues/134)) ([312a0f6](https://github.com/CalibraFacil/calibrafacil/commit/312a0f621ebf491a971d789ee5aaf996eea8c805))
* **ci:** the restore drill installs the newest PostgreSQL client of the server's major ([#145](https://github.com/CalibraFacil/calibrafacil/issues/145)) ([1c49174](https://github.com/CalibraFacil/calibrafacil/commit/1c49174e52b61c70b8c08a1fb5a3c76c2f4a2433))
* **ci:** the restore drill runs the PostgreSQL client of the server's major (PATH), not pg_wrapper's 16 ([#155](https://github.com/CalibraFacil/calibrafacil/issues/155)) ([d2a7de3](https://github.com/CalibraFacil/calibrafacil/commit/d2a7de38db1549eab50ae167f7fef7cf2a292b0e))
* **db:** every connection runs in UTC and start-up refuses another session TimeZone (roadmap 2 C5) ([#154](https://github.com/CalibraFacil/calibrafacil/issues/154)) ([a8265d3](https://github.com/CalibraFacil/calibrafacil/commit/a8265d3cf019fe3c63494cd43eef2f32d85caf8e))
* **db:** evidence tables immutable by privilege, owner-only hatches, hash chain on job_audit_log (roadmap 2 B1) ([#138](https://github.com/CalibraFacil/calibrafacil/issues/138)) ([eb9ad51](https://github.com/CalibraFacil/calibrafacil/commit/eb9ad51bb738eedd3f3cb0ed075b4a6885631507))
* **db:** per-lab service-order document numbers; tenant unique-key and migration-journal invariants (roadmap 2 A4) ([#130](https://github.com/CalibraFacil/calibrafacil/issues/130)) ([6f1140c](https://github.com/CalibraFacil/calibrafacil/commit/6f1140c652f302c7de43cd750128cad914c6d600))
* **db:** statement and idle-in-transaction timeouts on the application connections (roadmap 2 D4) ([#165](https://github.com/CalibraFacil/calibrafacil/issues/165)) ([1408fc0](https://github.com/CalibraFacil/calibrafacil/commit/1408fc057f69be4f1cd212ac823dea918bed9516))
* **deps:** better-auth 1.7.13 (GHSA-965c-763c-88jm, critical) ([#144](https://github.com/CalibraFacil/calibrafacil/issues/144)) ([63c2d06](https://github.com/CalibraFacil/calibrafacil/commit/63c2d06843dc8f7a6bd97a0b2a286182475c07d6))
* **desktop:** IPC origin check, navigation guards, CSP on app://, deny-by-default permissions, fuses (roadmap 2 A5) ([#133](https://github.com/CalibraFacil/calibrafacil/issues/133)) ([ed408f7](https://github.com/CalibraFacil/calibrafacil/commit/ed408f7cca88ee1734f5804ee4c940c367525da0))
* **jobs:** post-approval asset effects in the approval transaction; notifications queued; nightly reconciler (roadmap 2 B2) ([#136](https://github.com/CalibraFacil/calibrafacil/issues/136)) ([6068fb7](https://github.com/CalibraFacil/calibrafacil/commit/6068fb7809c5463226de4426309f5c854175e7bb))
* **ops:** scheduled backups with a verified restore, and compose hardening (roadmap 2 G1, G3) ([#141](https://github.com/CalibraFacil/calibrafacil/issues/141)) ([c255954](https://github.com/CalibraFacil/calibrafacil/commit/c255954234c3eeac10da290b8765b5f4ecf96e01))
* **ops:** self-hosted storage config, fail-closed storage checks, worker scheduling, graceful shutdown (roadmap 2 A3) ([#128](https://github.com/CalibraFacil/calibrafacil/issues/128)) ([fed5f3e](https://github.com/CalibraFacil/calibrafacil/commit/fed5f3eede2b096931ca35c55408219b584f07ef))
* **portal:** a transient failure on the public quote is retryable, not "link expired" (roadmap 2 F4) ([#167](https://github.com/CalibraFacil/calibrafacil/issues/167)) ([7c83c83](https://github.com/CalibraFacil/calibrafacil/commit/7c83c83bf0812ffb05be352867d20eb48e87cd22))
* **security:** safeOutboundFetch for user-configured URLs; queued webhooks with retry and truncated responses (roadmap 2 A8) ([#135](https://github.com/CalibraFacil/calibrafacil/issues/135)) ([6e83185](https://github.com/CalibraFacil/calibrafacil/commit/6e831853e255d5a46321772898c750862bcb8c55))
* **signing:** envelope encryption of signing credentials, chain validation at upload, compliance audit log (roadmap 2 B4a) ([#139](https://github.com/CalibraFacil/calibrafacil/issues/139)) ([cb80eff](https://github.com/CalibraFacil/calibrafacil/commit/cb80eff8471c8c07a6de2ae8d3a0d3a4ac7ffb99))
* **sync:** per-aggregate ordering with a server-side expected version; refused changes hold their dependents; audited discard (roadmap 2 E1) ([#146](https://github.com/CalibraFacil/calibrafacil/issues/146)) ([8be48a5](https://github.com/CalibraFacil/calibrafacil/commit/8be48a5469ebafa99ac4e14356e916b046d5c9d6))
* **sync:** per-operation RBAC on push; offline attachments are uploaded and verified before their event (roadmap 2 A2) ([#132](https://github.com/CalibraFacil/calibrafacil/issues/132)) ([76662a0](https://github.com/CalibraFacil/calibrafacil/commit/76662a048a2ad85d56f49684a641164837c1f67d))
* **sync:** scope fingerprint on the cursor, auth_required on 401, per-install device id (roadmap 2 E2) ([#161](https://github.com/CalibraFacil/calibrafacil/issues/161)) ([2108b41](https://github.com/CalibraFacil/calibrafacil/commit/2108b4117e9ae8fb812f957758d35db790488a4a))
* **ui:** composable Field associates its label with its control; axe check (roadmap 2 F4, part) ([#150](https://github.com/CalibraFacil/calibrafacil/issues/150)) ([74a62e9](https://github.com/CalibraFacil/calibrafacil/commit/74a62e9e5fa6306d87d1c5fc70c5ba26504b012e))
* **web:** a validation is shown next to the output it names, not one containing its letters (roadmap 2 F1) ([#169](https://github.com/CalibraFacil/calibrafacil/issues/169)) ([857b974](https://github.com/CalibraFacil/calibrafacil/commit/857b9742ba64c1df1d932055a9e6d8ff0dcd5378))
* **web:** one strict pt-BR money parser; measurement cells stop re-committing on focus+blur (roadmap 2 A7) ([#127](https://github.com/CalibraFacil/calibrafacil/issues/127)) ([9795a7d](https://github.com/CalibraFacil/calibrafacil/commit/9795a7d3507a73775dfd72f52e34538b65f952bf))
* **web:** switching laboratory or unit drops the previous scope's cached data; one effects map per job event (roadmap 2 F2) ([#156](https://github.com/CalibraFacil/calibrafacil/issues/156)) ([51720c8](https://github.com/CalibraFacil/calibrafacil/commit/51720c8600ca1c5b4306d675c7a80531e5d7b2af))
* **web:** the execute screen never shows stale server results as "Oficial" (roadmap 2 F1) ([#170](https://github.com/CalibraFacil/calibrafacil/issues/170)) ([290bf59](https://github.com/CalibraFacil/calibrafacil/commit/290bf59a0075324eed406a1fdb8f08663d9d6cc1))


### Documentation

* **deploy:** upgrade notes for 0.4.0; Compose drives the app-connection timeouts from DB_APP_* ([#171](https://github.com/CalibraFacil/calibrafacil/issues/171)) ([3d53b22](https://github.com/CalibraFacil/calibrafacil/commit/3d53b22c97e33875d697f36a02643b9c67125aa9))
* **ops:** move the DEPLOYMENT.md runbooks to docs/operations (roadmap 2 G5) ([#162](https://github.com/CalibraFacil/calibrafacil/issues/162)) ([da6eb66](https://github.com/CalibraFacil/calibrafacil/commit/da6eb66e983bc98a70ecf3e29044fdf773ed3f7e))

## [0.3.0](https://github.com/CalibraFacil/calibrafacil/compare/v0.2.0...v0.3.0) (2026-10-26)


### Features

* **api:** typed domain errors with stable codes, mapped once ([#70](https://github.com/CalibraFacil/calibrafacil/issues/70)) ([25649d6](https://github.com/CalibraFacil/calibrafacil/commit/25649d62a6bf8b9d247455dae157558173bf088a))
* **certificates:** freeze certificate_input at approval; the worker renders only from it (P2-5) ([#96](https://github.com/CalibraFacil/calibrafacil/issues/96)) ([0f9462e](https://github.com/CalibraFacil/calibrafacil/commit/0f9462e5390d108163abc5d611b9ba39d6b12ead))
* **config:** one validated configuration module per runtime, failing fast at start-up ([#82](https://github.com/CalibraFacil/calibrafacil/issues/82)) ([00b266d](https://github.com/CalibraFacil/calibrafacil/commit/00b266d97a7bee98d919afaa3a4207f60301ff8f))
* **contracts:** typed contracts for standards, limits, job create, the portal and desktop parity (P2-15) ([#95](https://github.com/CalibraFacil/calibrafacil/issues/95)) ([12d4bfa](https://github.com/CalibraFacil/calibrafacil/commit/12d4bfa06bf02afee0ce4a5f9956bd4ee54b20b3))
* **db:** database-level guard on calibration_job status transitions, generated from JOB_TRANSITIONS (P2-6) ([#94](https://github.com/CalibraFacil/calibrafacil/issues/94)) ([169fc63](https://github.com/CalibraFacil/calibrafacil/commit/169fc6394bbade1b5310849f6e0fef19b8991ab9))
* **db:** freeze approved jobs and make evidence append-only in Postgres ([ec10e30](https://github.com/CalibraFacil/calibrafacil/commit/ec10e30fa354ddfd2248b9c1844779ca1575300b))
* **db:** freeze approved jobs and make evidence append-only in Postgres ([bd59caf](https://github.com/CalibraFacil/calibrafacil/commit/bd59caf857e4c2ff0d42955e64420b4d9aa24c7c))
* **db:** org-bound forOrg handle, raw-db ratchet in routes, portal fully migrated (P2-2 slice 1) ([#98](https://github.com/CalibraFacil/calibrafacil/issues/98)) ([2737c22](https://github.com/CalibraFacil/calibrafacil/commit/2737c22a2bf78f86cdb2123c8f94e9314da7cada))
* **db:** organization_id on every tenant table with composite tenant keys (P2-1) ([#87](https://github.com/CalibraFacil/calibrafacil/issues/87)) ([137bf2a](https://github.com/CalibraFacil/calibrafacil/commit/137bf2a1cdedf370bddd604983b66d6266892fa2))
* **db:** row-level security in shadow mode for a calibra_app role; owner unaffected (P2-3) ([#105](https://github.com/CalibraFacil/calibrafacil/issues/105)) ([8678e16](https://github.com/CalibraFacil/calibrafacil/commit/8678e1616d7ce8c0949205bda315f51cc20ca536))
* **desktop:** enforce calibration location and phase justification at submit offline and at sync (P1-12) ([#93](https://github.com/CalibraFacil/calibrafacil/issues/93)) ([298a8a1](https://github.com/CalibraFacil/calibrafacil/commit/298a8a1e835873df4f629f6e5f2def5f54fb8261))
* **jobs:** draft saves keep a saved standard that went stale, with a warning; submit stays the gate (P1-11) ([#92](https://github.com/CalibraFacil/calibrafacil/issues/92)) ([fbd5220](https://github.com/CalibraFacil/calibrafacil/commit/fbd5220974fb5f2c04e6e32e346ca325151ec195))
* **jobs:** one submit/execute command for cloud, public API and desktop sync ([#81](https://github.com/CalibraFacil/calibrafacil/issues/81)) ([469d56a](https://github.com/CalibraFacil/calibrafacil/commit/469d56ac6794c1142793981128376a7e2d21d4d1))
* **jobs:** reject, cancel, assign, edit and amend as commands; no route writes jobs directly ([#83](https://github.com/CalibraFacil/calibrafacil/issues/83)) ([fc37bd8](https://github.com/CalibraFacil/calibrafacil/commit/fc37bd803f222042a4a9d50c4fa1a03a4ff9bb45))
* **math-engine:** pin the engine version to a source hash and reproduce the EA-4/02 examples ([db54bde](https://github.com/CalibraFacil/calibrafacil/commit/db54bde0f687ed6b69c59a355bc09d8c32a31508))
* **math-engine:** pin the engine version to a source hash and reproduce the EA-4/02 examples ([4187712](https://github.com/CalibraFacil/calibrafacil/commit/4187712b536559262513e29576fca360351c1ac6))
* retain regulated records (no cascade into evidence, soft-deleted labs, retention policy, purge job off by default) ([#75](https://github.com/CalibraFacil/calibrafacil/issues/75)) ([a2c34b2](https://github.com/CalibraFacil/calibrafacil/commit/a2c34b2c8745be23dab52f16b8214ddab113c69c))
* **rls:** calibration jobs run in org-scoped transactions (P2-18f) ([#118](https://github.com/CalibraFacil/calibrafacil/issues/118)) ([6be8edd](https://github.com/CalibraFacil/calibrafacil/commit/6be8edd9fd2d6917add51cc051ea9f1d86df6e43))
* **rls:** client portal runs in org-scoped transactions (P2-18a) ([#110](https://github.com/CalibraFacil/calibrafacil/issues/110)) ([e326716](https://github.com/CalibraFacil/calibrafacil/commit/e326716e60eb2de4a2a8591508d33ea573fa51e1))
* **rls:** desktop sync runs in org-scoped transactions (P2-18i) ([#122](https://github.com/CalibraFacil/calibrafacil/issues/122)) ([b4a961d](https://github.com/CalibraFacil/calibrafacil/commit/b4a961dbec198c144ed2ded2ef274fd03e390124))
* **rls:** enforce row-level security by default; app runs as calibra_app (P2-18k) ([#124](https://github.com/CalibraFacil/calibrafacil/issues/124)) ([893e01b](https://github.com/CalibraFacil/calibrafacil/commit/893e01bf42c06dac64611fa73a8a48ca5e29572e))
* **rls:** integrations, public API, API keys, webhooks and notifications run in org-scoped transactions (P2-18h) ([#117](https://github.com/CalibraFacil/calibrafacil/issues/117)) ([deb6752](https://github.com/CalibraFacil/calibrafacil/commit/deb67526f7119b3c5f4c41d35b66b7081db83957))
* **rls:** master data runs in org-scoped transactions (P2-18c) ([#112](https://github.com/CalibraFacil/calibrafacil/issues/112)) ([026e4ad](https://github.com/CalibraFacil/calibrafacil/commit/026e4ad79d01259c0a858315b8bec9d88c38aed7))
* **rls:** NC/CAPA, dashboard, reports and signing run in org-scoped transactions (P2-18e) ([#115](https://github.com/CalibraFacil/calibrafacil/issues/115)) ([5de7cb1](https://github.com/CalibraFacil/calibrafacil/commit/5de7cb17d52ea4d1007235f19210fee4eb629c4b))
* **rls:** pre-org identity, platform sweeps, worker handlers and CLI on explicit paths (P2-18j) ([#121](https://github.com/CalibraFacil/calibrafacil/issues/121)) ([f33aed0](https://github.com/CalibraFacil/calibrafacil/commit/f33aed08752584c591e648d013aec6decb8f405b))
* **rls:** quality records run in org-scoped transactions (P2-18d) ([#113](https://github.com/CalibraFacil/calibrafacil/issues/113)) ([2dd8128](https://github.com/CalibraFacil/calibrafacil/commit/2dd81289a8adf727cbcd0badff9ad74cee0864df))
* **rls:** service orders and finance run in org-scoped transactions (P2-18g) ([#114](https://github.com/CalibraFacil/calibrafacil/issues/114)) ([ee802b7](https://github.com/CalibraFacil/calibrafacil/commit/ee802b7b7bd1027bf21f9b868a11977a26af99c7))
* **sync:** commit-ordered change log with tombstones and a paged resumable bootstrap (P2-4b) ([#104](https://github.com/CalibraFacil/calibrafacil/issues/104)) ([479d7b0](https://github.com/CalibraFacil/calibrafacil/commit/479d7b0fca013c25698d284c50e254e43b7b659e))
* **sync:** typed versioned protocol, one transaction per event, stale-base conflicts, minimum desktop version (P2-4a) ([#99](https://github.com/CalibraFacil/calibrafacil/issues/99)) ([881c9f8](https://github.com/CalibraFacil/calibrafacil/commit/881c9f8f51983d75b41f63e5d4795c6208b5acca))
* typed and validated API contracts for jobs and the portal overview ([#79](https://github.com/CalibraFacil/calibrafacil/issues/79)) ([1a8346b](https://github.com/CalibraFacil/calibrafacil/commit/1a8346b8696066cd099950a8867f35a5a65c6c2c))
* **web,portal:** route error boundaries, a parallel portal startup and stable paginated lists ([#69](https://github.com/CalibraFacil/calibrafacil/issues/69)) ([d80d3bd](https://github.com/CalibraFacil/calibrafacil/commit/d80d3bdc80e3f6abfd924a74828b512a1609ced0))


### Bug fixes

* **api:** check request-supplied ids against the caller's organization ([2506827](https://github.com/CalibraFacil/calibrafacil/commit/25068276604a346f35e6af43b287bfedff49ba26))
* **api:** check request-supplied ids against the caller's organization ([56d672e](https://github.com/CalibraFacil/calibrafacil/commit/56d672ea63dec8dcb1fc34e396fab848a8698d08))
* **api:** guard every job status change with a compare-and-set ([fe311b7](https://github.com/CalibraFacil/calibrafacil/commit/fe311b79a38fec5649ea813c565dc497c8b27803))
* **api:** guard every job status change with a compare-and-set ([a953d77](https://github.com/CalibraFacil/calibrafacil/commit/a953d770ec9e515d7c894a95e5cf5519ae1c1296))
* **api:** require the organization admin to change certificate numbering and the scope guard ([59762f6](https://github.com/CalibraFacil/calibrafacil/commit/59762f61cbe8b2715ab2f48e1ff67520c0d1f388))
* **api:** require the organization admin to change certificate numbering and the scope guard ([f434726](https://github.com/CalibraFacil/calibrafacil/commit/f434726762aa28cfa4e72f5eb8c02bb53e078f16))
* **api:** send every approval through one approveJob policy ([31c0109](https://github.com/CalibraFacil/calibrafacil/commit/31c0109788c53c187125bfb5f811e42b3dea237d))
* **api:** send every approval through one approveJob policy ([b9c0726](https://github.com/CalibraFacil/calibrafacil/commit/b9c0726fa1b5933fc0a41d51bb6f395a3b59ed6c))
* cash forecast counts order-less documents, quote PDF route, first-click OOT ack in the app (Q34–Q36) ([#116](https://github.com/CalibraFacil/calibrafacil/issues/116)) ([a584d20](https://github.com/CalibraFacil/calibrafacil/commit/a584d209623e89bd66f562e6a4d640d0e3a4883c))
* **deps:** electron 42.11.18 and vitest 4.1.12 for the open Dependabot alerts ([#108](https://github.com/CalibraFacil/calibrafacil/issues/108)) ([c59be79](https://github.com/CalibraFacil/calibrafacil/commit/c59be79592abce4d12f5c984b2e4e9e42575d7b4))
* **deps:** next 16.4.2 for the critical RCE advisories (GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr) ([#97](https://github.com/CalibraFacil/calibrafacil/issues/97)) ([fe8f7ea](https://github.com/CalibraFacil/calibrafacil/commit/fe8f7ea80e3714c12c99aa7407005b4cf4b7d992))
* **deps:** nodemailer 10.2.1, fast-uri 3.1.9, serialize-javascript 7.1.4, undici 7.30.1 in the services ([#125](https://github.com/CalibraFacil/calibrafacil/issues/125)) ([3aeb047](https://github.com/CalibraFacil/calibrafacil/commit/3aeb0479f0c00e10cbcd2b386739651d0ac82019))
* **deps:** patch vite, launch-editor and http-cache-semantics advisories ([fa09389](https://github.com/CalibraFacil/calibrafacil/commit/fa093898889df58eb23684605e7f458976665d47))
* **deps:** patch vite, launch-editor and http-cache-semantics advisories ([8f27686](https://github.com/CalibraFacil/calibrafacil/commit/8f27686cda457c21b8e3ebb5673eee35328beb34))
* **deps:** zod 4.6.7 and undici 7.30.1 for two high advisories ([#119](https://github.com/CalibraFacil/calibrafacil/issues/119)) ([be5b58d](https://github.com/CalibraFacil/calibrafacil/commit/be5b58d218110794c5eaab5dc03aafe4f574d862))
* **desktop:** permanently refused outbox events leave the push queue instead of starving it ([#86](https://github.com/CalibraFacil/calibrafacil/issues/86)) ([6e8f44a](https://github.com/CalibraFacil/calibrafacil/commit/6e8f44a36653f05f61661ae05eadccaf3dc24c7a))
* **portal:** scope the query cache to the active client organization ([#63](https://github.com/CalibraFacil/calibrafacil/issues/63)) ([5d0de43](https://github.com/CalibraFacil/calibrafacil/commit/5d0de435366b2afdc705463f29f274accf292fd2))
* **public-api:** v2 consolidated reports, and idempotency records commit with their mutation (Q37, Q38) ([#120](https://github.com/CalibraFacil/calibrafacil/issues/120)) ([f437a8e](https://github.com/CalibraFacil/calibrafacil/commit/f437a8ec54f9a21dcbc8a1de8e6f6b78729a59e4))
* **queue:** dead-letter crashed jobs and reject certificates stuck in generation ([#61](https://github.com/CalibraFacil/calibrafacil/issues/61)) ([d6a470e](https://github.com/CalibraFacil/calibrafacil/commit/d6a470ee398eadd5d5cb64b6a509926697e4d463))
* **queue:** fence job settlement by lease and enforce receipts by default ([#65](https://github.com/CalibraFacil/calibrafacil/issues/65)) ([0cdec29](https://github.com/CalibraFacil/calibrafacil/commit/0cdec29e62182cd744222522ba633e379af8b6fc))
* remove the path that published desktop-rendered PDFs as issued certificates ([#68](https://github.com/CalibraFacil/calibrafacil/issues/68)) ([ad686b5](https://github.com/CalibraFacil/calibrafacil/commit/ad686b5ca53b96ec3a737abc794d7ef4fc8bf987))
* show calendar dates as São Paulo days across web, portal, API and PDFs ([a62e982](https://github.com/CalibraFacil/calibrafacil/commit/a62e98257b65483f133f9120924b85639c35bf1b))
* show calendar dates as São Paulo days across web, portal, API and PDFs ([296ade1](https://github.com/CalibraFacil/calibrafacil/commit/296ade114096ae60a923afeae7a7354659eb2efc))
* **signing:** configured RFC 3161 time-stamping reaches the worker on every path ([#84](https://github.com/CalibraFacil/calibrafacil/issues/84)) ([6da73b0](https://github.com/CalibraFacil/calibrafacil/commit/6da73b0c218441895c413add1167c6df937f1703))
* store calendar dates as Postgres dates and judge standards on the performed day ([#62](https://github.com/CalibraFacil/calibrafacil/issues/62)) ([8c9d8ac](https://github.com/CalibraFacil/calibrafacil/commit/8c9d8ac4b65f36693add9c1a37ab58fe5489fa94))
* **sync:** stop the pull cursor skipping rows and reject unknown operations ([f62542d](https://github.com/CalibraFacil/calibrafacil/commit/f62542d6b3bafe5467fbef519f7136bc6f8ed4da))
* **sync:** stop the pull cursor skipping rows and reject unknown operations ([e3a66a9](https://github.com/CalibraFacil/calibrafacil/commit/e3a66a9623abc45fe410c18a14f2bb5af90a6689))
* **web:** protect unsaved readings on the calibration execution page ([#67](https://github.com/CalibraFacil/calibrafacil/issues/67)) ([7ee79a4](https://github.com/CalibraFacil/calibrafacil/commit/7ee79a4e3f1acae3fe8ad2e916b865da203fa272))
* **web:** read expiry and report-month dates in the lab's time zone ([0bef642](https://github.com/CalibraFacil/calibrafacil/commit/0bef64242543ca914bcbb06e0fc6d57b9775880e))
* **web:** read expiry and report-month dates in the lab's time zone ([0325c3d](https://github.com/CalibraFacil/calibrafacil/commit/0325c3d8f31ea3b8b53ac46be0e461afd7fcab85))


### Performance

* split the web/portal bundles and budget the initial graph ([#64](https://github.com/CalibraFacil/calibrafacil/issues/64)) ([2df8ee1](https://github.com/CalibraFacil/calibrafacil/commit/2df8ee116b7d83b9dd29544a18751895ba17eda5))

## [0.2.0](https://github.com/CalibraFacil/calibrafacil/compare/v0.1.1...v0.2.0) (2026-10-07)


### Features

* connect Conta Azul with the laboratory's own application ([#40](https://github.com/CalibraFacil/calibrafacil/issues/40)) ([cb53d5f](https://github.com/CalibraFacil/calibrafacil/commit/cb53d5fe9c50e3145e3f480420620ddd87d8ad65))


### Bug fixes

* **deps:** remove the packages behind the open security alerts ([#41](https://github.com/CalibraFacil/calibrafacil/issues/41)) ([181f04a](https://github.com/CalibraFacil/calibrafacil/commit/181f04ab2be8f3ad8d692a9bd208f8ae6ee8f084))

## [0.1.1](https://github.com/CalibraFacil/calibrafacil/compare/v0.1.0...v0.1.1) (2026-10-07)


### Bug fixes

* **deps:** patch the open security advisories ([#36](https://github.com/CalibraFacil/calibrafacil/issues/36)) ([4a96999](https://github.com/CalibraFacil/calibrafacil/commit/4a969993e43b8baf082c356410a42d418485523f))
* **desktop:** name the repository for the update feed ([b9822f6](https://github.com/CalibraFacil/calibrafacil/commit/b9822f697199b57c565de5f4bdb8ee8bd7143a93))

## 0.1.0 (2026-10-07)


### Features

* **api:** add init and create-lab commands for new installs ([d4fd317](https://github.com/CalibraFacil/calibrafacil/commit/d4fd317819a5a877d33912dbbb82b35cce1f4f1c))
* **api:** fill the demo laboratory with sample work ([4f6307c](https://github.com/CalibraFacil/calibrafacil/commit/4f6307c5e7e8b0deefcf6966aca037f20337ab8d))
* **api:** let the demo customers sign in to the portal ([88aa445](https://github.com/CalibraFacil/calibrafacil/commit/88aa4456af1501d54e99182fb7e2440b1512ed53))
* **api:** run the scheduled jobs in-process with CRON_SCHEDULER=internal ([ee5a3f4](https://github.com/CalibraFacil/calibrafacil/commit/ee5a3f4d6609ee5a9845705c1ff2e82b79aa9f22))
* **deploy:** self-host on one server with Docker Compose ([80889b6](https://github.com/CalibraFacil/calibrafacil/commit/80889b6d112b2a846880e869afa74a91ae05e2b4))
* **email:** send over SMTP as well as the Resend API ([7cf7193](https://github.com/CalibraFacil/calibrafacil/commit/7cf7193b7da1747aceddb661d77f969126ef80f8))
* **site:** show the whole dashboard in a lit, nested frame ([cead574](https://github.com/CalibraFacil/calibrafacil/commit/cead57452fb2b96f87092e18b3a97de57cee0713))
* **web,portal:** read deployment settings when the image starts ([3339faa](https://github.com/CalibraFacil/calibrafacil/commit/3339faa466d8e2527cea0a15647fe9745931199a))
* **web:** point new labs at the right controls with a guided tour ([e0c2035](https://github.com/CalibraFacil/calibrafacil/commit/e0c203568a8a62c2eb3cb59f258d13df18207f40))


### Bug fixes

* **deps:** patch the seroval, sharp and source-map-js advisories ([917f00c](https://github.com/CalibraFacil/calibrafacil/commit/917f00cf43eeb349c9aba90b269de47c9a187ea6))
* **desktop:** build the usb module with C++17 ([01070ce](https://github.com/CalibraFacil/calibrafacil/commit/01070ce4f2e31e399221c95aba68209060f49928))
* **documents:** render document titles as a single string ([ba50561](https://github.com/CalibraFacil/calibrafacil/commit/ba50561080f87a6b8ee7590a24242f0e921de7df))
* **web,portal,docs:** stop loading Vercel Analytics ([5639475](https://github.com/CalibraFacil/calibrafacil/commit/5639475444902504554eec05b6e633ba7e4a65e6))


### Documentation

* **contributing:** mention the dev container, CI tiers and releases ([852cb63](https://github.com/CalibraFacil/calibrafacil/commit/852cb639b72eca91bc5a6d778b58e094f1e63382))
* publish the documentation at calibrafacil.com/docs ([b5df65f](https://github.com/CalibraFacil/calibrafacil/commit/b5df65f15642387f070ffc9d5c78503684d342ff))
* start the changelog that release-please fills ([39c8c8e](https://github.com/CalibraFacil/calibrafacil/commit/39c8c8e1d4c1ebf0310693f6824511c5b769e202))
