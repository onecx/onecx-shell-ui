/** The loader is plain JavaScript because the bundlers load it as it is. */
declare const sourcePatchLoader: (this: { resourcePath?: string }, source: string) => string
export = sourcePatchLoader
