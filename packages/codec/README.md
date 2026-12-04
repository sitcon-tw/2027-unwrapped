# @unwrapped/codec

SC42 string format shared by the collector and the site:
`SC42.<version>.<base64url(deflate-raw(CBOR(payload)))>.<base64url(CRC-32)>`.
Contract: `docs/contracts/payload.md` and `payload.cddl`. Types: `src/schema.ts`. Dictionaries: `dict/`.

## Entry points

| import                     | resolves to       | API                                                           |
| -------------------------- | ----------------- | ------------------------------------------------------------- |
| `@unwrapped/codec`         | `node` condition  | `src/node.ts`: `encodeSync`, `decodeSync`, `encode`, `decode` |
|                            | `browser`/default | `src/browser.ts`: `encode`, `decode` (Compression Streams)    |
| `@unwrapped/codec/node`    | always Node       | same as above, for TS code that needs the sync API types      |
| `@unwrapped/codec/browser` | always web        | async only                                                    |

Both entries also re-export the schema, the CBOR and base64url/CRC helpers, `cleanPaste`, `findFramed`,
`frame`, `decoders` and `validatePayloadV1`.

```ts
const r = await decode(pastedText) // never throws on bad input
if (r.ok) show(r.payload)
else
  switch (r.error.kind) {
    /* see below */
  }
```

`encode`/`encodeSync` validate the payload first and throw `PayloadInvalidError` (with `issues`) or
`FramedTooLongError`.

## Decoding

1. `cleanPaste`: drop Markdown blockquote markers, `\_`/`\-` escapes, whitespace, line breaks and
   zero-width characters.
2. `findFramed`: find `SC42.` strings; the CRC is always 6 characters, so glued text after it is cut off.
3. First candidate whose CRC-32 matches wins.
4. `decoders[version]`; unknown version is an error.
5. Inflate, capped at 64 KB (Node: `maxOutputLength`; browser: streamed and cancelled once over).
6. Strict canonical CBOR decode.
7. Schema validation (`src/validate.ts`, a port of `packages/model/fixtures/validate.ts`).

| `error.kind`       | meaning                                                                 |
| ------------------ | ----------------------------------------------------------------------- |
| `not_found`        | no `SC42.` string in the paste                                          |
| `too_long`         | string over 8,000 characters (or paste over 1,000,000)                  |
| `crc_mismatch`     | a character was lost or changed; ask the user to copy again             |
| `unknown_version`  | no decoder for this version                                             |
| `decompress_limit` | inflates past 64 KB (compression bomb)                                  |
| `cbor_invalid`     | bad base64url, broken deflate stream or non-canonical CBOR (`detail`)   |
| `schema_invalid`   | breaks the schema; `path` is the first JSON pointer, `issues` lists all |

## Versions

`decoders` in `src/core.ts` keeps one entry per schema version that ever shipped. Add `decoders[2]`
for a new version; never remove an old one.

## Golden vectors

`test/vectors/<fixture>.json` pins the string the Node encoder makes for each A0 fixture. After an
intended format change, regenerate and review the diff:

```sh
SC42_UPDATE_VECTORS=1 pnpm --filter @unwrapped/codec exec vitest run test/vectors.test.ts
```

The strings depend on zlib's output; a Node upgrade that changes zlib would show up here first.
