/** Gold is the gut's wall lit by its L cells. Food is plant green and cream, so that the two never mix. */
const prefersDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

export function palette(dark = prefersDark()) {
  return dark
    ? { paper: '#17130f', inside: '#2a1f1a', wall: '#8a675c', awake: '#ffc53d', microbe: '#3fd6c0', stool: '#8c5a2e', bread: '#ecd09a', husk: '#8fae62', cell: '#4d6138', starch: '#e6ecc0', milled: '#efe9d2', ink: '#f2eee8' }
    : { paper: '#fbf7f1', inside: '#f3e2d8', wall: '#b98d7e', awake: '#e29400', microbe: '#00796b', stool: '#7a4a26', bread: '#c99a55', husk: '#557536', cell: '#b5c98a', starch: '#5c6b2c', milled: '#8b8a55', ink: '#1d1b19' };
}
export type Palette = ReturnType<typeof palette>;
