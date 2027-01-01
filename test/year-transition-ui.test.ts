import { describe, expect, it } from "vitest";
import {
	createInitialDecision,
	getWizardTitle,
	parseAddedTasks,
	shouldPreventWizardClose,
} from "../src/year-transition-ui";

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
});
