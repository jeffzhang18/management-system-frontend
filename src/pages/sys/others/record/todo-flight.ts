import { themeVars } from "@/theme/theme.css";

const MORPH_MS = 240;
const FLIGHT_MS = 620;
const EXPAND_MS = 420;
const FADE_MS = 240;
const TRAIL_INTERVAL_MS = 24;
const ORB_SIZE = 36;
const ROW_RADIUS = 10;
const PATH_SAMPLES = 28;
const SPARK_COUNT = 8;
const LANDING_TIMEOUT_MS = 4000;
const TARGET_SELECTOR = "[data-todo-fly-target]";
const LIST_SELECTOR = ".ant-list-items";
const HIGHLIGHT_SELECTOR = ".ant-list-item[data-highlight]";

const revealHighlightedRows = (card: HTMLElement) => {
	for (const row of card.querySelectorAll<HTMLElement>(HIGHLIGHT_SELECTOR)) row.setAttribute("data-revealed", "true");
};
const EASE_STANDARD = "cubic-bezier(0.4, 0, 0.2, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

interface TodoFlightOptions {
	todoId: number;
	label: string;
	color: string;
}

interface Point {
	x: number;
	y: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

const smoothstep = (value: number) => value * value * (3 - 2 * value);

const tint = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;

const createLayer = (styles: Partial<CSSStyleDeclaration>) => {
	const layer = document.createElement("div");
	Object.assign(layer.style, {
		position: "fixed",
		zIndex: "2100",
		pointerEvents: "none",
		boxSizing: "border-box",
		...styles,
	});
	document.body.appendChild(layer);
	return layer;
};

const animateAndRemove = (layer: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
	const animation = layer.animate(keyframes, options);
	const remove = () => layer.remove();
	animation.addEventListener("finish", remove);
	animation.addEventListener("cancel", remove);
	return animation;
};

const createOrb = (label: string, color: string, left: number, top: number, width: number) => {
	const orb = createLayer({
		left: `${left}px`,
		top: `${top}px`,
		width: `${width}px`,
		height: `${ORB_SIZE}px`,
		display: "flex",
		alignItems: "center",
		gap: "8px",
		padding: "0 14px",
		overflow: "hidden",
		border: `1px solid ${color}`,
		borderRadius: "999px",
		color: themeVars.colors.text.primary,
		background: `color-mix(in srgb, ${color} 14%, ${themeVars.colors.background.paper})`,
		boxShadow: "0 8px 24px rgb(0 0 0 / 18%)",
		transformOrigin: "center",
		willChange: "transform, opacity",
	});
	const dot = document.createElement("i");
	const text = document.createElement("span");
	text.textContent = label;
	Object.assign(dot.style, { flex: "none", width: "8px", height: "8px", borderRadius: "50%", background: color });
	Object.assign(text.style, { minWidth: "0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" });
	orb.append(dot, text);
	return { orb, text };
};

const buildFlightKeyframes = (delta: Point): Keyframe[] => {
	const control = { x: delta.x * 0.5, y: Math.min(0, delta.y) - 90 };
	return Array.from({ length: PATH_SAMPLES + 1 }, (_, index) => {
		const progress = index / PATH_SAMPLES;
		const eased = smoothstep(progress);
		const inverse = 1 - eased;
		const x = 2 * inverse * eased * control.x + eased * eased * delta.x;
		const y = 2 * inverse * eased * control.y + eased * eased * delta.y;
		return { transform: `translate(${x}px, ${y}px) scale(${1 - 0.4 * eased})`, offset: progress };
	});
};

const spawnTrailParticle = (center: Point, color: string) => {
	const size = 4 + Math.random() * 5;
	const layer = createLayer({
		left: `${center.x - size / 2}px`,
		top: `${center.y - size / 2}px`,
		width: `${size}px`,
		height: `${size}px`,
		borderRadius: "50%",
		background: color,
		boxShadow: `0 0 8px ${tint(color, 70)}`,
	});
	const driftX = (Math.random() - 0.5) * 24;
	const driftY = (Math.random() - 0.5) * 24;
	animateAndRemove(
		layer,
		[
			{ transform: "translate(0px, 0px) scale(1)", opacity: 0.85 },
			{ transform: `translate(${driftX}px, ${driftY}px) scale(0.1)`, opacity: 0 },
		],
		{ duration: 380 + Math.random() * 160, easing: "ease-out", fill: "forwards" },
	);
};

/** Sparks and a contracting ring that are pulled inward to `point`, as if the todo is being sucked into an orb. */
const playSuction = (point: Point, color: string) => {
	const ring = createLayer({
		left: `${point.x - ORB_SIZE / 2}px`,
		top: `${point.y - ORB_SIZE / 2}px`,
		width: `${ORB_SIZE}px`,
		height: `${ORB_SIZE}px`,
		border: `2px solid ${color}`,
		borderRadius: "50%",
		opacity: "0",
	});
	animateAndRemove(
		ring,
		[
			{ transform: "scale(2.4)", opacity: 0 },
			{ transform: "scale(0.8)", opacity: 0.7 },
		],
		{ duration: MORPH_MS + 80, easing: "ease-in", fill: "both" },
	);

	for (let index = 0; index < SPARK_COUNT; index++) {
		const angle = (Math.PI * 2 * index) / SPARK_COUNT + Math.random() * 0.4;
		const radius = 36 + Math.random() * 30;
		const size = 4 + Math.random() * 3;
		const spark = createLayer({
			left: `${point.x - size / 2}px`,
			top: `${point.y - size / 2}px`,
			width: `${size}px`,
			height: `${size}px`,
			borderRadius: "50%",
			background: color,
			opacity: "0",
		});
		animateAndRemove(
			spark,
			[
				{ transform: `translate(${Math.cos(angle) * radius}px, ${Math.sin(angle) * radius}px) scale(1)`, opacity: 0.9 },
				{ transform: "translate(0px, 0px) scale(0.2)", opacity: 0 },
			],
			{ duration: 260, delay: index * 16, easing: "ease-in", fill: "both" },
		);
	}
};

const playRipple = (point: Point, color: string) => {
	const ring = createLayer({
		left: `${point.x - ORB_SIZE / 2}px`,
		top: `${point.y - ORB_SIZE / 2}px`,
		width: `${ORB_SIZE}px`,
		height: `${ORB_SIZE}px`,
		border: `2px solid ${color}`,
		borderRadius: "50%",
		opacity: "0",
	});
	animateAndRemove(
		ring,
		[
			{ transform: "scale(0.3)", opacity: 0.8 },
			{ transform: "scale(2.6)", opacity: 0 },
		],
		{ duration: 560, easing: EASE_OUT, fill: "both" },
	);
};

const pulseCard = (card: HTMLElement, color: string) => {
	card.animate(
		[
			{ boxShadow: `0 0 0 0 ${tint(color, 45)}` },
			{ boxShadow: `0 0 0 8px ${tint(color, 0)}` },
		],
		{ duration: 520, easing: "ease-out" },
	);
};

/**
 * Grows the orb into the freshly inserted (still hidden) record row. Once the overlay covers the row it calls
 * `reveal` so the real row can fade in while the overlay fades out over it.
 */
const expandIntoRow = async (orb: HTMLElement, orbRect: DOMRect, rowRect: DOMRect, color: string, reveal: () => void) => {
	const geometry = (rect: DOMRect, radius: number) => ({
		left: `${rect.left}px`,
		top: `${rect.top}px`,
		width: `${rect.width}px`,
		height: `${rect.height}px`,
		borderRadius: `${radius}px`,
	});
	const layer = createLayer({
		...geometry(orbRect, orbRect.height / 2),
		background: color,
		boxShadow: `0 0 18px 6px ${tint(color, 55)}`,
	});
	orb.remove();
	try {
		await layer.animate(
			[
				{
					...geometry(orbRect, orbRect.height / 2),
					backgroundColor: color,
					boxShadow: `0 0 18px 6px ${tint(color, 55)}`,
				},
				{
					...geometry(rowRect, ROW_RADIUS),
					backgroundColor: tint(color, 24),
					boxShadow: `0 0 0 0 ${tint(color, 0)}`,
				},
			],
			{ duration: EXPAND_MS, easing: EASE_OUT, fill: "forwards" },
		).finished;
	} catch {
		layer.remove();
		reveal();
		return;
	}
	reveal();
	animateAndRemove(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: "ease-out", fill: "forwards" });
};

