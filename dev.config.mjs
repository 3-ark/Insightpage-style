import esbuild from "esbuild";
import sveltePlugin from "esbuild-svelte";


const ctx = await esbuild.context({
    entryPoints: ['src/main.ts'],
    bundle: true,
    external: ['obsidian', 'moment', '@codemirror/state', '@codemirror/view'],
    format: 'cjs',
    minify: true,
    logLevel: "info",
    plugins: [sveltePlugin({
        compilerOptions: {
            css: 'injected',
            dev: true,
        },
    })],
    outfile: 'main.js',
});

await ctx.watch();