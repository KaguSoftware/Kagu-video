/** The two workspaces (the script editor and the video editor) run 1440px wide; every other page reads in a 1240px column. The header and stepper follow the page so their edges line up with it. */
export const isWide = (pathname: string | null) => /^\/p\/[^/]+\/(script|editor)\/?$/.test(pathname ?? "");
export const wrap = (pathname: string | null) => (isWide(pathname) ? "max-w-[1440px]" : "max-w-[1240px]");
