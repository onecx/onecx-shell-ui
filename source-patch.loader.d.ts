/** The loader is plain JavaScript because the bundlers load it as it is. */
declare const sourcePatchLoader: (
  this: { resourcePath?: string; callback: (error: Error | null, source: string, sourceMap?: object) => void },
  source: string,
  sourceMap?: object
) => void
export = sourcePatchLoader
