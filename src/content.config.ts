import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { photos } from './data/site';

const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    category: z.enum(['FBA', 'Strategy', 'Brand protection', 'Advertising', 'Listings', 'Expansion']),
    photo: z.enum(Object.keys(photos) as [keyof typeof photos, ...(keyof typeof photos)[]]),
    featured: z.boolean().default(false),
  }),
});

export const collections = { articles };