/** Fallback when the new record row is not visible (other page or date): the orb just shrinks away. */
const dissolveOrb = (orb: HTMLElement, delta: Point) => {
	const rest = `translate(${delta.x}px, ${delta.y}px)`;
	animateAndRemove(
		orb,
		[
			{ transform: `${rest} scale(0.6)`, opacity: 1 },
			{ transform: `${rest} scale(0)`, opacity: 0 },
		],
		{ duration: 220, easing: "ease-in", fill: "forwards" },
	);
};

const createLander = (orb: HTMLElement, card: HTMLElement, delta: Point, color: string) => {
	let landing: Promise<void> | undefined;
	const fallbackTimer = window.setTimeout(() => orb.remove(), LANDING_TIMEOUT_MS);
	return () => {
		landing ??= new Promise<void>((resolve) => {
			window.clearTimeout(fallbackTimer);
			requestAnimationFrame(() =>
				requestAnimationFrame(() => {
					const row = card.querySelector<HTMLElement>(HIGHLIGHT_SELECTOR);
					const rowRect = row?.getBoundingClientRect();
					const orbRect = orb.getBoundingClientRect();
					const center = { x: orbRect.left + orbRect.width / 2, y: orbRect.top + orbRect.height / 2 };
					if (row && rowRect && rowRect.width > 0 && rowRect.height > 0) {
						void expandIntoRow(orb, orbRect, rowRect, color, () => {
							row.setAttribute("data-revealed", "true");
							resolve();
						});
					} else {
						dissolveOrb(orb, delta);
						revealHighlightedRows(card);
						resolve();
					}
					playRipple(center, color);
					pulseCard(card, color);
				}),
			);
		});
		return landing;
	};
};

