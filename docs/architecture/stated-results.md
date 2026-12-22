# Results stated by their influences

A laboratory that calibrates its own working standards in the product, and then uses them, has in
its database everything GUM-6 10.5 asks for: two working weights calibrated against the same
reference share that reference's uncertainty, so a test load made of both is not their sum in
quadrature, and the sum of their certificate uncertainties (EURAMET cg-18 7.1.2.1, "summed
arithmetically ... to account for assumed correlation", which the weight composition applies
today) is safe and can overstate. GUM-6 10.5.2 says it plainly: such a situation "is likely to
occur whenever measurement standards are calibrated in a laboratory and used in another
laboratory".

Engine contract 1.2 can state a result by its influences and take it back as an input: a quantity
of source `influences` is `y + Σ c_i·(X_i − x_i)` over elementary quantities `X_i` of the same
request, and its variance, degrees of freedom and relationships with every other quantity are
computed through them (SPEC 4.1, PROTOCOL 4.5). This document is the design that uses it across
calibrations, and records the piece built so far.

## What an influence is

An **influence** is an elementary quantity of an evaluation: one with a source of its own (a
standard uncertainty, a Type A evaluation, a distribution), never a quantity computed from
others. In a budget, each line is an influence with its estimate, its variance, its degrees of
freedom and the result's sensitivity to it.

An influence has an **identity** that outlives the calibration in which it was evaluated, and the
identity is what makes two results correlated: the engine names influences by symbol inside one
request, so the product has to give one symbol to one identity when it assembles a later
request. There are two kinds:

| Identity                     | What it is                                                                                                                       | Example                                               |
| :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------- |
| **A certificate's quantity** | the uncertainty a standard's certificate states, keyed by the certificate (standard, certificate number, issue) and the point    | the reference weight's U/k at 100 g                   |
| **A calibration's quantity** | a quantity evaluated in one calibration, keyed by the execution (job, its result fingerprint), the model, the row and the symbol | the repeatability or the rounding of that calibration |

A certificate's quantity is shared by every calibration that uses the standard under that
certificate; a calibration's quantity belongs to that calibration alone, and is shared only by the
results derived from it.

## What is stored with a calibration result (built)

Every recorded model result keeps, beside the engine's result, its **statement by influences**
(`stated` of each measurement-model result in the execution envelope, `__compiledExecution`):

- the estimate, the engine's value;
- each influence of the budget: its symbol, its kind, its estimate, its exact variance, its degrees
  of freedom, the exact sensitivity the engine reports, and as metadata its unit and label;
- the relationships declared between its influences in the request (correlations or covariances,
  resolved to numbers);
- a fingerprint, `stated-result:` and the SHA-256 of the canonical JSON of the three above without
  the metadata, so that the same result has one fingerprint in every language of the method.

These are the engine's own figures, written to 34 digits; nothing is recomputed. Taken back by the
engine (each influence as a standard source stated by its variance, with its degrees of freedom,
and the result as an `influences` source), the statement gives the result's u_c² and ν_eff exactly
(`packages/method-definition/tests/stated-result.test.ts`). Two statements that name the same
influence under one symbol carry their correlation into a later request: their difference has a
sensitivity of zero to it, their sum twice it.

The bench's budget sheet shows each line's evaluation and exact sensitivity, and the statement's
fingerprint.

**Why this piece first.** It is whole on its own (the data exists from now on, for every result,
in a form the engine accepts back), it changes no number, and the rest of the design depends on
it: a statement that was never stored cannot be used later. The cross-calibration use needs an
identity registry, a source kind in the method schema and a change to the certificate; none of it
fits whole in this stage.

## How a later method refers to it (design, not built)

1. **Identity on the way in.** The method already knows which quantity comes from a standard's
   certificate: a table column with a `standardValue` role is filled from the standard chosen for
   the point, and a model quantity reads it. The compiler records, for each such quantity, the
   identity `certificate:{standard}/{certificate}/{point}`; the evaluation passes it to the engine
   as the quantity's metadata, and it lands in the budget and in the statement. Every other
   influence gets `calibration:{job}/{model}/{row}/{symbol}`.
2. **A working standard's certificate issued by the laboratory.** When the laboratory issues a
   certificate for one of its own standards, the certificate keeps the statement of the reported
   result, as recorded.
3. **The source in a later method.** A new quantity source, "a standard's stated result", reads
   the standard's value at the point as an `influences` source over the influences of its
   statement. The evaluation adds those influences to the request, keyed by identity: two weights
   calibrated against the same reference both name `certificate:{reference}/...`, which becomes one
   symbol, so their contributions are correlated where they meet. The weight composition then
   stops summing arithmetically for such weights: their correlation is computed, not assumed.
4. **Depth.** A statement names elementary influences only, so a chain of calibrations (reference
   → working weight → balance) never nests: the working weight's statement already lists the
   reference's certificate quantity as one influence.

## Across laboratories

A certificate from another laboratory states U, k and (sometimes) ν_eff, and nothing else: it is
**one influence**, a certificate's quantity whose identity is that certificate. Two standards
calibrated by the same external laboratory against its own reference are correlated through that
reference, but the certificates do not say so; the product does not invent the correlation, and the
arithmetic sum of cg-18 7.1.2.1 stays the rule for them. Only statements the product recorded
itself carry influences below the certificate.

## What the certificate and the validation record say

- **The certificate** of a result evaluated with stated results says so in its uncertainty
  statement, by the identities of the standards whose correlation was taken into account, in every
  certificate language. A certificate the laboratory issues for its own standard does not print the
  statement (it is long and of no use to a client), but the record keeps it and the certificate's
  verification page can show it.
- **The validation record** of a method that reads stated results lists, under the quantities, the
  source "a standard's stated result" with its identity rule, and states that the linearization is
  the earlier evaluation's: the statement freezes the sensitivities at that calibration's estimates
  (GUM 5.1.2), and the second-order assessment and the Monte Carlo validation belong to the stage
  that produced the statement, not to the later one.

## What it costs

- **Storage.** A statement is one line per influence: about 200 bytes. A weighing point has eight
  influences, so 1.6 kB per point beside a budget of the same size; a 20-point calibration adds
  about 30 kB to its envelope.
- **Requests.** A later request carries every influence of every stated result it reads. The engine
  takes at most 256 quantities and 256 influences per stated result (PROTOCOL 4.1, 4.5), so a test
  load of ten weights, each with eight influences, fits (at most 81 quantities when they share the
  reference); a deep composition of many weights is what would need the limit raised.
- **Identity registry.** The certificate identities above need the standard and certificate a point
  used to be recorded per row, which the standards snapshot already holds.
- **Review.** A reviewer sees a correlation the product computed; the review screen has to show which
  identities were shared, so that it can be checked against the standards used.
