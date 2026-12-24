import { useEffect, useRef, useState } from "react";
import type { PptProjectInfo } from "../../../domain/project";
import { renderProjectCover } from "../../../domain/project-scan";
import { getPptToolboxRuntime } from "../../../runtime";

/** Render first-slide covers for every project in the sidebar library. */
export function usePptProjectCovers(
	cwd: string | null,
	projects: PptProjectInfo[],
	refreshVersion: number,
): Record<string, string> {
	const [covers, setCovers] = useState<Record<string, string>>({});
	const cacheRef = useRef(new Map<string, string>());

	useEffect(() => {
		const runtime = getPptToolboxRuntime();
		if (!cwd || !runtime || projects.length === 0) {
			setCovers({});
			return;
		}
		let disposed = false;
		const load = async (): Promise<void> => {
			const next: Record<string, string> = {};
			await Promise.all(
				projects.map(async (project) => {
					const key = `${project.root}|${project.updatedAt}|${project.slides[0]?.name ?? ""}`;
					const cached = cacheRef.current.get(key);
					if (cached) {
						next[project.root] = cached;
						return;
					}
					try {
						const cover = await renderProjectCover(runtime.fs, project);
						if (!cover) return;
						cacheRef.current.set(key, cover);
						next[project.root] = cover;
					} catch {
						// A broken cover must not hide the project entry.
					}
				}),
			);
			if (!disposed) setCovers(next);
		};
		void load();
		return () => {
			disposed = true;
		};
	}, [cwd, projects, refreshVersion]);

	return covers;
}