/**
 * Captures the geometry of the todo row and the day record card, and returns a function that plays
 * "the todo is sucked into an orb, flies along an arc with a particle trail, then expands into the new record".
 * The returned promise resolves when the orb arrives and yields a `land` callback: call it right after the
 * new record has been rendered (with `data-highlight="true"`) so the orb can expand into that row.
 * Returns null when the animation cannot or should not run (no target on screen, reduced motion).
 */
export const prepareTodoFlight = ({
	todoId,
	label,
	color,
}: TodoFlightOptions): (() => Promise<() => Promise<void>>) | null => {
	if (typeof window === "undefined") return null;
	if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
	const source = document.querySelector<HTMLElement>(`[data-todo-id="${todoId}"]`);
	const target = document.querySelector<HTMLElement>(TARGET_SELECTOR);
	if (!source || !target) return null;
	const sourceRect = source.getBoundingClientRect();
	const targetRect = target.getBoundingClientRect();
	if (!targetRect.width || !targetRect.height) return null;

	const listRect = target.querySelector<HTMLElement>(LIST_SELECTOR)?.getBoundingClientRect();
	const anchorRect = listRect?.height ? listRect : targetRect;
	const anchorOffset = listRect?.height ? 46 : 100;
	const point: Point = {
		x: clamp(anchorRect.left + 48, 24, window.innerWidth - 24),
		y: clamp(anchorRect.top + Math.min(anchorRect.height / 2, anchorOffset), 24, window.innerHeight - 24),
	};

	const width = clamp(sourceRect.width - 48, 120, 280);
	const left = sourceRect.left + 40;
	const top = sourceRect.top + (sourceRect.height - ORB_SIZE) / 2;
	const origin: Point = { x: left + ORB_SIZE / 2, y: top + ORB_SIZE / 2 };
	const delta: Point = { x: point.x - origin.x, y: point.y - origin.y };

	return async () => {
		const { orb, text } = createOrb(label, color, left, top, width);
		let frame = 0;
		let stopped = false;
		let lastSpawn = 0;

		const emitTrail = (now: number) => {
			if (stopped) return;
			if (now - lastSpawn >= TRAIL_INTERVAL_MS) {
				lastSpawn = now;
				const rect = orb.getBoundingClientRect();
				spawnTrailParticle({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, color);
			}
			frame = requestAnimationFrame(emitTrail);
		};

		try {
			playSuction(origin, color);
			text.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MORPH_MS * 0.6, fill: "forwards" });
			orb.animate(
				[
					{ backgroundColor: `color-mix(in srgb, ${color} 14%, ${themeVars.colors.background.paper})` },
					{ backgroundColor: color, boxShadow: `0 0 18px 6px ${tint(color, 55)}` },
				],
				{ duration: MORPH_MS, easing: EASE_STANDARD, fill: "forwards" },
			);
			await orb.animate([{ width: `${width}px` }, { width: `${ORB_SIZE}px` }], {
				duration: MORPH_MS,
				easing: EASE_STANDARD,
				fill: "forwards",
			}).finished;

			const flight = orb.animate(buildFlightKeyframes(delta), { duration: FLIGHT_MS, fill: "forwards" });
			frame = requestAnimationFrame(emitTrail);
			await flight.finished;
		} catch {
			orb.remove();
			return () =>
				new Promise<void>((resolve) =>
					requestAnimationFrame(() =>
						requestAnimationFrame(() => {
							revealHighlightedRows(target);
							resolve();
						}),
					),
				);
		} finally {
			stopped = true;
			cancelAnimationFrame(frame);
		}

		return createLander(orb, target, delta, color);
	};
};
