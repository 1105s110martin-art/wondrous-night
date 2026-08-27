import { defineConfig } from 'vite';

function resolveBase() {
  const repository = process.env.GITHUB_REPOSITORY?.split('/').pop();
  return repository ? `/${repository}/` : '/';
}

export default defineConfig({
  base: resolveBase(),
});
