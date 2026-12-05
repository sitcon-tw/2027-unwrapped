// Resolve hook: lets plain Node (24+, type stripping) run the workspace TypeScript sources,
// whose relative imports omit the `.ts` extension (they are written for bundlers).
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context)
  } catch (e) {
    if (e?.code !== 'ERR_MODULE_NOT_FOUND' || !/^\.{1,2}\//.test(specifier)) throw e
    for (const suffix of ['.ts', '/index.ts']) {
      try {
        return await next(specifier + suffix, context)
      } catch {
        // try the next suffix
      }
    }
    throw e
  }
}
