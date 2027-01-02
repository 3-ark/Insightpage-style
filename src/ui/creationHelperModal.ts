import { App, MarkdownView, Modal } from "obsidian";
import type Renderer from "../chartRenderer"
import { getPrimaryChartLanguage, type ChartPluginSettings } from "../constants/settingsConstants";

interface SvelteRuntime {
	mount(component: unknown, options: { target: HTMLElement; props: Record<string, unknown> }): unknown;
	unmount(component: unknown): unknown;
}

interface HelperModalModule {
	default?: unknown;
}

let svelteRuntimePromise: Promise<SvelteRuntime> | null = null;
function getSvelteRuntime(): Promise<SvelteRuntime> {
	if (!svelteRuntimePromise) {
		svelteRuntimePromise = import('svelte').then((runtime) => runtime);
	}
	return svelteRuntimePromise;
}

let helperModalPromise: Promise<unknown> | null = null;
function getHelperModal(): Promise<unknown> {
	if (!helperModalPromise) {
		helperModalPromise = import('./HelperModal.svelte').then((loaded) => {
			const module = loaded as HelperModalModule;
			return module.default ?? loaded;
		});
	}
	return helperModalPromise;
}

export class CreationHelperModal extends Modal {
	view: MarkdownView;
	settings: ChartPluginSettings;
	renderer: Renderer;
	component: unknown = null;
	private openGeneration = 0;
	private svelteRuntime: SvelteRuntime | null = null;

	constructor(app: App, view: MarkdownView, settings: ChartPluginSettings, renderer: Renderer) {
		super(app);
		this.settings = settings;
		this.view = view;
		this.renderer = renderer;
	}

	async onOpen() {
		const openGeneration = ++this.openGeneration;
		const { contentEl, view, renderer} = this;
		contentEl.empty();
		try {
			const [svelte, HelperModal] = await Promise.all([
				getSvelteRuntime(),
				getHelperModal(),
			]);
			if (openGeneration !== this.openGeneration) return;
			this.svelteRuntime = svelte;
			this.component = svelte.mount(HelperModal, {
				target: contentEl,
				props: {
					editor: view.editor,
					renderer,
					chartLanguage: getPrimaryChartLanguage(this.settings),
					onclose: () => this.close()
				}
			});
		} catch (error) {
			console.error('Failed to load the chart creation helper', error);
			if (openGeneration === this.openGeneration) {
				contentEl.setText('Unable to load the chart creation helper.');
			}
		}
	}

	onClose() {
		this.openGeneration++;
		if (this.component && this.svelteRuntime) {
			this.svelteRuntime.unmount(this.component);
			this.component = null;
		}
		this.svelteRuntime = null;
		const { contentEl } = this;
		contentEl.empty();
	}
}
