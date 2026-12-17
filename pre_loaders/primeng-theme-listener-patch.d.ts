export interface PrimeNgSourceReplacement {
  search: string
  replace: string
}

export declare const PRIMENG_THEME_LISTENER_REPLACEMENTS: PrimeNgSourceReplacement[]
export declare function patchPrimeNgBaseComponentSource(source: string): string
