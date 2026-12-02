import { useCallback, useRef, useState } from "react";
import { readKeychainSourceBlob, type LocalMediaStore } from "../image/deferredUpload";
import { removeBackgroundLocally } from "../image/removeBackground";

export type BackgroundRemovalFace = "front" | "backCustom";
export type BackgroundRemovalState = {
	status: "idle" | "processing" | "complete" | "error" | "unsupported";
	progress: number;
	error?: string;
};
type ProcessedLocalImage = { url: string };
const initialState: BackgroundRemovalState = { status: "idle", progress: 0 };

export function useBackgroundRemoval(store: LocalMediaStore) {
	const [states, setStates] = useState<Record<BackgroundRemovalFace, BackgroundRemovalState>>({
		front: initialState,
		backCustom: initialState,
	});
	const revisions = useRef<Record<BackgroundRemovalFace, number>>({ front: 0, backCustom: 0 });
	const isCurrent = useCallback(
		(face: BackgroundRemovalFace, revision: number) => revisions.current[face] === revision,
		[]
	);
	const update = useCallback(
		(face: BackgroundRemovalFace, state: BackgroundRemovalState) =>
			setStates((current) => ({ ...current, [face]: state })),
		[]
	);
	const cancel = useCallback((face: BackgroundRemovalFace) => {
		revisions.current[face] += 1;
		setStates((current) => ({ ...current, [face]: initialState }));
	}, []);
	const remove = useCallback(
		async (
			face: BackgroundRemovalFace,
			sourceUrl?: string
		): Promise<ProcessedLocalImage | null | undefined> => {
			const revision = ++revisions.current[face];
			if (!sourceUrl) {
				update(face, {
					status: "error",
					progress: 0,
					error: "Tải ảnh lên trước khi tách nền.",
				});
				return null;
			}
			if (typeof window === "undefined" || !window.Worker || !window.WebAssembly) {
				update(face, {
					status: "unsupported",
					progress: 0,
					error:
						"Trình duyệt này chưa hỗ trợ xử lý ảnh cục bộ. Hãy dùng Chrome hoặc Safari mới hơn, hoặc giữ ảnh gốc.",
				});
				return null;
			}
			update(face, { status: "processing", progress: 0 });
			try {
				const source = await readKeychainSourceBlob(sourceUrl, store);
				const processed = await removeBackgroundLocally(source, (progress) => {
					if (isCurrent(face, revision)) update(face, { status: "processing", progress });
				});
				if (!isCurrent(face, revision)) return undefined;
				const url = store.register(processed, `keychain-${face}-background-removed.webp`);
				update(face, { status: "complete", progress: 100 });
				return { url };
			} catch (reason) {
				if (!isCurrent(face, revision)) return undefined;
				const message =
					reason instanceof Error ? reason.message : "Không tách được nền. Ảnh gốc vẫn được giữ.";
				update(face, {
					status: "error",
					progress: 0,
					error: `${message} Ảnh gốc vẫn được giữ.`,
				});
				return null;
			}
		},
		[isCurrent, store, update]
	);
	return { states, remove, cancel };
}
