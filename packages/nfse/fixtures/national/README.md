# National API fixtures: NOT recorded from the live API

These JSON bodies were **written by hand** to exercise the client. They are not captures of the
real Sefin Nacional API: its Swagger pages need a client certificate and no public manual prints a
response body.

- The routes they answer are official (Manual dos Contribuintes, APIs do Emissor Público
  Nacional, v1.0).
- The property names (`nfseXmlGZipB64`, `chaveAcesso`, `erros[].Codigo`, `erros[].Descricao`,
  `eventos[].arquivoXml` ...) are the ones open-source clients use; see
  `src/national/wire.ts` for the list of sources and for the tolerant reader that accepts the
  variants.
- The error codes and their texts are real: they are copied from the business rules of the
  official layout (Anexo I and Anexo II, v1.02).
- The NFS-e inside `consulta-nfse.json` and `emissao-autorizada.json` is
  `../nfse-authorized.xml`, which validates against the official XSD.

`src/national/client.live.spec.ts` runs against produção restrita when credentials are set and
is the test that turns these assumptions into facts. When it first runs, replace these files with
what it records and fix `wire.ts` where they differ.
