import { useTranslation } from "@astravia-org/plugin-sdk";
import type { ReactElement } from "react";
import type { SavedPrompt } from "../../../prompts";
import { runtime } from "../../../runtime";

const STARTERS = ["plan", "review", "simple", "test", "summary", "cause"] as const;
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] gap-3";
const CARD =
	"relative flex h-32 flex-col gap-1.5 rounded-2xl bg-foreground/[0.035] p-4 text-left transition-colors hover:bg-foreground/[0.06]";

/** Suggestions for an empty library. Those already added are left out. */
export function Starters({ prompts }: { readonly prompts: readonly SavedPrompt[] }): ReactElement | null {
	const { t } = useTranslation();
	const starters = STARTERS.map((key) => ({
		key,
		title: t(`starter.${key}.title`),
		content: t(`starter.${key}.content`),
	})).filter((starter) => !prompts.some((prompt) => prompt.content === starter.content));
	if (starters.length === 0) return null;
	return (
		<section className="flex flex-col gap-3">
			<h2 className="text-[13px] font-semibold text-foreground">{t("starter.title")}</h2>
			<ul className={GRID}>
				{starters.map(({ key, ...input }) => (
					<li key={key} className={CARD}>
						<button
							type="button"
							aria-label={`${t("starter.add")} ${input.title}`}
							onClick={() => runtime().store.add(input)}
							className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
						/>
						<h3 className="flex items-center justify-between gap-2 text-[13px] leading-5 font-semibold text-foreground">
							<span className="truncate">{input.title}</span>
							<span aria-hidden className="icon-[solar--add-circle-linear] size-4 shrink-0 text-muted-foreground" />
						</h3>
						<p className="line-clamp-3 text-[12px] leading-relaxed text-muted-foreground">{input.content}</p>
					</li>
				))}
			</ul>
		</section>
	);
}
