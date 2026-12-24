/** Two colors carry meaning: gold is food, teal is the body answering. */
const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;

export function palette() {
  return dark()
    ? { whole: '#f0b440', milled: '#f6dc9c', husk: '#a88a5c', blood: '#f0654a', rest: '#4f7f77', awake: '#3fd6c0', spark: '#b8fff1', wall: '#c9907c', ink: '#f2eee8' }
    : { whole: '#ad7300', milled: '#d3a94f', husk: '#7a6244', blood: '#b83a26', rest: '#7faaa2', awake: '#00796b', spark: '#3fb8a6', wall: '#b9806c', ink: '#1d1b19' };
}
export type Palette = ReturnType<typeof palette>;
