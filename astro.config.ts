import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import icon from 'astro-icon';
import { defineConfig } from 'astro/config';
import { iconNames } from './src/components/Icon/icons';

export default defineConfig({
  site: 'https://pavo.example.com',

  integrations: [mdx(), sitemap(), icon({
      // 自备品牌标（deepseek 之类）放这里，文件名即图标名
      iconDir: 'src/assets/icons',
      include: { lucide: [...iconNames] },
    })],

  vite: {
    plugins: [tailwindcss()],
  },

  markdown: {
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      wrap: true,
    },
  },

  image: {
    service: { entrypoint: 'astro/assets/services/sharp' },
  },

  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },

  build: {
    inlineStylesheets: 'auto',
  },
});
