import esbuild from "esbuild";
import sveltePlugin from "esbuild-svelte";
import process from "process";


esbuild.build({
    entryPoints: ['src/main.ts'],
    bundle: true,
    external: ['obsidian', 'moment', '@codemirror/state', '@codemirror/view'],
    format: 'cjs',
    minify: true,
    legalComments: "none",
    logLevel: "info",
    treeShaking: true,
    plugins: [sveltePlugin({
        compilerOptions: {
            css: 'injected',
            dev: false,
        },
    })],
    outfile: 'main.js',
}).catch(() => process.exit(1));