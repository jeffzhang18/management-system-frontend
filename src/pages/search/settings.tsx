import { LayoutGrid, RotateCcw, Search, Wallpaper, X } from "lucide-react";
import { useRef, useState } from "react";
import searchService, { type SearchSettings } from "@/api/services/searchService";
import { Switch } from "@/components/liquid-glass/controls/Switch";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import {
	GlassDialog,
	GlassDialogContent,
	GlassDialogDescription,
	GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { defaults, errorMessage, settingsPatch, validGradient, validUrl } from "./logic";
import { EngineSelect, OnlineImage, SearchSlider, useLabels } from "./shared";

function GradientColor({
	label,
	value,
	fallback,
	onChange,
}: {
	label: string;
	value: string;
	fallback: string;
	onChange: (value: string) => void;
}) {
	const picker = useRef<HTMLInputElement>(null);
	const valid = /^#[\da-f]{6}$/i.test(value);
	const color = valid ? value : fallback;
	return (
		<div className="search-field">
			<span>{label}</span>
			<div className="search-settings-color">
				<input
					ref={picker}
					type="color"
					aria-label={label}
					tabIndex={-1}
					value={color}
					onChange={(event) => onChange(event.target.value)}
				/>
				<GlassButton aria-label={label} className="w-10 px-0!" onClick={() => picker.current?.click()}>
					<span aria-hidden="true" className="size-5 rounded-full ring-1 ring-black/15" style={{ background: color }} />
				</GlassButton>
				<GlassInput
					className="w-full min-w-0"
					aria-label={`${label} HEX`}
					maxLength={7}
					value={value}
					clearable={false}
					onValueChange={onChange}
					aria-invalid={!valid}
				/>
			</div>
		</div>
	);
}

export function Settings({
	saved,
	draft,
	setDraft,
	close,
	onSaved,
}: {
	saved: SearchSettings;
	draft: SearchSettings;
	setDraft: (s: SearchSettings) => void;
	close: () => void;
	onSaved: (s: SearchSettings) => void;
}) {
	const l = useLabels();
	const [original] = useState(() => ({ ...defaults, ...saved }));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [preview, setPreview] = useState("");
	const [verified, setVerified] = useState("");
	const title = useRef<HTMLHeadingElement>(null);
	const patch = (s: Partial<SearchSettings>) => setDraft({ ...draft, ...s });
	const changedImage =
		draft.backgroundMode === "online" &&
		(draft.wallpaperUrl !== original.wallpaperUrl || original.backgroundMode !== "online");
	const save = async () => {
		if (!validGradient(draft)) {
			setError(l("invalidGradient"));
			return;
		}
		if (changedImage && (!validUrl(draft.wallpaperUrl || "", true) || verified !== draft.wallpaperUrl)) {
			setError(l("verifyImage"));
			return;
		}
		setBusy(true);
		setError("");
		try {
			onSaved(await searchService.saveSettings(settingsPatch(original, draft)));
		} catch (e) {
			setError(errorMessage(e, l("saveFailed"), l("conflict")));
		} finally {
			setBusy(false);
		}
	};
	return (
		<GlassDialog open onOpenChange={(open) => !open && !busy && close()}>
			<GlassDialogContent className="search-settings" tint={0.94} dim={0.16} initialFocus={() => title.current}>
				<header className="search-settings-header">
					<div>
						<GlassDialogTitle ref={title} tabIndex={-1}>
							{l("settings")}
						</GlassDialogTitle>
						<GlassDialogDescription>{l("settingsDescription")}</GlassDialogDescription>
					</div>
					<GlassButton className="w-10 px-0!" aria-label={l("cancel")} disabled={busy} onClick={close}>
						<X aria-hidden="true" />
					</GlassButton>
				</header>
				<div className="search-settings-body">
					<fieldset className="search-form" disabled={busy} aria-label={l("settings")}>
						<section className="search-settings-section">
							<h3>
								<Search size={17} aria-hidden="true" />
								{l("searchBehavior")}
							</h3>
							<div className="search-settings-row">
								<span>{l("defaultEngine")}</span>
								<EngineSelect
									label={l("defaultEngine")}
									className="w-40 max-md:w-12"
									disabled={busy}
									value={draft.defaultEngine}
									onChange={(defaultEngine) => patch({ defaultEngine })}
								/>
							</div>
							<div className="search-check">
								<Switch
									label={l("newTab")}
									labelSide="left"
									size="sm"
									checked={draft.openInNewTab}
									onChange={(openInNewTab) => patch({ openInNewTab })}
								/>
							</div>
						</section>
						<section className="search-settings-section">
							<h3>
								<Wallpaper size={17} aria-hidden="true" />
								{l("wallpaper")}
							</h3>
							<GlassTabs
								aria-label={l("wallpaper")}
								className="search-settings-tabs"
								value={draft.backgroundMode}
								onValueChange={(backgroundMode) => {
									setError("");
									patch({ backgroundMode });
								}}
								options={[
									{ value: "default", label: l("whiteBackground") },
									{ value: "gradient", label: l("gradient") },
									{ value: "online", label: l("online") },
								]}
							/>
							{draft.backgroundMode === "default" && <p className="search-help">{l("solidBackgroundHelp")}</p>}
							{draft.backgroundMode === "gradient" && (
								<>
									<div className="search-colors">
										{(["gradientFrom", "gradientTo"] as const).map((key) => (
											<GradientColor
												key={key}
												label={l(key)}
												value={draft[key]}
												fallback={defaults[key]}
												onChange={(value) => patch({ [key]: value })}
											/>
										))}
									</div>
									<GlassSelect
										label={l("gradientDirection")}
										className="w-full!"
										tempo="quick"
										disabled={busy}
										value={String(draft.gradientAngle)}
										onValueChange={(angle) => angle !== null && patch({ gradientAngle: Number(angle) })}
										options={[
											{ value: "0", label: l("toTop") },
											{ value: "90", label: l("toRight") },
											{ value: "180", label: l("toBottom") },
											{ value: "270", label: l("toLeft") },
											{ value: "135", label: l("diagonal") },
											...(![0, 90, 180, 270, 135].includes(draft.gradientAngle)
												? [{ value: String(draft.gradientAngle), label: `${draft.gradientAngle}°` }]
												: []),
										]}
									/>
									<div className="search-slider-field">
										<span className="search-range-label">
											{l("gradientAngle")} <output>{draft.gradientAngle}°</output>
										</span>
										<SearchSlider
											min={0}
											max={359}
											step={1}
											value={draft.gradientAngle}
											aria-label={l("gradientAngle")}
											onChange={(gradientAngle) => patch({ gradientAngle })}
										/>
									</div>
									<div
										className="search-gradient-preview"
										role="img"
										aria-label={l("backgroundPreview")}
										style={{
											background: validGradient(draft)
												? `linear-gradient(${draft.gradientAngle}deg, ${draft.gradientFrom}, ${draft.gradientTo})`
												: undefined,
										}}
									/>
								</>
							)}
							{draft.backgroundMode === "online" && (
								<>
									<div className="search-field">
										<span>{l("imageUrl")}</span>
										<GlassInput
											className="w-full"
											clearLabel={l("clear")}
											aria-label={l("imageUrl")}
											type="url"
											maxLength={2048}
											value={draft.wallpaperUrl || ""}
											onValueChange={(value) => {
												patch({ wallpaperUrl: value });
												setVerified("");
												setPreview("");
											}}
											placeholder="https://…"
										/>
									</div>
									<div className="search-settings-image-actions">
										<GlassButton
											disabled={!draft.wallpaperUrl}
											onClick={() => {
												if (!validUrl(draft.wallpaperUrl || "", true)) {
													setError(l("invalidImage"));
													return;
												}
												setError("");
												setPreview(draft.wallpaperUrl || "");
											}}
										>
											{l("preview")}
										</GlassButton>
										<GlassButton
											disabled={!draft.wallpaperUrl}
											onClick={() => {
												patch({ wallpaperUrl: null, backgroundMode: "default" });
												setPreview("");
												setVerified("");
												setError("");
											}}
										>
											{l("removeImage")}
										</GlassButton>
									</div>
									{preview && (
										<OnlineImage
											key={preview}
											url={preview}
											alt={l("preview")}
											className="search-image-preview"
											onResult={(ok) => {
												setVerified(ok ? preview : "");
												if (!ok) setError(l("imageFailed"));
											}}
										/>
									)}
									<div className="search-slider-field">
										<span className="search-range-label">
											{l("overlayOpacity")} <output>{Math.round(draft.overlayOpacity * 100)}%</output>
										</span>
										<SearchSlider
											min={0}
											max={0.85}
											step={0.01}
											value={draft.overlayOpacity}
											aria-label={l("overlayOpacity")}
											onChange={(overlayOpacity) => patch({ overlayOpacity })}
										/>
									</div>
								</>
							)}
						</section>
						<section className="search-settings-section">
							<h3>
								<LayoutGrid size={17} aria-hidden="true" />
								{l("bookmarkLayout")}
							</h3>
							<div className="search-settings-slider-grid">
								{(
									[
										["iconSize", 40, 112],
										["gap", 8, 48],
										["radius", 0, Math.floor(draft.iconSize / 2)],
										["itemsPerLine", 1, 12],
									] as const
								).map(([key, min, max]) => (
									<div key={key} className="search-slider-field">
										<span className="search-range-label">
											{l(key)}{" "}
											<output>
												{draft[key]}
												{key !== "itemsPerLine" && <span className="search-range-unit">px</span>}
											</output>
										</span>
										<SearchSlider
											min={min}
											max={max}
											step={1}
											value={draft[key]}
											aria-label={l(key)}
											onChange={(value) =>
												patch(
													key === "iconSize"
														? { iconSize: value, radius: Math.min(draft.radius, Math.floor(value / 2)) }
														: { [key]: value },
												)
											}
										/>
									</div>
								))}
							</div>
							<div className="search-field">
								<span>{l("direction")}</span>
								<GlassTabs
									aria-label={l("direction")}
									className="search-settings-tabs"
									value={draft.layoutDirection}
									onValueChange={(layoutDirection) => patch({ layoutDirection })}
									options={[
										{ value: "row", label: l("row") },
										{ value: "column", label: l("column") },
									]}
								/>
							</div>
							<p className="search-help">{l("responsive")}</p>
						</section>
					</fieldset>
				</div>
				<footer className="search-settings-footer">
					{error && (
						<p role="alert" className="search-error">
							{error}
						</p>
					)}
					<div className="search-settings-actions">
						<GlassButton
							disabled={busy}
							icon={<RotateCcw aria-hidden="true" />}
							iconPosition="start"
							onClick={() => {
								setDraft({ ...defaults, version: draft.version });
								setPreview("");
								setVerified("");
								setError("");
							}}
						>
							{l("reset")}
						</GlassButton>
						<div>
							<GlassButton disabled={busy} onClick={close}>
								{l("cancel")}
							</GlassButton>
							<GlassButton
								material="tinted"
								className="bg-primary text-primary-foreground"
								disabled={busy}
								onClick={save}
							>
								{busy ? l("saving") : l("save")}
							</GlassButton>
						</div>
					</div>
				</footer>
			</GlassDialogContent>
		</GlassDialog>
	);
}
