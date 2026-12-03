/** Theme classes (light, ui-chaos, ui-waige, data-accent) are set on <body>
 *  and override the tokens there, so tokens must be read from body — reading
 *  <html> only ever sees the :root dark defaults. */
export function cssVar(name: string): string {
  return getComputedStyle(document.body)
    .getPropertyValue(name)
    .trim()
}
