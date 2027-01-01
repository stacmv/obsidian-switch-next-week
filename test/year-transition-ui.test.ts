import { afterEach, describe, expect, it } from "vitest";
import {
	createInitialDecision,
	getWizardTitle,
	parseAddedTasks,
	shouldPreventWizardClose,
	YearTransitionWizard,
} from "../src/year-transition-ui";

class StubElement {
	children: StubElement[] = [];
	className = "";
	classList = { add: (_name: string) => undefined };
	textContent = "";
	value = "";
	type = "";
	name = "";
	checked = false;
	disabled = false;
	placeholder = "";
	attributes = new Map<string, string>();
	listeners = new Map<string, Array<() => void>>();

	constructor(readonly tagName: string) {}

	append(...nodes: StubElement[]): void {
		this.children.push(...nodes);
	}

	replaceChildren(...nodes: StubElement[]): void {
		this.children = nodes;
	}

	addEventListener(type: string, listener: () => void): void {
		this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
	}

	setAttribute(name: string, value: string): void {
		this.attributes.set(name, value);
	}

	click(): void {
		for (const listener of this.listeners.get("click") ?? []) listener();
	}

	queryAll(tag: string): StubElement[] {
		return [
			...(this.tagName === tag ? [this] : []),
			...this.children.flatMap((child) => child.queryAll(tag)),
		];
	}
}

const originalDocument = globalThis.document;
const stubDocument = {
	createElement: (tag: string) => new StubElement(tag),
	createTextNode: (text: string) => Object.assign(new StubElement("#text"), { textContent: text }),
} as unknown as Document;

afterEach(() => {
	Object.defineProperty(globalThis, "document", { configurable: true, value: originalDocument });
});

describe("year transition decisions", () => {
	it("keeps every existing task by default", () => {
		const decision = createInitialDecision(["week-task", "backlog-task"]);
		expect(decision).toEqual({
			action: "keep",
			keep: ["week-task", "backlog-task"],
			add: [],
		});
		decision.keep.pop();
		expect(createInitialDecision(["week-task", "backlog-task"]).keep).toHaveLength(2);
	});

	it("parses new tasks one per non-empty trimmed line", () => {
		expect(parseAddedTasks(" first task \n\nsecond task\n ")).toEqual(["first task", "second task"]);
	});

	it("uses distinct copy for year transition and standalone backlog review", () => {
		expect(getWizardTitle("year", 2026)).toBe("Закрытие 2026 года");
		expect(getWizardTitle("review", 2026)).toBe("Ревизия бэклога");
		expect(getWizardTitle("preview", 2026)).toBe("Предпросмотр перехода 2026 года");
	});

	it("blocks modal close only while commit is writing", () => {
		expect(shouldPreventWizardClose(true)).toBe(true);
		expect(shouldPreventWizardClose(false)).toBe(false);
	});

	it("renders readable preview sections and enables a ready commit", () => {
		Object.defineProperty(globalThis, "document", { configurable: true, value: stubDocument });
		const root = new StubElement("div");
		const wizard = new YearTransitionWizard(root as unknown as HTMLElement, {
			mode: "year",
			year: 2026,
			spheres: [],
			ready: true,
			preview: async () => ({ summary: "", weekText: "", backlogText: "" }),
			commit: async () => "done",
			cancel: () => undefined,
		});
		(wizard as unknown as { previewResult: unknown }).previewResult = {
			summary: "Итоги:\n2 проекта\n3 задачи",
			weekText: "# Неделя\n\n- задача",
			backlogText: "# Бэклог\n\n- задача",
		};
		wizard.render();
		expect(root.queryAll("p").some((node) => node.textContent === "Итоги:\n2 проекта\n3 задачи")).toBe(true);
		expect(root.queryAll("details")).toHaveLength(3);
		expect(root.queryAll("pre")).toHaveLength(3);
		const commit = root.queryAll("button").find((button) => button.textContent === "Подтвердить и выполнить");
		expect(commit?.disabled).toBe(false);
	});

	it("explains readonly mode and adds a working close button after commit", async () => {
		Object.defineProperty(globalThis, "document", { configurable: true, value: stubDocument });
		const root = new StubElement("div");
		let cancelled = false;
		const wizard = new YearTransitionWizard(root as unknown as HTMLElement, {
			mode: "year",
			year: 2026,
			spheres: [],
			ready: false,
			preview: async () => ({ summary: "", weekText: "", backlogText: "" }),
			commit: async () => "done",
			cancel: () => { cancelled = true; },
		});
		(wizard as unknown as { previewResult: unknown }).previewResult = {
			summary: "Итоги",
			weekText: "Неделя",
			backlogText: "Бэклог",
		};
		wizard.render();
		expect(root.queryAll("p").some((node) => node.textContent.includes("только для чтения"))).toBe(true);
		(wizard as unknown as { options: { ready: boolean } }).options.ready = true;
		wizard.render();
		root.queryAll("button").find((button) => button.textContent === "Подтвердить и выполнить")?.click();
		await Promise.resolve();
		await Promise.resolve();
		const close = root.queryAll("button").find((button) => button.textContent === "Закрыть");
		expect(close).toBeDefined();
		close?.click();
		expect(cancelled).toBe(true);
	});

	it("shows commit failures and locks navigation while writing", async () => {
		Object.defineProperty(globalThis, "document", { configurable: true, value: stubDocument });
		const root = new StubElement("div");
		let finishCommit!: () => void;
		const wizard = new YearTransitionWizard(root as unknown as HTMLElement, {
			mode: "year",
			year: 2026,
			spheres: [],
			ready: true,
			preview: async () => ({ summary: "", weekText: "", backlogText: "" }),
			commit: () => new Promise((_resolve, reject) => {
				finishCommit = () => reject(new Error("Не удалось записать"));
			}),
			cancel: () => undefined,
		});
		(wizard as unknown as { previewResult: unknown }).previewResult = {
			summary: "Итоги",
			weekText: "Неделя",
			backlogText: "Бэклог",
		};
		wizard.render();
		root.queryAll("button").find((button) => button.textContent === "Подтвердить и выполнить")?.click();
		const back = root.queryAll("button").find((button) => button.textContent === "Назад");
		expect(back?.disabled).toBe(true);
		finishCommit();
		await Promise.resolve();
		await Promise.resolve();
		expect(root.queryAll("p").some((node) => node.textContent === "Не удалось записать")).toBe(true);
	});
});
