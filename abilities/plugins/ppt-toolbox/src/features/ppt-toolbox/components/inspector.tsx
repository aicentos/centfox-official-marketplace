import type { ReactNode } from "react";
import { Button } from "../../../shared/components/button";
import type { AiMode, Translate } from "../types";

export type InspectorTab = "notes" | "summary";

interface InspectorProps {
	activeTab: InspectorTab;
	aiMode: AiMode;
	t: Translate;
	onTab: (tab: InspectorTab) => void;
	onCloseAi: () => void;
	children: ReactNode;
}

export function Inspector({ activeTab, aiMode, t, onTab, onCloseAi, children }: InspectorProps) {
	return (
		<aside className="flex h-full w-[320px] shrink-0 flex-col bg-panel">
			{aiMode ? (
				<div className="mx-3 mt-3 flex h-11 shrink-0 items-center gap-2 rounded-card bg-ai-wash px-3">
					<span
						className={`icon-[lucide--${
							aiMode === "page" ? "layout-template" : aiMode === "selection" ? "crop" : "file-plus"
						}] text-[16px] text-ai`}
						aria-hidden="true"
					/>
					<span className="text-[13px] font-semibold text-ink">
						{aiMode === "page" ? t("ai.pageTitle") : aiMode === "selection" ? t("ai.selectionTitle") : t("ai.newTitle")}
					</span>
					<span className="text-[11px] text-ai-ink">{t("ai.chatAi")}</span>
					<Button
						variant="ghost"
						size="icon"
						onClick={onCloseAi}
						aria-label={t("ai.cancel")}
						title={t("ai.cancel")}
						className="ml-auto"
					>
						<span className="icon-[lucide--x] text-[15px]" aria-hidden="true" />
					</Button>
				</div>
			) : (
				<div className="mx-3 mt-3 flex shrink-0 items-center gap-1 rounded-card bg-well p-1">
					<Button
						variant="selector"
						size="auto"
						aria-pressed={activeTab === "notes"}
						onClick={() => onTab("notes")}
						className="flex flex-1 items-center justify-center gap-1.5 py-1.5"
					>
						<span
							className={`icon-[lucide--notebook-pen] text-[13px] ${activeTab === "notes" ? "text-primary-ink" : ""}`}
							aria-hidden="true"
						/>
						{t("slides.notes")}
					</Button>
					<Button
						variant="selector"
						size="auto"
						aria-pressed={activeTab === "summary"}
						onClick={() => onTab("summary")}
						className="flex flex-1 items-center justify-center gap-1.5 py-1.5"
					>
						<span
							className={`icon-[lucide--layout-list] text-[13px] ${activeTab === "summary" ? "text-primary-ink" : ""}`}
							aria-hidden="true"
						/>
						{t("summary.tab")}
					</Button>
				</div>
			)}
			<div className="flex min-h-0 flex-1 flex-col">{children}</div>
		</aside>
	);
}
