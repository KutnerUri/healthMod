/** Every experiment shown on the home page. `slug` is its file name in src/pages/. */
export interface Experiment {
  slug: string;
  title: string;
  description: string;
  emoji: string;
  /** Shown with a "Work in progress" tag. */
  isDraft?: boolean;
}

export const experiments: Experiment[] = [
  {
    slug: 'nose',
    title: 'Inside the Nose',
    description: 'Turn and cut a 3D head to see where the air goes, where the sinuses are, and why we might have them.',
    emoji: '👃',
  },
  {
    slug: 'organs',
    title: 'Inside the Body',
    description: 'Watch a 3D body breathe and digest, and see what each organ does.',
    emoji: '🫀',
  },
  {
    slug: 'glp1',
    title: 'Your own GLP-1',
    description: 'Follow whole and milled chickpeas down the gut, and see how far they get and what GLP-1 does.',
    emoji: '🫘',
  },
  {
    slug: 'sugar-sim',
    title: 'Sugar Sim',
    description: 'Drink glucose, wait or fast, and watch blood sugar, insulin, glycogen and fat respond.',
    emoji: '🥤',
    isDraft: true,
  },
];
