/**
 * Type stubs for switch-next-week CommonJS library.
 * The actual implementations are in ../switch-next-week/lib/
 */

declare module "switch-next-week/lib" {
	export class ConfigManager {
		constructor(options?: {
			weeksDir?: string;
			archiveDir?: string;
			templateFile?: string;
			backlogFile?: string;
			spheresFile?: string;
			weekEndDay?: number;
			weekEndHour?: number;
			reportAutoGenerate?: boolean;
			habitsEnabled?: boolean;
			[key: string]: unknown;
		});

		static fromEnv(): ConfigManager;
		getWeeksDir(): string;
		getBacklogPath(): string;
		getTemplatePath(): string;
		getSpheresPath(): string | undefined;
	}

	export class WeekManager {
		constructor(
			fileSystem: IFileSystem,
			config: ConfigManager,
			options?: { reportGenerator?: ((filePath: string) => Promise<unknown>) | null }
		);

		executeWeekProtocol(now: Date): Promise<WeekProtocolResult>;
		findCurrentWeekFile(weekNum: number): Promise<{ path: string; name: string; weekNum: number } | null>;
	}

	export interface YearTransitionTask {
		id: string;
		text: string;
		source: "week" | "backlog";
	}

	export interface YearTransitionProject {
		id: string;
		name: string;
		priority: number | boolean;
		paused: boolean;
		tasks: YearTransitionTask[];
	}

	export interface YearTransitionSphere {
		name: string;
		projects: YearTransitionProject[];
	}

	export interface YearTransitionDecision {
		action: "keep" | "exclude" | "review";
		keep: string[];
		add: string[];
	}

	export type YearTransitionDecisions = Record<string, YearTransitionDecision>;

	export interface YearTransitionInspection {
		status: "normal" | "year" | "resume";
		ready: boolean;
		year: number;
		summary: string;
		spheres: YearTransitionSphere[];
	}

	export interface YearTransitionPreview {
		summary: string;
		weekText: string;
		backlogText: string;
	}

	export class YearTransition {
		constructor(config: ConfigManager, fileSystem: IFileSystem);
		inspect(now?: Date): Promise<YearTransitionInspection>;
		review(): Promise<{ spheres: YearTransitionSphere[] }>;
		preview(decisions: YearTransitionDecisions): Promise<YearTransitionPreview>;
		commit(): Promise<{ summary: string }>;
		resume(): Promise<{ summary: string }>;
	}

	export interface IFileSystem {
		readFile(filePath: string): Promise<string>;
		writeFile(filePath: string, content: string): Promise<void>;
		deleteFile(filePath: string): Promise<void>;
		listFiles(dirPath: string): Promise<string[]>;
		exists(filePath: string): Promise<boolean>;
	}

	export interface WeekProtocolResult {
		success: boolean;
		messages: string[];
		filesChanged: string[];
		currentWeekFile?: string | null;
		error?: string;
	}

	export const dateUtils: {
		getISOWeekNumber(date: Date): number;
		formatDate(date: Date): string;
		getWeekDateRangeISO(year: number, weekNum: number): { start: string; end: string };
		isBeforeWeekEndTime(
			now: Date,
			weekEndDay: number,
			weekEndHour: number
		): boolean;
	};
}
