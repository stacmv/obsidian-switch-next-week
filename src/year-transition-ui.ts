import type {
	YearTransitionDecision,
	YearTransitionDecisions,
	YearTransitionPreview,
	YearTransitionSphere,
} from "switch-next-week/lib";

export interface YearTransitionWizardOptions {
	mode: "year" | "review" | "preview";
	year: number;
	summary?: string;
	spheres: YearTransitionSphere[];
	ready: boolean;
	preview(decisions: YearTransitionDecisions): Promise<YearTransitionPreview>;
	commit(): Promise<string>;
	cancel(): void;
}

export function getWizardTitle(mode: YearTransitionWizardOptions["mode"], year: number): string {
	if (mode === "review") return "Ревизия бэклога";
	if (mode === "preview") return `Предпросмотр перехода ${year} года`;
	return `Закрытие ${year} года`;
}

export function shouldPreventWizardClose(isCommitting: boolean): boolean {
	return isCommitting;
}

export function createInitialDecision(taskIds: string[]): YearTransitionDecision {
	return { action: "keep", keep: [...taskIds], add: [] };
}

export function parseAddedTasks(value: string): string[] {
	return value.split("\n").map((text) => text.trim()).filter(Boolean);
}

/**
 * DOM-only wizard. It deliberately has no Obsidian dependency so the view can
 * be reused by the MyDay integration later.
 */
export class YearTransitionWizard {
	private sphereIndex = 0;
	private confirmed = new Set<number>();
	private decisions: YearTransitionDecisions = {};
	private previewResult: YearTransitionPreview | null = null;
	private busy = false;
	private committing = false;
	private errorMessage = "";
	private successMessage = "";

	constructor(private root: HTMLElement, private options: YearTransitionWizardOptions) {}

	isCommitting(): boolean {
		return this.committing;
	}

	render(): void {
		this.root.replaceChildren();
		this.root.classList.add("snw-year-wizard");
		if (this.previewResult) {
			this.renderPreview();
			return;
		}

		const sphere = this.options.spheres[this.sphereIndex];
		this.root.append(this.el("h2", getWizardTitle(this.options.mode, this.options.year)));
		if (this.options.summary) {
			const summary = this.el("p", this.options.summary);
			summary.className = "snw-year-summary";
			this.root.append(summary);
		}
		if (this.errorMessage) {
			const error = this.el("p", this.errorMessage);
			error.className = "snw-year-error";
			this.root.append(error);
		}
		if (!sphere) {
			this.root.append(this.el("p", "Нет сфер для обработки."));
			this.renderFooter();
			return;
		}
		this.root.append(this.el("p", `Сфера ${this.sphereIndex + 1} из ${this.options.spheres.length}: ${sphere.name}`));

		for (const project of sphere.projects) {
			const card = this.el("section", "");
			card.className = "snw-year-project";
			const priority = project.priority ? "приоритетный" : "обычный";
			const heading = this.el("h3", `${project.name} · ${priority} · ${project.paused ? "на паузе" : "активен"} · ${project.tasks.length} задач`);
			card.append(heading);
			const decision = this.decisions[project.id] ?? this.defaultDecision(project.tasks.map((task) => task.id));
			this.decisions[project.id] = decision;
			const controls = this.el("div", "");
			controls.className = "snw-year-actions";
			for (const [action, label] of [["keep", "Сохранить"], ["exclude", "Исключить"], ["review", "Пересмотреть"]] as const) {
				const wrapper = this.el("label", "");
				const radio = this.el("input", "") as HTMLInputElement;
				radio.type = "radio";
				radio.name = `snw-action-${project.id}`;
				radio.value = action;
				radio.checked = decision.action === action;
				radio.addEventListener("change", () => {
					this.confirmed.delete(this.sphereIndex);
					decision.action = action;
					if (action === "keep") decision.keep = project.tasks.map((task) => task.id);
					this.render();
				});
				wrapper.append(radio, document.createTextNode(label));
				controls.append(wrapper);
			}
			card.append(controls);
			if (decision.action === "review") {
				const taskList = this.el("div", "");
				taskList.className = "snw-year-tasks";
				for (const task of project.tasks) {
					const label = this.el("label", "");
					const checkbox = this.el("input", "") as HTMLInputElement;
					checkbox.type = "checkbox";
					checkbox.checked = decision.keep.includes(task.id);
					checkbox.addEventListener("change", () => {
						this.confirmed.delete(this.sphereIndex);
						decision.keep = checkbox.checked
							? [...decision.keep, task.id]
							: decision.keep.filter((id) => id !== task.id);
					});
					label.append(checkbox, document.createTextNode(`${task.text} (${task.source})`));
					taskList.append(label);
				}
				card.append(taskList);
				const addTasks = this.el("textarea", "") as HTMLTextAreaElement;
				addTasks.className = "snw-year-add-tasks";
				addTasks.placeholder = "Новые задачи — по одной на строку";
				addTasks.value = decision.add.join("\n");
				addTasks.addEventListener("input", () => {
					this.confirmed.delete(this.sphereIndex);
					decision.add = parseAddedTasks(addTasks.value);
				});
				card.append(addTasks);
			}
			this.root.append(card);
		}

		const confirmed = this.confirmed.has(this.sphereIndex);
		const confirm = this.button(confirmed ? "Сфера подтверждена ✓" : "Подтвердить сферу", () => {
			this.confirmed.add(this.sphereIndex);
			this.render();
		});
		confirm.disabled = confirmed || this.busy;
		this.root.append(confirm);
		this.renderFooter();
	}

