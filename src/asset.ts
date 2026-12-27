// Static hosting, GitHub Pages subpaths and a relocatable single-file build.
declare global {
  interface Window {
    __beilunAsset?: (path: string) => string
  }
}
export function asset(path: string) {
  return window.__beilunAsset?.(path.split('?')[0]) ?? import.meta.env.BASE_URL + path
}
