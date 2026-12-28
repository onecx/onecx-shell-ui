/// <reference path="./primereact.d.ts" />

/** Nothing calls this. The import makes the build bundle, and so share, every package that `dummy.ts` lists. */
export const loadSharedPackages = () => import('./dummy')

;(window as any)['onecxPreloaders'] ??= {}
;(window as any)['onecxPreloaders']['react-19'] = true