	private renderPreview(): void {
		const preview = this.previewResult!;
		this.root.append(this.el("h2", this.options.mode === "review" ? "Предпросмотр ревизии бэклога" : "Предпросмотр перехода"));
		const summary = this.el("p", preview.summary);
		summary.className = "snw-year-summary";
		this.root.append(summary);
		this.root.append(this.previewSection("Статистика", preview.summary));
		this.root.append(this.previewSection("План недели", preview.weekText));
		this.root.append(this.previewSection("Бэклог", preview.backlogText));
		if (!this.options.ready) {
			const readonly = this.el("p", "Режим только для чтения: изменения не будут записаны.");
			readonly.className = "snw-year-readonly";
			this.root.append(readonly);
		}
		if (this.errorMessage) {
			const error = this.el("p", this.errorMessage);
			error.className = "snw-year-error";
			error.setAttribute("role", "alert");
			this.root.append(error);
		}
		if (this.successMessage) {
			this.root.append(this.el("h2", this.options.mode === "review" ? "Ревизия сохранена" : "Переход завершён"));
			this.root.append(this.el("p", this.successMessage));
			const footer = this.el("div", "");
			footer.className = "snw-modal-buttons";
			footer.append(this.button("Закрыть", () => this.options.cancel()));
			this.root.append(footer);
			return;
		}
		const buttons = this.el("div", "");
		buttons.className = "snw-modal-buttons";
		buttons.append(
			this.button("Назад", () => { this.previewResult = null; this.render(); }, this.committing),
			this.button("Отмена", () => this.options.cancel(), this.busy),
		);
		if (this.options.ready) {
			const commitText = this.options.mode === "review" ? "Подтвердить ревизию" : "Подтвердить и выполнить";
			buttons.append(this.button(this.busy ? "Запись…" : commitText, async () => {
				this.busy = true;
				this.committing = true;
				this.render();
				try {
					this.successMessage = await this.options.commit();
				} catch (error) {
					this.errorMessage = error instanceof Error ? error.message : String(error);
				} finally {
					this.committing = false;
					this.busy = false;
				}
				this.render();
			}, this.busy));
		}
		this.root.append(buttons);
	}

	private previewSection(title: string, text: string): HTMLElement {
		const section = this.el("details", "");
		section.className = "snw-year-preview-section";
		const heading = this.el("summary", title);
		const content = this.el("pre", text);
		content.className = "snw-year-preview";
		section.append(heading, content);
		return section;
	}

	private renderFooter(): void {
		const footer = this.el("div", "");
		footer.className = "snw-modal-buttons";
		if (this.sphereIndex > 0) {
			footer.append(this.button("← Предыдущая", () => { this.sphereIndex--; this.render(); }));
		}
		if (this.sphereIndex < this.options.spheres.length - 1) {
			footer.append(this.button("Следующая →", () => { this.sphereIndex++; this.render(); }));
		}
		const canPreview = this.options.spheres.length > 0 && this.confirmed.size === this.options.spheres.length;
		footer.append(this.button("Предпросмотр", async () => {
			this.busy = true;
			this.render();
			try {
				this.previewResult = await this.options.preview(this.decisions);
				this.errorMessage = "";
			} catch (error) {
				this.errorMessage = error instanceof Error ? error.message : String(error);
			} finally {
				this.busy = false;
			}
			this.render();
		}, !canPreview || this.busy));
		footer.append(this.button("Отмена", () => this.options.cancel(), this.busy));
		this.root.append(footer);
	}

	private defaultDecision(keep: string[]): YearTransitionDecision {
		return createInitialDecision(keep);
	}

	private button(text: string, action: () => void | Promise<void>, disabled = false): HTMLButtonElement {
		const button = this.el("button", text) as HTMLButtonElement;
		button.disabled = disabled;
		button.addEventListener("click", () => { void action(); });
		return button;
	}

	private el<K extends keyof HTMLElementTagNameMap>(tag: K, text: string): HTMLElementTagNameMap[K] {
		const node = document.createElement(tag);
		if (text) node.textContent = text;
		return node;
	}
}
